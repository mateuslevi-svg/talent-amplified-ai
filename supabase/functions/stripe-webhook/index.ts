import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const PRODUCT_TO_PLAN: Record<string, { code: string; max_jobs: number; max_candidates_per_job: number; max_ai: number }> = {
  "prod_UFlIs7sl0Uq0FJ": { code: "growth", max_jobs: 20, max_candidates_per_job: 500, max_ai: 100 },
  "prod_UFlXVBNcbEmZEL": { code: "enterprise", max_jobs: 9999, max_candidates_per_job: 9999, max_ai: 9999 },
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
    const priceId = sub.items.data[0]?.price?.id ?? null;
    const productId = (sub.items.data[0]?.price?.product as string) ?? null;
    const planInfo = productId ? PRODUCT_TO_PLAN[productId] : null;

    const subData = {
      company_id: companyId,
      stripe_customer_id: sub.customer as string,
      stripe_subscription_id: sub.id,
      stripe_price_id: priceId,
      status: sub.status,
      current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
      current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
      cancel_at_period_end: sub.cancel_at_period_end,
      canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
    };

    const { error } = await supabase
      .from("subscriptions")
      .upsert(subData, { onConflict: "stripe_subscription_id" });
    if (error) log("ERROR upserting subscription", { error: error.message });

    // Update company
    const isActive = ["active", "trialing"].includes(sub.status);
    await updateCompany(companyId, {
      stripe_subscription_id: sub.id,
      subscription_status: sub.status,
      subscription_active: isActive,
      current_period_end: subData.current_period_end,
      canceled_at: subData.canceled_at,
      plan_code: planInfo?.code ?? "starter",
    });

    // Update company_plans limits
    if (planInfo) {
      await supabase
        .from("company_plans")
        .update({
          plan_name: planInfo.code,
          max_jobs: planInfo.max_jobs,
          max_candidates_per_job: planInfo.max_candidates_per_job,
          max_ai_analyses_per_month: planInfo.max_ai,
          is_active: isActive,
        })
        .eq("company_id", companyId);
    }
  };

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        log("Checkout completed", {
          session_id: session.id,
          customer: session.customer,
          subscription: session.subscription,
          metadata: session.metadata,
        });

        const companyId = await findCompanyId(session.customer as string, session.metadata as Record<string, string>);
        if (!companyId) {
          log("ERROR: No company found for checkout session", { customer: session.customer });
          break;
        }

        // Link stripe_customer_id if not yet linked
        await updateCompany(companyId, {
          stripe_customer_id: session.customer as string,
        });

        // If subscription, it will be handled by subscription.created/updated
        if (session.subscription) {
          const sub = await stripe.subscriptions.retrieve(session.subscription as string);
          await upsertSubscription(sub, companyId);
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        log(`Subscription ${event.type.split(".").pop()}`, {
          sub_id: sub.id,
          status: sub.status,
          customer: sub.customer,
        });

        const companyId = await findCompanyId(sub.customer as string, sub.metadata as Record<string, string>);
        if (!companyId) {
          log("ERROR: No company found for subscription", { customer: sub.customer });
          break;
        }

        await upsertSubscription(sub, companyId);
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        log("Subscription deleted", { sub_id: sub.id, customer: sub.customer });

        const companyId = await findCompanyId(sub.customer as string);
        if (!companyId) break;

        // Update subscription record
        await supabase
          .from("subscriptions")
          .update({
            status: "canceled",
            canceled_at: new Date().toISOString(),
          })
          .eq("stripe_subscription_id", sub.id);

        // Downgrade company
        await updateCompany(companyId, {
          subscription_status: "canceled",
          subscription_active: false,
          canceled_at: new Date().toISOString(),
          plan_code: "starter",
          stripe_subscription_id: null,
        });

        // Reset company_plans to free
        await supabase
          .from("company_plans")
          .update({
            plan_name: "free",
            max_jobs: 3,
            max_candidates_per_job: 50,
            max_ai_analyses_per_month: 10,
            is_active: true,
          })
          .eq("company_id", companyId);

        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        log("Invoice paid", {
          invoice_id: invoice.id,
          customer: invoice.customer,
          subscription: invoice.subscription,
        });

        if (!invoice.subscription) break;

        const companyId = await findCompanyId(invoice.customer as string);
        if (!companyId) break;

        // Update subscription payment status
        await supabase
          .from("subscriptions")
          .update({
            latest_invoice_id: invoice.id,
            last_payment_status: "paid",
          })
          .eq("stripe_subscription_id", invoice.subscription as string);

        // Ensure company is active
        await updateCompany(companyId, {
          subscription_active: true,
        });

        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        log("Invoice payment failed", {
          invoice_id: invoice.id,
          customer: invoice.customer,
          subscription: invoice.subscription,
        });

        if (!invoice.subscription) break;

        const companyId = await findCompanyId(invoice.customer as string);
        if (!companyId) break;

        await supabase
          .from("subscriptions")
          .update({
            latest_invoice_id: invoice.id,
            last_payment_status: "failed",
          })
          .eq("stripe_subscription_id", invoice.subscription as string);

        // Mark company as past_due
        await updateCompany(companyId, {
          subscription_status: "past_due",
          subscription_active: false,
        });

        break;
      }

      case "customer.subscription.trial_will_end": {
        const sub = event.data.object as Stripe.Subscription;
        log("Trial ending soon", { sub_id: sub.id, customer: sub.customer });
        // Could send notification here
        break;
      }

      default:
        log("Unhandled event type", { type: event.type });
    }

    // Record event as processed
    await supabase.from("subscription_events").insert({
      company_id: null, // could be populated but not critical
      stripe_event_id: event.id,
      stripe_event_type: event.type,
      processed: true,
      payload_summary: {
        type: event.type,
        created: event.created,
        livemode: event.livemode,
      },
    });

    log("Event processed successfully", { event_id: event.id });
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    log("ERROR processing event", { event_id: event.id, error: (err as Error).message });
    return new Response(JSON.stringify({ error: "Processing failed" }), { status: 500 });
  }
});
