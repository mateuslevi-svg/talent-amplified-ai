import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: Record<string, unknown>) => {
  console.log(`[VALIDATE-COUPON] ${step}`, details ? JSON.stringify(details) : "");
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

    const { code, plan } = await req.json();
    if (!code || !plan) throw new Error("code and plan are required");

    const cleanCode = code.toUpperCase().trim();
    log("Validating", { code: cleanCode, plan });

    // Fetch coupon
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select("*")
      .eq("code", cleanCode)
      .eq("active", true)
      .single();

    if (error || !coupon) {
      return new Response(JSON.stringify({ valid: false, reason: "Cupom não encontrado ou inativo" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check expiration
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return new Response(JSON.stringify({ valid: false, reason: "Cupom expirado" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check max redemptions
    if (coupon.max_redemptions && coupon.current_redemptions >= coupon.max_redemptions) {
      return new Response(JSON.stringify({ valid: false, reason: "Limite de uso atingido" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check applicable plans
    if (!coupon.applicable_plans.includes(plan)) {
      return new Response(JSON.stringify({ valid: false, reason: "Cupom não aplicável a este plano" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if company already used this coupon
    const userId = userData.user.id;
    const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single();
    if (profile?.company_id) {
      const { data: existing } = await supabase
        .from("coupon_redemptions")
        .select("id")
        .eq("coupon_id", coupon.id)
        .eq("company_id", profile.company_id)
        .limit(1);

      if (existing && existing.length > 0) {
        return new Response(JSON.stringify({ valid: false, reason: "Cupom já utilizado pela sua empresa" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Build response
    const result: Record<string, unknown> = {
      valid: true,
      coupon_id: coupon.id,
      type: coupon.type,
      discount_value: coupon.discount_value,
      trial_days: coupon.trial_days,
      duration_type: coupon.duration_type,
      duration_in_months: coupon.duration_in_months,
      stripe_promotion_code_id: coupon.stripe_promotion_code_id,
    };

    // Calculate display info
    if (coupon.type === "percentage") {
      result.description = `${coupon.discount_value}% de desconto`;
    } else if (coupon.type === "fixed") {
      result.description = `R$ ${coupon.discount_value} de desconto`;
    } else if (coupon.type === "trial") {
      result.description = `${coupon.trial_days} dias grátis`;
    } else if (coupon.type === "hybrid") {
      result.description = `${coupon.discount_value}% de desconto + trial`;
    }

    if (coupon.duration_type === "once") {
      result.duration_label = "no primeiro mês";
    } else if (coupon.duration_type === "repeating") {
      result.duration_label = `por ${coupon.duration_in_months} meses`;
    } else {
      result.duration_label = "para sempre";
    }

    log("Valid coupon", result);
    return new Response(JSON.stringify(result), {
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
