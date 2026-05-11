import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: Record<string, unknown>) => {
  console.log(`[CREATE-CHECKOUT] ${step}`, details ? JSON.stringify(details) : "");
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user?.email) throw new Error("User not authenticated");

    const user = userData.user;
    log("User authenticated", { userId: user.id, email: user.email });

    // Get user's company
    const { data: profile } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", user.id)
      .single();

    if (!profile?.company_id) throw new Error("User has no company");

    const companyId = profile.company_id;
    log("Company found", { companyId });

    const { priceId, planSlug, billingCycle, couponCode } = await req.json();
    
    let targetPriceId = priceId;

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // If planSlug is provided, find the actual Stripe Price ID
    if (planSlug) {
      const { data: planData } = await supabase
        .from("plans")
        .select("stripe_price_id, stripe_product_id, price_monthly, price_yearly")
        .eq("slug", planSlug)
        .single();

      
      if (planData) {
        // In a production environment, you should fetch the price from Stripe by lookup_key
        // For now, we'll try to use the stripe_price_id if it exists, or fall back to the one passed
        if (planData.stripe_price_id && billingCycle === 'monthly') {
           targetPriceId = planData.stripe_price_id;
        } else {
           // If yearly, we might need a different price ID. 
           // For this demo, let's assume we use the one passed or search for it.
           // Searching Stripe Prices for this product + interval
           const prices = await stripe.prices.list({
             product: planData.stripe_product_id || undefined,
             active: true,
             limit: 10
           });
           const matchingPrice = prices.data.find(p => p.recurring?.interval === (billingCycle === 'yearly' ? 'year' : 'month'));
           if (matchingPrice) targetPriceId = matchingPrice.id;
        }
      }
    }

    if (!targetPriceId) throw new Error("Price ID could not be determined");


    // Get or create Stripe customer
    const { data: company } = await supabase
      .from("companies")
      .select("stripe_customer_id, name")
      .eq("id", companyId)
      .single();

    let customerId = company?.stripe_customer_id;

    if (!customerId) {
      const existing = await stripe.customers.list({ email: user.email, limit: 1 });
      if (existing.data.length > 0) {
        customerId = existing.data[0].id;
      } else {
        const customer = await stripe.customers.create({
          email: user.email,
          name: company?.name || user.email,
          metadata: { company_id: companyId, created_by: user.id },
        });
        customerId = customer.id;
      }

      await supabase
        .from("companies")
        .update({ stripe_customer_id: customerId })
        .eq("id", companyId);

      log("Stripe customer created/linked", { customerId });
    }

    const origin = req.headers.get("origin") || "https://talent-amplified-ai.lovable.app";

    // Build checkout session options
    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      line_items: [{ price: targetPriceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${origin}/minha-assinatura?checkout=success`,
      cancel_url: `${origin}/minha-assinatura?checkout=cancelled`,
      metadata: {
        company_id: companyId,
        initiated_by_user_id: user.id,
        plan_price_id: targetPriceId,
        plan_slug: planSlug || "",
      },

      subscription_data: {
        metadata: {
          company_id: companyId,
        },
      },
    };

    // Handle coupon
    if (couponCode) {
      const cleanCode = couponCode.toUpperCase().trim();
      log("Processing coupon", { code: cleanCode });

      // Validate coupon in DB
      const { data: coupon } = await supabase
        .from("coupons")
        .select("*")
        .eq("code", cleanCode)
        .eq("active", true)
        .single();

      if (coupon) {
        // Check expiration
        if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
          throw new Error("Cupom expirado");
        }

        // Check max redemptions
        if (coupon.max_redemptions && coupon.current_redemptions >= coupon.max_redemptions) {
          throw new Error("Limite de uso do cupom atingido");
        }

        // Check if company already used
        const { data: existingRedemption } = await supabase
          .from("coupon_redemptions")
          .select("id")
          .eq("coupon_id", coupon.id)
          .eq("company_id", companyId)
          .limit(1);

        if (existingRedemption && existingRedemption.length > 0) {
          throw new Error("Cupom já utilizado pela sua empresa");
        }

        // Apply coupon based on type
        if (coupon.type === "trial") {
          // Pure trial — add trial days to subscription
          sessionParams.subscription_data!.trial_period_days = coupon.trial_days || 14;
          log("Applied trial coupon", { days: coupon.trial_days });
        } else if (coupon.stripe_promotion_code_id) {
          // Percentage, fixed, or hybrid — use Stripe promotion code
          sessionParams.discounts = [{ promotion_code: coupon.stripe_promotion_code_id }];
          log("Applied Stripe promotion code", { promoId: coupon.stripe_promotion_code_id });

          // Hybrid: also add trial days
          if (coupon.type === "hybrid" && coupon.trial_days > 0) {
            sessionParams.subscription_data!.trial_period_days = coupon.trial_days;
          }
        }

        // Record the redemption
        await supabase.from("coupon_redemptions").insert({
          coupon_id: coupon.id,
          company_id: companyId,
          stripe_customer_id: customerId,
          status: "pending",
        });

        // Increment counter
        await supabase.rpc("increment_coupon_redemptions" as any, { _coupon_id: coupon.id }).catch(() => {
          // Fallback: direct update via service role
          supabase.from("coupons").update({ current_redemptions: coupon.current_redemptions + 1 }).eq("id", coupon.id);
        });

        // Add coupon info to metadata
        sessionParams.metadata!.coupon_code = cleanCode;
        sessionParams.metadata!.coupon_id = coupon.id;
      } else {
        log("Coupon not found or inactive", { code: cleanCode });
        throw new Error("Cupom inválido");
      }
    }

    const session = await stripe.checkout.sessions.create(sessionParams);
    log("Checkout session created", { sessionId: session.id, url: session.url });

    return new Response(JSON.stringify({ url: session.url }), {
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
