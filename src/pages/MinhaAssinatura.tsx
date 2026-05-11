import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CreditCard, CheckCircle2, AlertTriangle, Loader2, ArrowRight,
  Shield, Zap, Crown, RefreshCw, ExternalLink, BarChart3, Sparkles
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type PlanCode } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import { Progress } from "@/components/ui/progress";
import { useCompanyPlan } from "@/hooks/useCompanyPlan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DemoRequestDialog } from "@/components/DemoRequestDialog";


const PLAN_DISPLAY: Record<string, { name: string; icon: any; color: string; price: string }> = {
  starter: { name: "Starter", icon: Shield, color: "text-slate-500", price: "R$ 147" },
  growth: { name: "Growth", icon: Sparkles, color: "text-primary", price: "R$ 497" },
  enterprise: { name: "Enterprise", icon: Crown, color: "text-orange-500", price: "R$ 1.497" },
};


const MinhaAssinatura = () => {
  const { subscription, checkSubscription, isEmpresa } = useAuth();
  const { data: fullPlan, isLoading: planLoading } = useCompanyPlan();
  const [searchParams] = useSearchParams();
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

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
      if (data?.url) window.location.href = data.url;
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
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      toast.error(err.message || "Erro ao abrir portal de assinatura");
    } finally {
      setPortalLoading(false);
    }
  };

  const planSlug = fullPlan?.slug || 'starter';
  const planInfo = PLAN_DISPLAY[planSlug] || PLAN_DISPLAY.starter;
  const PlanIcon = planInfo.icon;
  const isDelinquent = ['past_due', 'unpaid', 'incomplete'].includes(subscription.subscription_status);
  const isTrialing = subscription.subscription_status === 'trialing';

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container max-w-5xl py-8">
        <div className="mb-8">
          <h1 className="font-heading text-3xl font-bold text-foreground tracking-tight">Faturamento e Assinatura</h1>
          <p className="text-muted-foreground">Gerencie o plano da sua empresa e histórico de pagamentos.</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            {/* Current Plan Summary */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-border bg-card p-8 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-900 ${planInfo.color}`}>
                    <PlanIcon className="h-8 w-8" />
                  </div>
                  <div>
                    <h2 className="font-heading text-2xl font-bold">Plano {planInfo.name}</h2>
                    <div className="mt-1 flex items-center gap-2">
                       <Badge variant={subscription.subscription_active ? "default" : "secondary"}>
                         {subscription.subscription_active ? "Assinatura Ativa" : "Inativo"}
                       </Badge>
                       {fullPlan?.subscription?.billing_cycle && (
                         <span className="text-xs text-muted-foreground uppercase font-bold tracking-wider">
                           Cobrança {fullPlan.subscription.billing_cycle === 'yearly' ? 'Anual' : 'Mensal'}
                         </span>
                       )}
                    </div>
                  </div>
                </div>
                
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => checkSubscription()} disabled={subscription.loading}>
                    <RefreshCw className={`h-4 w-4 ${subscription.loading ? "animate-spin" : ""}`} />
                  </Button>
                  <Button variant="default" size="sm" onClick={handlePortal} disabled={portalLoading}>
                    {portalLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ExternalLink className="h-4 w-4 mr-2" />}
                    Configurações Stripe
                  </Button>
                </div>
              </div>

            {fullPlan?.subscription?.current_period_end && (
                <div className="mt-8 pt-6 border-t border-border flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Próxima renovação em:</span>
                  <span className="font-bold">{new Date(fullPlan.subscription.current_period_end).toLocaleDateString("pt-BR")}</span>
                </div>
              )}
            </motion.div>

            {/* Feature Usage */}
            <div className="grid gap-6 sm:grid-cols-2">
              <Card className="p-6 rounded-3xl">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 rounded-xl bg-primary/10 text-primary">
                    <Zap className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold">Uso de IA</h3>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-baseline">
                    <span className="text-3xl font-black">{fullPlan?.ai_analyses_used || 0}</span>
                    <span className="text-sm text-muted-foreground">de {fullPlan?.max_ai_analyses_per_month >= 9999 ? "∞" : fullPlan?.max_ai_analyses_per_month} créditos</span>
                  </div>
                  <Progress value={((fullPlan?.ai_analyses_used || 0) / (fullPlan?.max_ai_analyses_per_month || 1)) * 100} className="h-2" />
                  <p className="text-xs text-muted-foreground">Créditos de análise IA renovam mensalmente.</p>
                </div>
              </Card>

              <Card className="p-6 rounded-3xl">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold">Vagas Ativas</h3>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-baseline">
                    <span className="text-3xl font-black">—</span>
                    <span className="text-sm text-muted-foreground">de {fullPlan?.max_jobs >= 9999 ? "∞" : fullPlan?.max_jobs} vagas</span>
                  </div>
                  <Progress value={0} className="h-2" />
                  <p className="text-xs text-muted-foreground">Vagas publicadas simultaneamente.</p>
                </div>
              </Card>
            </div>
          </div>

          {/* Upgrade Anchor Card */}
          <div className="space-y-6">
             {planSlug !== 'enterprise' && (
               <motion.div
                 initial={{ opacity: 0, x: 20 }}
                 animate={{ opacity: 1, x: 0 }}
                 className="rounded-3xl bg-slate-900 p-8 text-white shadow-2xl"
               >
                 <Sparkles className="h-8 w-8 text-orange-400 mb-6" />
                 <h3 className="text-2xl font-bold mb-4">Upgrade para {planSlug === 'starter' ? 'Growth' : 'Enterprise'}</h3>
                 <p className="text-slate-400 text-sm mb-8 leading-relaxed">
                   {planSlug === 'starter' 
                    ? "Libere pipelines personalizados, 500 créditos de IA e automação completa de etapas." 
                    : "Obtenha escala ilimitada, IA Enterprise e suporte dedicado para sua operação."}
                 </p>
                 <Button asChild className="w-full h-12 bg-primary text-primary-foreground font-bold rounded-2xl hover:scale-[1.02] transition-transform">
                   <Link to="/planos">Ver Novos Planos</Link>
                 </Button>
               </motion.div>
             )}

             <Card className="p-6 rounded-3xl border-dashed">
                <h4 className="font-bold mb-4">Precisa de ajuda?</h4>
                <p className="text-xs text-muted-foreground mb-4">Dúvidas sobre faturamento ou limites? Nosso time está à disposição.</p>
                 <DemoRequestDialog
                   source="minha_assinatura_suporte"
                   defaultMessage="Preciso de ajuda com minha assinatura/limites do plano."
                   trigger={
                     <Button variant="outline" className="w-full text-xs rounded-xl">Falar com Suporte</Button>
                   }
                 />
             </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

const Card = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-card border border-border shadow-sm ${className}`}>
    {children}
  </div>
);

export default MinhaAssinatura;
