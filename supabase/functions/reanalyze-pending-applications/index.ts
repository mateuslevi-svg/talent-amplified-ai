// Batch reprocessor for old/failed candidate AI analyses.
// Picks applications with ai_analysis null OR ai_status in (null, 'pending', 'failed', 'processing'),
// throttles invocations to avoid API overload, marks them as 'processing' to prevent double-pickup,
// and invokes the `analyze-candidate` function for each.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Auth check: require admin/super_admin
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Não autenticado" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Não autenticado" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const { data: roles } = await supabase
    .from("user_roles").select("role").eq("user_id", user.id);
  const allowed = (roles || []).some((r: any) => ["super_admin", "admin", "empresa"].includes(r.role));
  if (!allowed) {
    return new Response(JSON.stringify({ error: "Permissão negada" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Optional params via body or query
  let body: any = {};
  try { body = await req.json(); } catch (_) {}
  const url = new URL(req.url);
  const action = (body.action ?? url.searchParams.get("action") ?? "process") as "process" | "stats";
  const companyFilter = (body.company_id ?? url.searchParams.get("company_id")) as string | undefined;

  // ─── STATS MODE: return counts only, no processing ───
  if (action === "stats") {
    const counts: Record<string, number> = { pending: 0, processing: 0, completed: 0, failed: 0, missing: 0 };

    // Missing analysis (never run)
    let missingQ = supabase.from("applications").select("id", { count: "exact", head: true }).is("ai_analysis", null);
    if (companyFilter) {
      // join via job
      missingQ = supabase
        .from("applications")
        .select("id, jobs!inner(company_id)", { count: "exact", head: true })
        .is("ai_analysis", null)
        .eq("jobs.company_id", companyFilter);
    }
    const { count: missingCount } = await missingQ;
    counts.missing = missingCount ?? 0;

    for (const status of ["pending", "processing", "completed", "failed"]) {
      let q = supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .eq("ai_analysis->>ai_status", status);
      if (companyFilter) {
        q = supabase
          .from("applications")
          .select("id, jobs!inner(company_id)", { count: "exact", head: true })
          .eq("ai_analysis->>ai_status", status)
          .eq("jobs.company_id", companyFilter);
      }
      const { count } = await q;
      counts[status] = count ?? 0;
    }

    return new Response(JSON.stringify({ ok: true, counts }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const batchSize = Math.min(Number(body.batch_size ?? url.searchParams.get("batch_size") ?? 10), 25);
  const delayMs = Math.max(Number(body.delay_ms ?? url.searchParams.get("delay_ms") ?? 4000), 1000);
  const includeFailed = (body.include_failed ?? url.searchParams.get("include_failed") ?? "true") !== "false";
  const maxAgeMinutes = Number(body.stuck_after_minutes ?? 30); // re-pick "processing" stuck longer than this

  const stuckCutoff = new Date(Date.now() - maxAgeMinutes * 60_000).toISOString();

  // Build candidate set:
  // 1) ai_analysis IS NULL  -> never analyzed
  // 2) ai_analysis present but ai_status pending/failed (or processing & stuck)
  const { data: missing, error: e1 } = await supabase
    .from("applications")
    .select("id, updated_at, ai_analysis")
    .is("ai_analysis", null)
    .order("created_at", { ascending: true })
    .limit(batchSize);

  if (e1) {
    return new Response(JSON.stringify({ error: e1.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let pool = missing ?? [];

  if (pool.length < batchSize) {
    const remaining = batchSize - pool.length;
    const statuses = ["pending"];
    if (includeFailed) statuses.push("failed");

    // pending/failed
    const { data: stale } = await supabase
      .from("applications")
      .select("id, updated_at, ai_analysis")
      .not("ai_analysis", "is", null)
      .in("ai_analysis->>ai_status", statuses)
      .order("updated_at", { ascending: true })
      .limit(remaining);
    if (stale) pool = pool.concat(stale);

    // processing but stuck (older than cutoff)
    if (pool.length < batchSize) {
      const { data: stuck } = await supabase
        .from("applications")
        .select("id, updated_at, ai_analysis")
        .eq("ai_analysis->>ai_status", "processing")
        .lt("updated_at", stuckCutoff)
        .order("updated_at", { ascending: true })
        .limit(batchSize - pool.length);
      if (stuck) pool = pool.concat(stuck);
    }
  }

  if (pool.length === 0) {
    return new Response(JSON.stringify({ ok: true, processed: 0, message: "No pending applications" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const results: Array<{ id: string; ok: boolean; status?: number; error?: string }> = [];

  for (const app of pool) {
    // Mark as processing so concurrent runs don't pick it again
    const baseAnalysis = (app as any).ai_analysis ?? {};
    await supabase
      .from("applications")
      .update({
        ai_analysis: { ...baseAnalysis, ai_status: "processing", reprocess_started_at: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      })
      .eq("id", app.id);

    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/analyze-candidate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SERVICE_KEY}`,
          "apikey": SERVICE_KEY,
        },
        body: JSON.stringify({ application_id: app.id }),
      });
      const ok = resp.ok;
      results.push({ id: app.id, ok, status: resp.status });
      if (!ok) {
        const text = await resp.text().catch(() => "");
        console.error(`[reanalyze] failed ${app.id}: ${resp.status} ${text.slice(0, 200)}`);
      } else {
        console.log(`[reanalyze] ok ${app.id}`);
      }
    } catch (err: any) {
      console.error(`[reanalyze] exception ${app.id}:`, err?.message);
      results.push({ id: app.id, ok: false, error: err?.message });
    }

    // Throttle between calls
    await sleep(delayMs);
  }

  const summary = {
    ok: true,
    processed: results.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    batch_size: batchSize,
    delay_ms: delayMs,
    results,
  };
  return new Response(JSON.stringify(summary), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
