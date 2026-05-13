import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Zap,
  Loader2,
  MessageCircle,
  Infinity,
  ShieldCheck,
  TrendingUp,
  ArrowUpCircle,
  Clock,
  Shield,
  ZapOff,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import SEO from "@/components/SEO";


import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface PlanFeature {
  feature_key: string;
  limit_value: string | number | boolean;
}

interface Plan {
  id: string;
  name: string;
  slug: string;
  price_monthly: number;
  price_yearly: number;
  description: string;
  stripe_price_id: string | null;
  features: PlanFeature[];
}

const FAQ_ITEMS = [
  {
    q: "Posso testar antes de contratar?",
    a: "Sim, você pode começar gratuitamente no plano Starter para validar sua operação ou solicitar uma demo personalizada.",
  },
  {
    q: "Posso mudar de plano depois?",
    a: "Sim, você pode fazer upgrade ou downgrade a qualquer momento diretamente pelo seu painel de faturamento.",
  },
  {
    q: "Como funciona a economia do plano anual?",
    a: "Ao optar pelo pagamento anual, você recebe um desconto de 20%, o que equivale a 2 meses grátis de plataforma.",
  },
  {
    q: "O que acontece se eu atingir o limite do plano?",
    a: "O sistema notificará você com antecedência e oferecerá opções de upgrade para garantir que seu recrutamento nunca pare.",
  },
];

const Planos = () => {
  const { user, isEmpresa, subscription } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  useEffect(() => {
    fetchPlans();
  }, []);

  const fetchPlans = async () => {
    try {
      const { data, error } = await supabase
        .from("plans")
        .select(`
          id,
          name,
          slug,
          price_monthly,
          price_yearly,
          description,
          stripe_price_id,
          plan_features (
            feature_key,
            limit_value
          )
        `)
        .eq("is_active", true)
        .order("price_monthly", { ascending: true });

      if (error) throw error;
      
      const formattedPlans = data.map((p: any) => ({
        ...p,
        features: p.plan_features,
      }));
      
      setPlans(formattedPlans);
    } catch (err) {
      console.error("Erro ao buscar planos:", err);
      toast.error("Erro ao carregar planos");
    } finally {
      setLoadingPlans(false);
    }
  };


  const handleCheckout = async (slug: string) => {
    if (!user) {
      navigate("/cadastro-empresa");
      return;
    }
    if (!isEmpresa) {
      toast.error("Você precisa cadastrar uma empresa antes de assinar.");
      navigate("/cadastro-empresa");
      return;
    }

    const plan = plans.find(p => p.slug === slug);
    if (!plan) return;

    setCheckoutLoading(slug);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { 
          planSlug: slug, 
          billingCycle,
        },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      toast.error("Erro ao iniciar checkout: " + (err.message || "Tente novamente"));
    } finally {
      setCheckoutLoading(null);
    }
  };



  const getPlanDetails = (slug: string) => {
    switch (slug) {
      case 'starter':
        return {
          subtitle: "Para empresas começando",
          cta: "Começar agora",
          icon: Zap,
          color: "text-slate-500",
          features: [
            "Até 3 vagas ativas",
            "Até 2 usuários",
            "Pipeline básico",
            "Score simples de candidatos",
            "50 análises IA/mês",
            "Dashboard básico"
          ]
        };
      case 'growth':
        return {
          subtitle: "O ATS inteligente para RHs modernos",
          cta: "Assinar agora",
          icon: Sparkles,
          color: "text-primary",
          features: [
            "Até 10 vagas ativas",
            "Até 5 usuários",
            "Pipeline personalizável",
            "IA automática e Score inteligente",
            "500 análises IA/mês",
            "Automação de etapas e WhatsApp ATS",
            "Relatórios avançados e Suporte prioritário"
          ]
        };
      case 'enterprise':
        return {
          subtitle: "IA enterprise para operações escaláveis",
          cta: "Falar com especialista",
          icon: Shield,
          color: "text-orange-500",
          features: [
            "Vagas e usuários ilimitados",
            "IA Enterprise avançada",
            "Pipelines ilimitados",
            "API Pública e Webhooks",
            "Analytics executivo e Multiunidades",
            "SLA premium e Suporte dedicado",
            "White label e Workflows avançados"
          ]
        };
      default:
        return { subtitle: "", cta: "Assinar", icon: Zap, color: "text-slate-500", features: [] };
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="Planos e Precos" 
        description="Conheca os planos do Amplify Talentos: Starter, Growth e Enterprise. Transforme seu recrutamento com IA, automacoes e pipeline ATS inteligente. Teste gratuito de 14 dias."
        canonical="https://amplifytalentos.com.br/planos"
        schema={{
          "@context": "https://schema.org",
          "@type": "Product",
          "name": "Amplify Talentos - Plataforma de Recrutamento com IA",
          "description": "Plataforma de recrutamento e selecao com inteligencia artificial, pipeline ATS e automacoes.",
          "brand": {
            "@type": "Brand",
            "name": "Amplify Talentos"
          },
          "offers": {
            "@type": "AggregateOffer",
            "lowPrice": "0",
            "highPrice": "0",
            "priceCurrency": "BRL",
            "availability": "https://schema.org/InStock"
          }
        }}
      />
      <PortalHeader />


      {/* ─── HERO ─── */}
      <section className="relative overflow-hidden bg-slate-950 px-4 pt-20 pb-32 md:pt-32 md:pb-48">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute left-[5%] top-[10%] h-96 w-96 rounded-full bg-primary/30 blur-[120px]" />
          <div className="absolute right-[5%] bottom-[10%] h-96 w-96 rounded-full bg-orange-500/20 blur-[120px]" />
        </div>

        <div className="container relative z-10 mx-auto max-w-4xl text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <Badge variant="outline" className="mb-6 border-white/20 bg-white/5 px-4 py-1 text-white/80 backdrop-blur-md">
              <Sparkles className="mr-2 h-3.5 w-3.5 text-orange-400" />
              Nova Engine de Recrutamento IA-First
            </Badge>

            <h1 className="font-heading text-4xl font-extrabold leading-[1.1] tracking-tight text-white md:text-6xl lg:text-7xl">
              Evolua seu RH com
              <br />
              <span className="bg-gradient-to-r from-primary via-orange-400 to-orange-600 bg-clip-text text-transparent">
                Inteligência de Escala
              </span>
            </h1>

            <p className="mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-slate-400">
              Do Starter ao Enterprise, o Amplify Talentos oferece a tecnologia que grandes empresas usam, simplificada para o seu time crescer com precisão.
            </p>

            <div className="mt-12 flex items-center justify-center gap-4">
              <Label htmlFor="billing-cycle" className={`text-sm font-medium ${billingCycle === 'monthly' ? 'text-white' : 'text-slate-500'}`}>Mensal</Label>
              <Switch 
                id="billing-cycle" 
                checked={billingCycle === 'yearly'} 
                onCheckedChange={(checked) => setBillingCycle(checked ? 'yearly' : 'monthly')}
              />
              <Label htmlFor="billing-cycle" className={`text-sm font-medium ${billingCycle === 'yearly' ? 'text-white' : 'text-slate-500'}`}>
                Anual <span className="ml-1 rounded-full bg-green-500/20 px-2 py-0.5 text-[10px] text-green-400">Economize 20%</span>
              </Label>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── PRICING CARDS ─── */}
      <section id="planos" className="relative -mt-24 pb-24 md:-mt-32 md:pb-32">
        <div className="container">
          <div className="grid gap-8 lg:grid-cols-3">
            {loadingPlans ? (
              <div className="col-span-full flex h-64 items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
              </div>
            ) : (
              plans.map((plan, i) => {
                const details = getPlanDetails(plan.slug);
                const isGrowth = plan.slug === 'growth';
                const isEnterprise = plan.slug === 'enterprise';
                const currentPrice = billingCycle === 'monthly' ? plan.price_monthly : (plan.price_yearly / 12);
                const isCurrentPlan = subscription?.plan === plan.slug;

                return (
                  <motion.div
                    key={plan.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className={`relative flex flex-col rounded-[2.5rem] border bg-card p-8 transition-all hover:translate-y-[-4px] ${
                      isGrowth 
                        ? "border-primary shadow-2xl shadow-primary/20 scale-105 z-10 bg-gradient-to-b from-card to-primary/5" 
                        : "border-border shadow-xl"
                    }`}
                  >
                    {isGrowth && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-primary px-6 py-1.5 text-[10px] font-black text-primary-foreground shadow-lg uppercase tracking-[0.2em]">
                        🔥 Mais Popular
                      </div>
                    )}

                    <div className="mb-8">
                      <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 ${details.color}`}>
                        <details.icon className="h-6 w-6" />
                      </div>
                      <h3 className="font-heading text-2xl font-bold text-foreground">{plan.name}</h3>
                      <p className="mt-2 text-sm font-medium text-primary/80">{details.subtitle}</p>
                      <div className="mt-6 flex items-baseline gap-1">
                        <span className="text-sm font-semibold text-muted-foreground self-start mt-1">R$</span>
                        <span className="text-5xl font-black tracking-tighter text-foreground">
                          {isEnterprise ? "1.497" : currentPrice.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                        </span>
                        <span className="text-sm font-medium text-muted-foreground">/mês</span>
                        {isEnterprise && <span className="ml-1 text-xs font-medium text-muted-foreground">*</span>}
                      </div>

                      {billingCycle === 'yearly' && plan.price_monthly > 0 && (
                        <p className="mt-2 text-[10px] font-bold text-green-500 uppercase tracking-wider">
                          Cobrado anualmente (R$ {plan.price_yearly.toLocaleString('pt-BR')})
                        </p>
                      )}
                    </div>

                    <div className="mb-8 flex-1">
                      <p className="mb-6 text-sm leading-relaxed text-muted-foreground">{plan.description}</p>
                      <ul className="space-y-4">
                        {details.features.map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-3 text-sm text-foreground/80">
                            <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${isGrowth ? 'text-primary' : 'text-slate-400'}`} />
                            <span className="leading-tight">{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {isEnterprise ? (
                      <Link
                        to="/contato"
                        className={`group relative flex h-14 w-full items-center justify-center overflow-hidden rounded-2xl text-sm font-black transition-all border-2 border-slate-200 text-slate-900 hover:border-primary hover:text-primary dark:border-slate-800 dark:text-white`}
                      >
                        <span className="flex items-center gap-2">
                          Falar com especialista
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </span>
                      </Link>
                    ) : (
                      <button
                        onClick={() => handleCheckout(plan.slug)}
                        disabled={checkoutLoading === plan.slug}
                        className={`group relative flex h-14 w-full items-center justify-center overflow-hidden rounded-2xl text-sm font-black transition-all ${
                          isCurrentPlan
                            ? "border-2 border-primary/20 bg-primary/5 text-primary"
                            : isGrowth
                              ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:scale-[1.02] active:scale-[0.98]"
                              : "border-2 border-slate-200 text-slate-900 hover:border-primary hover:text-primary dark:border-slate-800 dark:text-white"
                        }`}
                      >
                        {checkoutLoading === plan.slug ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : isCurrentPlan ? (
                          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Plano Atual</span>
                        ) : (
                          <span className="flex items-center gap-2">
                            {details.cta}
                            {!isCurrentPlan && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
                          </span>
                        )}
                      </button>
                    )}
                    
                    {isGrowth && (
                      <p className="mt-4 text-center text-[11px] font-medium text-primary/60">
                        O plano ideal para empresas que desejam automatizar recrutamento com IA.
                      </p>
                    )}
                    {isEnterprise && (
                      <p className="mt-4 text-center text-[11px] font-medium text-orange-500/60 leading-tight">
                        * Preço base para até 50 usuários. Estrutura enterprise para operações de recrutamento em escala.
                      </p>
                    )}

                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* ─── ADDONS PREVIEW (STRUCTURE PREPARED) ─── */}
      <section className="bg-slate-50 py-24 dark:bg-slate-900/50">
        <div className="container">
          <div className="mb-16 text-center">
            <Badge variant="outline" className="mb-4">Escale conforme sua necessidade</Badge>
            <h2 className="font-heading text-4xl font-bold">Add-ons Premium</h2>
            <p className="mt-4 text-muted-foreground">Recursos modulares para turbinar sua plataforma.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: MessageCircle, name: "WhatsApp ATS", desc: "Automação completa e notificações via WhatsApp.", status: "Em breve" },
              { icon: ShieldCheck, name: "IA Enterprise", desc: "Modelos contextuais treinados para sua cultura.", status: "Disponível" },
              { icon: TrendingUp, name: "Analytics Pro", desc: "Dashboards de BI integrados e exportação total.", status: "Disponível" },
              { icon: Infinity, name: "Multi-unidades", desc: "Gestão centralizada de múltiplas empresas ou filiais.", status: "Enterprise" },
            ].map((addon, i) => (
              <div key={i} className="group relative rounded-3xl border border-border bg-card p-8 shadow-sm transition-all hover:border-primary/50 hover:shadow-md">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <addon.icon className="h-6 w-6" />
                </div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="font-bold text-foreground">{addon.name}</h4>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary/60">{addon.status}</span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{addon.desc}</p>
                <div className="mt-6 border-t border-border pt-4">
                  <button className="text-xs font-bold text-primary transition-colors hover:text-primary/70">Saber mais →</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="container py-24">
        <div className="mx-auto max-w-3xl">
          <div className="mb-12 text-center">
            <h2 className="font-heading text-4xl font-bold text-foreground">Dúvidas Frequentes</h2>
            <p className="mt-4 text-muted-foreground">Tudo o que você precisa saber para começar.</p>
          </div>
          <Accordion type="single" collapsible className="w-full">
            {FAQ_ITEMS.map((item, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="border-b-border px-4 transition-all hover:bg-slate-50 dark:hover:bg-slate-900/30">
                <AccordionTrigger className="text-left font-bold text-foreground hover:no-underline">{item.q}</AccordionTrigger>
                <AccordionContent className="pb-6 text-muted-foreground leading-relaxed">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
};

export default Planos;
