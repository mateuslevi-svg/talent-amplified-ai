import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CreditCard, CheckCircle2, AlertTriangle, Loader2, ArrowRight,
  Shield, Zap, Crown, RefreshCw, ExternalLink, BarChart3
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, STRIPE_PLANS, type PlanCode } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import { Progress } from "@/components/ui/progress";

const PLAN_DISPLAY: Record<PlanCode, { name: string; icon: typeof Shield; color: string }> = {
  starter: { name: "Starter", icon: Shield, color: "text-muted-foreground" },
  growth: { name: "Growth", icon: Zap, color: "text-primary" },
  enterprise: { name: "Enterprise", icon: Crown, color: "text-amber-500" },
};

const MinhaAssinatura = () => {
  const { subscription, checkSubscription, isAdmin, isEmpresa } = useAuth();
  const [searchParams] = useSearchParams();
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  // Handle checkout return
  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (checkout === "success") {
      toast.success("Assinatura realizada com sucesso! Atualizando dados...");
      setTimeout(() => checkSubscription(), 2000);
    } else if (checkout === "cancelled") {
      toast.info("Checkout cancelado.");
    }
  }, [searchParams, checkSubscription]);

  const handleCheckout = async (priceId: string) => {
    setCheckoutLoading(priceId);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { priceId },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, '_blank');
    } catch (err: any) {
      toast.error("Erro ao iniciar checkout: " + (err.message || "Tente novamente"));
    } finally {
      setCheckoutLoading(null);
    }
  };

  const handlePortal = async () => {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('customer-portal');
      if (error) throw error;
      if (data?.url) window.open(data.url, '_blank');
    } catch (err: any) {
      toast.error(err.message || "Erro ao abrir portal de assinatura");
    } finally {
      setPortalLoading(false);
    }
  };

  const plan = PLAN_DISPLAY[subscription.plan] || PLAN_DISPLAY.starter;
  const PlanIcon = plan.icon;
  const isDelinquent = ['past_due', 'unpaid', 'incomplete'].includes(subscription.subscription_status);
  const isCanceled = subscription.subscription_status === 'canceled';
  const isTrialing = subscription.subscription_status === 'trialing';
  const trialDaysLeft = subscription.trial_ends_at
    ? Math.max(0, Math.ceil((new Date(subscription.trial_ends_at).getTime() - Date.now()) / 86400000))
    : 0;

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container max-w-4xl py-8">
        <div className="mb-8">
          <h1 className="font-heading text-2xl font-bold text-foreground">Minha Assinatura</h1>
          <p className="text-sm text-muted-foreground">Gerencie seu plano, limites e cobrança</p>
        </div>

        {/* Trial Banner */}
        {isTrialing && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-xl border border-primary/30 bg-primary/5 p-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <Zap className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-foreground">
                  🎁 Período de teste gratuito — {trialDaysLeft} {trialDaysLeft === 1 ? 'dia restante' : 'dias restantes'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Você está usando o plano Growth gratuitamente. Ao final do trial, sua conta será rebaixada para o plano Starter.
                  Assine para manter todos os recursos.
                </p>
                {subscription.trial_ends_at && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Trial expira em: {new Date(subscription.trial_ends_at).toLocaleDateString('pt-BR')}
                  </p>
                )}
                <Link
                  to="/planos"
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <CreditCard className="h-3 w-3" />
                  Escolher plano e assinar
                </Link>
              </div>
            </div>
          </motion.div>
        )}

        {/* Delinquent Banner */}
        {isDelinquent && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div>
                <p className="font-semibold text-destructive">Pendência na assinatura</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Seu plano está com pagamento pendente. Regularize para continuar usando todos os recursos.
                </p>
                <button
                  onClick={handlePortal}
                  disabled={portalLoading}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-destructive px-4 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
                >
                  {portalLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <CreditCard className="h-3 w-3" />}
                  Regularizar agora
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* Upgrade CTA — Starter / Growth */}
        {(subscription.plan === "starter" || subscription.plan === "growth") &&
          subscription.subscription_active &&
          !isTrialing && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 shadow-sm"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15">
                    {subscription.plan === "starter" ? (
                      <Zap className="h-5 w-5 text-primary" />
                    ) : (
                      <Crown className="h-5 w-5 text-amber-500" />
                    )}
                  </div>
                  <div>
                    <p className="font-heading text-base font-bold text-foreground">
                      {subscription.plan === "starter"
                        ? "Desbloqueie mais vagas, usuários e IA com o Growth"
                        : "Leve sua operação ao próximo nível com o Enterprise"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {subscription.plan === "starter"
                        ? "Pipeline completo, score inteligente e suporte prioritário."
                        : "Vagas ilimitadas, IA avançada, dashboard executivo e suporte dedicado."}
                    </p>
                  </div>
                </div>
                <Link
                  to="/planos"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-md transition-all hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5"
                >
                  Fazer upgrade
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          )}

        {/* Current Plan Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 rounded-xl border border-border bg-card p-6 shadow-sm"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10`}>
                <PlanIcon className={`h-6 w-6 ${plan.color}`} />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-foreground">Plano {plan.name}</h2>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    isTrialing
                      ? "bg-primary/10 text-primary"
                      : subscription.subscription_active
                        ? "bg-emerald-100 text-emerald-700"
                        : isDelinquent
                          ? "bg-destructive/10 text-destructive"
                          : isCanceled
                            ? "bg-amber-100 text-amber-700"
                            : "bg-secondary text-muted-foreground"
                  }`}>
                    {isTrialing ? `Trial • ${trialDaysLeft}d` : subscription.subscription_active ? "Ativo" : isDelinquent ? "Pendente" : isCanceled ? "Cancelado" : "Inativo"}
                  </span>
                  {subscription.canceled_at && (
                    <span className="text-xs text-muted-foreground">
                      Cancelado em {new Date(subscription.canceled_at).toLocaleDateString("pt-BR")}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => checkSubscription()}
                disabled={subscription.loading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-secondary"
                title="Atualizar status"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${subscription.loading ? "animate-spin" : ""}`} />
              </button>
              {subscription.subscribed && (
                <button
                  onClick={handlePortal}
                  disabled={portalLoading}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-secondary disabled:opacity-50"
                >
                  {portalLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ExternalLink className="h-3 w-3" />}
                  Gerenciar no Stripe
                </button>
              )}
            </div>
          </div>

          {/* Period info */}
          {subscription.current_period_end && (
            <div className="mt-4 rounded-lg bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">
                Próxima cobrança: <span className="font-semibold text-foreground">{new Date(subscription.current_period_end).toLocaleDateString("pt-BR")}</span>
              </p>
            </div>
          )}
        </motion.div>

        {/* Usage / Limits */}
        {subscription.limits && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mb-6 rounded-xl border border-border bg-card p-6 shadow-sm"
          >
            <div className="mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h3 className="font-heading text-sm font-semibold text-foreground">Consumo do Plano</h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Vagas ativas</p>
                <p className="mt-1 font-heading text-lg font-bold text-foreground">
                  — / {subscription.limits.max_jobs >= 9999 ? "∞" : subscription.limits.max_jobs}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Candidatos por vaga</p>
                <p className="mt-1 font-heading text-lg font-bold text-foreground">
                  — / {subscription.limits.max_candidates_per_job >= 9999 ? "∞" : subscription.limits.max_candidates_per_job}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Análises de IA (mês)</p>
                <p className="mt-1 font-heading text-lg font-bold text-foreground">
                  {subscription.limits.ai_used} / {subscription.limits.max_ai >= 9999 ? "∞" : subscription.limits.max_ai}
                </p>
                {subscription.limits.max_ai < 9999 && (
                  <Progress
                    value={(subscription.limits.ai_used / subscription.limits.max_ai) * 100}
                    className="mt-2 h-1.5"
                  />
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* Plan comparison / Upgrade */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="rounded-xl border border-border bg-card p-6 shadow-sm"
        >
          <h3 className="mb-6 font-heading text-base font-semibold text-foreground">
            {subscription.plan === 'starter' ? 'Faça upgrade para desbloquear mais recursos' : 'Comparação de planos'}
          </h3>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                code: "starter" as PlanCode,
                name: "Starter",
                price: "R$ 197",
                features: STRIPE_PLANS.starter.features as unknown as string[],
                priceId: STRIPE_PLANS.starter.price_id as string | null,
              },
              {
                code: "growth" as PlanCode,
                name: "Growth",
                price: "R$ 297",
                features: STRIPE_PLANS.growth.features as unknown as string[],
                priceId: STRIPE_PLANS.growth.price_id as string | null,
              },
              {
                code: "enterprise" as PlanCode,
                name: "Enterprise",
                price: "Sob consulta",
                features: STRIPE_PLANS.enterprise.features as unknown as string[],
                priceId: STRIPE_PLANS.enterprise.price_id as string | null,
              },
            ].map((p) => {
              const isCurrent = subscription.plan === p.code;
              const isUpgrade = !isCurrent && (
                (subscription.plan === 'starter') ||
                (subscription.plan === 'growth' && p.code === 'enterprise')
              );

              return (
                <div
                  key={p.code}
                  className={`rounded-xl border p-4 ${
                    isCurrent ? "border-primary ring-2 ring-primary/20" : "border-border"
                  }`}
                >
                  {isCurrent && (
                    <span className="mb-2 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      Plano atual
                    </span>
                  )}
                  <h4 className="font-heading text-sm font-bold text-foreground">{p.name}</h4>
                  <p className="mt-1 font-heading text-xl font-extrabold text-foreground">
                    {p.price}<span className="text-xs font-normal text-muted-foreground">/mês</span>
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {isUpgrade && p.priceId && (
                    <button
                      onClick={() => handleCheckout(p.priceId!)}
                      disabled={checkoutLoading === p.priceId}
                      className="mt-4 flex h-8 w-full items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                    >
                      {checkoutLoading === p.priceId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <>
                          Fazer upgrade <ArrowRight className="ml-1 h-3 w-3" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default MinhaAssinatura;
