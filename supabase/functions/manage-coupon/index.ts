import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: Record<string, unknown>) => {
  console.log(`[MANAGE-COUPON] ${step}`, details ? JSON.stringify(details) : "");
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
    // Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) throw new Error("Not authenticated");

    const userId = userData.user.id;

    // Check super_admin
    const { data: roleCheck } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
    if (!roleCheck) throw new Error("Permission denied: super_admin required");

    const body = await req.json();
    const { action } = body;
    log("Action", { action, userId });

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    if (action === "create") {
      const { code, type, discount_value, trial_days, duration_type, duration_in_months, applicable_plans, max_redemptions, expires_at } = body;

      if (!code || !type) throw new Error("code and type are required");

      // Validate code format
      const cleanCode = code.toUpperCase().trim();
      if (!/^[A-Z0-9_-]{3,30}$/.test(cleanCode)) throw new Error("Invalid code format");

      // Create Stripe coupon based on type
      let stripeCouponId: string | null = null;
      let stripePromotionCodeId: string | null = null;

      if (type === "percentage" || type === "hybrid") {
        const coupon = await stripe.coupons.create({
          percent_off: discount_value,
          duration: duration_type === "once" ? "once" : duration_type === "repeating" ? "repeating" : "forever",
          ...(duration_type === "repeating" && duration_in_months ? { duration_in_months } : {}),
          name: `Amplify - ${cleanCode}`,
          metadata: { amplify_code: cleanCode },
        });
        stripeCouponId = coupon.id;

        const promoCode = await stripe.promotionCodes.create({
          coupon: coupon.id,
          code: cleanCode,
          ...(max_redemptions ? { max_redemptions } : {}),
          ...(expires_at ? { expires_at: Math.floor(new Date(expires_at).getTime() / 1000) } : {}),
        });
        stripePromotionCodeId = promoCode.id;
      } else if (type === "fixed") {
        const coupon = await stripe.coupons.create({
          amount_off: Math.round(discount_value * 100), // BRL cents
          currency: "brl",
          duration: duration_type === "once" ? "once" : duration_type === "repeating" ? "repeating" : "forever",
          ...(duration_type === "repeating" && duration_in_months ? { duration_in_months } : {}),
          name: `Amplify - ${cleanCode}`,
          metadata: { amplify_code: cleanCode },
        });
        stripeCouponId = coupon.id;

        const promoCode = await stripe.promotionCodes.create({
          coupon: coupon.id,
          code: cleanCode,
          ...(max_redemptions ? { max_redemptions } : {}),
          ...(expires_at ? { expires_at: Math.floor(new Date(expires_at).getTime() / 1000) } : {}),
        });
        stripePromotionCodeId = promoCode.id;
      }
      // trial type doesn't create a Stripe coupon, uses trial_period_days

      const { data: coupon, error } = await supabase.from("coupons").insert({
        code: cleanCode,
        type,
        discount_value: discount_value || 0,
        trial_days: trial_days || 0,
        duration_type,
        duration_in_months: duration_type === "repeating" ? duration_in_months : null,
        applicable_plans: applicable_plans || ["starter", "growth", "enterprise"],
        max_redemptions: max_redemptions || null,
        expires_at: expires_at || null,
        stripe_coupon_id: stripeCouponId,
        stripe_promotion_code_id: stripePromotionCodeId,
        created_by: userId,
      }).select().single();

      if (error) throw new Error(`DB insert error: ${error.message}`);
      log("Coupon created", { id: coupon.id, code: cleanCode });

      return new Response(JSON.stringify({ success: true, coupon }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update") {
      const { id, active, max_redemptions, expires_at } = body;
      if (!id) throw new Error("id is required");

      const updates: Record<string, unknown> = {};
      if (typeof active === "boolean") updates.active = active;
      if (max_redemptions !== undefined) updates.max_redemptions = max_redemptions;
      if (expires_at !== undefined) updates.expires_at = expires_at;

      const { data, error } = await supabase.from("coupons").update(updates).eq("id", id).select().single();
      if (error) throw new Error(`Update error: ${error.message}`);

      // If deactivating, also deactivate in Stripe
      if (typeof active === "boolean" && !active && data.stripe_promotion_code_id) {
        try {
          await stripe.promotionCodes.update(data.stripe_promotion_code_id, { active: false });
        } catch (e) {
          log("Stripe promo code deactivation warning", { error: String(e) });
        }
      }

      return new Response(JSON.stringify({ success: true, coupon: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error(`Unknown action: ${action}`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
