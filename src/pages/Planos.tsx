import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Zap,
  BarChart3,
  Brain,
  Target,
  Loader2,
  Star,
  MessageCircle,
  X,
  Tag,
  Check,
  ShieldCheck,
  TrendingUp,
  Infinity,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface PlanFeature {
  feature_key: string;
  limit_value: string | number | boolean;
}

interface Plan {
  id: string;
  name: string;
  slug: string;
  price_monthly: number;
  description: string;
  stripe_price_id: string | null;
  features: PlanFeature[];
}

const FAQ_ITEMS = [
  {
    q: "Posso testar antes de contratar?",
    a: "Sim, você pode começar gratuitamente no plano Starter para validar sua operação.",
  },
  {
    q: "Posso mudar de plano depois?",
    a: "Sim, você pode fazer upgrade ou downgrade a qualquer momento pelo painel de assinatura.",
  },
  {
    q: "Como funciona a cobrança?",
    a: "A cobrança é mensal e recorrente via cartão de crédito através do Stripe.",
  },
  {
    q: "O que acontece se eu atingir o limite do plano?",
    a: "O sistema notificará você e oferecerá a opção de upgrade para continuar escalando sem interrupções.",
  },
];

const Planos = () => {
  const { user, isEmpresa, subscription } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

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

  const handleCheckout = async (priceId: string) => {
    if (!user) {
      navigate("/cadastro-empresa");
      return;
    }
    if (!isEmpresa) {
      toast.error("Você precisa cadastrar uma empresa antes de assinar.");
      navigate("/cadastro-empresa");
      return;
    }
    setCheckoutLoading(priceId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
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

  const renderFeatureList = (plan: Plan) => {
    const limits = plan.features.reduce((acc: any, f) => {
      acc[f.feature_key] = f.limit_value;
      return acc;
    }, {});

    const items = [];
    
    // Core limits
    const jobs = limits.max_jobs;
    items.push(jobs >= 9999 ? "Vagas ilimitadas" : `Até ${jobs} vagas ativas`);
    
    const users = limits.max_users;
    items.push(users >= 9999 ? "Usuários ilimitados" : `Até ${users} usuários`);
    
    const ai = limits.max_ai_analysis;
    items.push(ai >= 9999 ? "Análises IA ilimitadas" : `${ai} análises IA/mês`);

    // Boolean features
    if (limits.custom_pipeline === "true" || limits.custom_pipeline === true) items.push("Pipelines personalizados");
    if (limits.whatsapp_ats === "true" || limits.whatsapp_ats === true) items.push("WhatsApp ATS");
    if (limits.analytics_dashboard === "true" || limits.analytics_dashboard === true) items.push("Analytics avançado");
    if (limits.enterprise_ai === "true" || limits.enterprise_ai === true) items.push("IA Enterprise contextual");
    if (limits.public_api === "true" || limits.public_api === true) items.push("API Pública e Webhooks");

    return items.map((item, idx) => (
      <li key={idx} className="flex items-start gap-3 text-sm text-muted-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>{item}</span>
      </li>
    ));
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />

      {/* ─── HERO ─── */}
      <section className="relative overflow-hidden bg-slate-950 px-4 py-20 md:py-32">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute left-[10%] top-[20%] h-96 w-96 rounded-full bg-primary blur-[120px]" />
          <div className="absolute right-[10%] bottom-[20%] h-96 w-96 rounded-full bg-orange-500 blur-[120px]" />
        </div>

        <div className="container relative z-10 mx-auto max-w-4xl text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-orange-400" />
              SaaS Engine v2.0 • IA-First
            </div>

            <h1 className="font-heading text-4xl font-extrabold leading-[1.1] tracking-tight text-white md:text-6xl">
              Transforme seu RH em uma
              <br />
              <span className="bg-gradient-to-r from-primary to-orange-400 bg-clip-text text-transparent">
                máquina de talentos
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-400">
              Maturidade, automação e inteligência. Escolha o plano ideal para a escala da sua operação e contrate com precisão cirúrgica.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ─── PRICING CARDS ─── */}
      <section id="planos" className="relative -mt-16 pb-24 md:pb-32">
        <div className="container">
          <div className="grid gap-8 lg:grid-cols-3">
            {loadingPlans ? (
              <div className="col-span-full flex h-64 items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
              </div>
            ) : (
              plans.map((plan, i) => (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className={`relative flex flex-col rounded-3xl border bg-card p-8 shadow-xl transition-all hover:shadow-2xl ${
                    plan.slug === "growth" ? "scale-105 border-primary ring-4 ring-primary/10 z-10" : "border-border"
                  }`}
                >
                  {plan.slug === "growth" && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-xs font-bold text-primary-foreground shadow-lg uppercase tracking-wider">
                      Mais Popular
                    </div>
                  )}

                  <div className="mb-8">
                    <h3 className="font-heading text-xl font-bold text-foreground">{plan.name}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{plan.description}</p>
                    <div className="mt-6 flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold tracking-tight text-foreground">
                        {plan.price_monthly === 0 ? "Sob consulta" : `R$ ${plan.price_monthly}`}
                      </span>
                      {plan.price_monthly > 0 && (
                        <span className="text-sm font-medium text-muted-foreground">/mês</span>
                      )}
                    </div>
                  </div>

                  <ul className="mb-8 flex-1 space-y-4">
                    {renderFeatureList(plan)}
                  </ul>

                  <button
                    onClick={() => plan.slug === "enterprise" ? window.open("https://wa.me/5500000000000", "_blank") : handleCheckout(plan.stripe_price_id!)}
                    disabled={checkoutLoading === plan.stripe_price_id}
                    className={`flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all ${
                      plan.slug === "growth"
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"
                    }`}
                  >
                    {checkoutLoading === plan.stripe_price_id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : plan.slug === "enterprise" ? (
                      "Falar com especialista"
                    ) : (
                      "Começar agora"
                    )}
                  </button>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ─── ADDONS SECTION ─── */}
      <section className="bg-slate-50 py-20 dark:bg-slate-900/50">
        <div className="container">
          <div className="mb-12 text-center">
            <h2 className="font-heading text-3xl font-bold">Add-ons Premium</h2>
            <p className="mt-4 text-muted-foreground">Turbine sua plataforma com recursos sob demanda.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: MessageCircle, name: "WhatsApp ATS", desc: "Automação via WhatsApp" },
              { icon: ShieldCheck, name: "IA Enterprise", desc: "Análise contextual profunda" },
              { icon: TrendingUp, name: "Analytics Pro", desc: "BI e relatórios executivos" },
              { icon: Infinity, name: "Multi-unidades", desc: "Gestão multi-empresa" },
            ].map((addon, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:shadow-md">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <addon.icon className="h-5 w-5 text-primary" />
                </div>
                <h4 className="font-bold">{addon.name}</h4>
                <p className="mt-1 text-xs text-muted-foreground">{addon.desc}</p>
                <button className="mt-4 text-xs font-bold text-primary hover:underline">Saiba mais</button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="container py-20">
        <div className="mx-auto max-w-3xl">
          <h2 className="mb-10 text-center font-heading text-3xl font-bold">Dúvidas Frequentes</h2>
          <Accordion type="single" collapsible className="w-full">
            {FAQ_ITEMS.map((item, i) => (
              <AccordionItem key={i} value={`item-${i}`}>
                <AccordionTrigger className="text-left font-semibold">{item.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed">{item.a}</AccordionContent>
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
