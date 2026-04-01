import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: Record<string, unknown>) => {
  console.log(`[CHECK-SUBSCRIPTION] ${step}`, details ? JSON.stringify(details) : "");
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) throw new Error("Not authenticated");

    const user = userData.user;

    // Get user's company
    const { data: profile } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", user.id)
      .single();

    if (!profile?.company_id) {
      return new Response(JSON.stringify({
        subscribed: false,
        plan: "starter",
        subscription_active: false,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Read from DB (source of truth — synced by webhook)
    const { data: company } = await supabase
      .from("companies")
      .select("plan_code, subscription_status, subscription_active, current_period_end, canceled_at, trial_ends_at")
      .eq("id", profile.company_id)
      .single();

    if (!company) {
      return new Response(JSON.stringify({
        subscribed: false,
        plan: "starter",
        subscription_active: false,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get usage from company_plans
    const { data: planData } = await supabase
      .from("company_plans")
      .select("plan_name, max_jobs, max_candidates_per_job, max_ai_analyses_per_month, ai_analyses_used")
      .eq("company_id", profile.company_id)
      .single();

    // Check access
    const { data: canAccess } = await supabase.rpc("can_company_access", { _company_id: profile.company_id });

    log("Subscription checked", {
      companyId: profile.company_id,
      plan: company.plan_code,
      status: company.subscription_status,
      canAccess,
    });

    return new Response(JSON.stringify({
      subscribed: company.subscription_active,
      plan: company.plan_code,
      subscription_status: company.subscription_status,
      subscription_active: company.subscription_active,
      current_period_end: company.current_period_end,
      canceled_at: company.canceled_at,
      trial_ends_at: company.trial_ends_at,
      can_access: canAccess ?? true,
      limits: planData ? {
        max_jobs: planData.max_jobs,
        max_candidates_per_job: planData.max_candidates_per_job,
        max_ai: planData.max_ai_analyses_per_month,
        ai_used: planData.ai_analyses_used,
      } : null,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
