import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Verify super_admin
    const { data: roleRow } = await admin
      .from("user_roles").select("role")
      .eq("user_id", userData.user.id).eq("role", "super_admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Permissão negada" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { company_id } = await req.json();
    if (!company_id) {
      return new Response(JSON.stringify({ error: "company_id obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get jobs to remove applications/notes first
    const { data: jobs } = await admin.from("jobs").select("id").eq("company_id", company_id);
    const jobIds = (jobs || []).map((j) => j.id);

    if (jobIds.length > 0) {
      const { data: apps } = await admin.from("applications").select("id").in("job_id", jobIds);
      const appIds = (apps || []).map((a) => a.id);
      if (appIds.length > 0) {
        await admin.from("application_notes").delete().in("application_id", appIds);
      }
      await admin.from("applications").delete().in("job_id", jobIds);
      await admin.from("jobs").delete().in("id", jobIds);
    }

    // Unlink members
    await admin.from("profiles").update({ company_id: null }).eq("company_id", company_id);

    // Delete company-scoped tables
    await admin.from("company_plans").delete().eq("company_id", company_id);
    await admin.from("company_invitations").delete().eq("company_id", company_id);
    await admin.from("company_audit_logs").delete().eq("company_id", company_id);
    await admin.from("pipeline_stages").delete().eq("company_id", company_id);
    await admin.from("pipeline_audit_logs").delete().eq("company_id", company_id);
    await admin.from("favorites").delete().eq("company_id", company_id);
    await admin.from("talent_tags").delete().eq("company_id", company_id);
    await admin.from("public_job_links").delete().eq("company_id", company_id);
    await admin.from("subscriptions").delete().eq("company_id", company_id);
    await admin.from("subscription_events").delete().eq("company_id", company_id);
    await admin.from("billing_events").delete().eq("company_id", company_id);
    await admin.from("company_addons").delete().eq("company_id", company_id);
    await admin.from("feature_usage").delete().eq("company_id", company_id);
    await admin.from("coupon_redemptions").delete().eq("company_id", company_id);

    const { error: delErr } = await admin.from("companies").delete().eq("id", company_id);
    if (delErr) throw delErr;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("delete-company error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
