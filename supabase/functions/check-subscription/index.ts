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
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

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
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const companyId = profile.company_id;

    // Get active subscription and plan details
    const { data: subscription } = await supabase
      .from("subscriptions")
      .select(`
        status,
        is_trial,
        trial_ends_at,
        current_period_end,
        canceled_at,
        plans (
          id,
          name,
          slug,
          plan_features (
            feature_key,
            limit_value
          )
        )
      `)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Get usage
    const { data: usageData } = await supabase
      .from("feature_usage")
      .select("feature_key, current_usage")
      .eq("company_id", companyId);

    const usage: Record<string, number> = {};
    usageData?.forEach((u) => { usage[u.feature_key] = u.current_usage; });

    // Fallback logic
    let planSlug = "starter";
    let planName = "Starter";
    let limits: any = { max_jobs: 3, max_ai: 50 };
    let isActive = false;

    if (subscription && subscription.plans) {
      const plan = subscription.plans as any;
      planSlug = plan.slug;
      planName = plan.name;
      isActive = ["active", "trialing"].includes(subscription.status);
      
      const features = plan.plan_features as any[];
      features.forEach(f => {
        if (f.feature_key === "max_jobs") limits.max_jobs = parseInt(f.limit_value);
        if (f.feature_key === "max_ai_analysis") limits.max_ai = parseInt(f.limit_value);
      });
    }

    return new Response(JSON.stringify({
      subscribed: isActive,
      plan: planSlug,
      plan_name: planName,
      subscription_status: subscription?.status || "free",
      subscription_active: isActive,
      current_period_end: subscription?.current_period_end || null,
      canceled_at: subscription?.canceled_at || null,
      trial_ends_at: subscription?.trial_ends_at || null,
      can_access: true, // simplified for now
      limits: {
        max_jobs: limits.max_jobs,
        max_candidates_per_job: 9999,
        max_ai: limits.max_ai,
        ai_used: usage["max_ai_analysis"] || 0,
      },
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
