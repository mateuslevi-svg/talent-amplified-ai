import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const PRODUCT_TO_PLAN_SLUG: Record<string, string> = {
  "prod_UFm0X9tBgCZSx6": "starter",
  "prod_UFm0kHXxcxZOtD": "growth",
  "prod_UFlXVBNcbEmZEL": "enterprise",
};


const log = (step: string, details?: Record<string, unknown>) => {
  console.log(`[STRIPE-WEBHOOK] ${step}`, details ? JSON.stringify(details) : "");
};

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!stripeKey || !webhookSecret) {
    log("ERROR: Missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET");
    return new Response("Server config error", { status: 500 });
  }

  const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Verify signature
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    log("ERROR: No stripe-signature header");
    return new Response("No signature", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
  } catch (err) {
    log("ERROR: Signature verification failed", { error: (err as Error).message });
    return new Response("Invalid signature", { status: 400 });
  }

  log("Event received", { id: event.id, type: event.type });

  // Idempotency check
  const { data: existing } = await supabase
    .from("subscription_events")
    .select("id")
    .eq("stripe_event_id", event.id)
    .maybeSingle();

  if (existing) {
    log("Event already processed, skipping", { event_id: event.id });
    return new Response(JSON.stringify({ received: true, skipped: true }), { status: 200 });
  }

  // Helper: find company by stripe_customer_id or metadata
  const findCompanyId = async (customerId: string, metadata?: Record<string, string>): Promise<string | null> => {
    if (metadata?.company_id) return metadata.company_id;
    const { data } = await supabase
      .from("companies")
      .select("id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    return data?.id ?? null;
  };

  // Helper: update company subscription state
  const updateCompany = async (companyId: string, updates: Record<string, unknown>) => {
    const { error } = await supabase.from("companies").update(updates).eq("id", companyId);
    if (error) log("ERROR updating company", { companyId, error: error.message });
  };

  // Helper: upsert subscription record
  const upsertSubscription = async (sub: Stripe.Subscription, companyId: string) => {
    const productId = (sub.items.data[0]?.price?.product as string) ?? null;
    const planSlug = productId ? (PRODUCT_TO_PLAN_SLUG[productId] || "starter") : "starter";

    // Get plan_id from slug
    const { data: planData } = await supabase
      .from("plans")
      .select("id, name")
      .eq("slug", planSlug)
      .single();

    const subData = {
      company_id: companyId,
      plan_id: planData?.id,
      stripe_customer_id: sub.customer as string,
      stripe_subscription_id: sub.id,
      stripe_price_id: sub.items.data[0]?.price?.id ?? null,
      status: sub.status,
      current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
      current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
      cancel_at_period_end: sub.cancel_at_period_end,
      canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
      is_trial: sub.status === "trialing",
      trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      billing_cycle: sub.items.data[0]?.price?.recurring?.interval === "year" ? "yearly" : "monthly",
    };

    const { error } = await supabase
      .from("subscriptions")
      .upsert(subData, { onConflict: "stripe_subscription_id" });
    if (error) log("ERROR upserting subscription", { error: error.message });

    // Update company (Legacy support)
    const isActive = ["active", "trialing"].includes(sub.status);
    await updateCompany(companyId, {
      stripe_subscription_id: sub.id,
      subscription_status: sub.status,
      subscription_active: isActive,
      current_period_end: subData.current_period_end,
      canceled_at: subData.canceled_at,
      plan_code: planSlug,
    });

    // Record billing event
    await supabase.from("billing_events").insert({
      company_id: companyId,
      type: `subscription_${sub.status}`,
      payload: { stripe_subscription_id: sub.id, plan_slug: planSlug },
    });
  };

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        log("Checkout completed", { session_id: session.id, customer: session.customer });

        const companyId = await findCompanyId(session.customer as string, session.metadata as Record<string, string>);
        if (!companyId) break;

        await updateCompany(companyId, { stripe_customer_id: session.customer as string });

        if (session.subscription) {
          const sub = await stripe.subscriptions.retrieve(session.subscription as string);
          await upsertSubscription(sub, companyId);
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const companyId = await findCompanyId(sub.customer as string, sub.metadata as Record<string, string>);
        if (companyId) await upsertSubscription(sub, companyId);
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const companyId = await findCompanyId(sub.customer as string);
        if (!companyId) break;

        await supabase
          .from("subscriptions")
          .update({ status: "canceled", canceled_at: new Date().toISOString() })
          .eq("stripe_subscription_id", sub.id);

        await updateCompany(companyId, {
          subscription_status: "canceled",
          subscription_active: false,
          plan_code: "starter",
        });

        await supabase.from("billing_events").insert({
          company_id: companyId,
          type: "subscription_deleted",
          payload: { stripe_subscription_id: sub.id },
        });
        break;
      }

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        if (!invoice.subscription) break;
        const companyId = await findCompanyId(invoice.customer as string);
        if (!companyId) break;

        const status = event.type === "invoice.paid" ? "paid" : "failed";
        await supabase
          .from("subscriptions")
          .update({ latest_invoice_id: invoice.id, last_payment_status: status })
          .eq("stripe_subscription_id", invoice.subscription as string);

        if (status === "failed") {
          await updateCompany(companyId, { subscription_status: "past_due", subscription_active: false });
        }
        break;
      }
    }

    // Record event as processed
    await supabase.from("subscription_events").insert({
      stripe_event_id: event.id,
      stripe_event_type: event.type,
      processed: true,
    });

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    log("ERROR processing event", { event_id: event.id, error: (err as Error).message });
    return new Response(JSON.stringify({ error: "Processing failed" }), { status: 500 });
  }
});
