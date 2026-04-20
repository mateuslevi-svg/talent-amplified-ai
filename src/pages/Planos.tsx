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
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth, STRIPE_PLANS } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";



/* ─── Plan Data ─── */
const PLANS = [
  {
    key: "starter" as const,
    name: "Starter",
    tagline: "Para empresas começando a organizar recrutamento",
    price: 197,
    priceLabel: "R$ 197",
    period: "/mês",
    priceId: STRIPE_PLANS.starter.price_id,
    highlighted: false,
    badge: null as string | null,
    cta: "Assinar plano",
    features: [
      "Até 3 vagas ativas",
      "Até 2 usuários",
      "Cadastro de candidatos",
      "Perfil completo obrigatório",
      "Avaliação rápida por vaga",
      "Pipeline básico",
    ],
  },
  {
    key: "growth" as const,
    name: "Growth",
    tagline: "Mais escolhido pelas empresas",
    price: 297,
    priceLabel: "R$ 297",
    period: "/mês",
    priceId: STRIPE_PLANS.growth.price_id,
    highlighted: true,
    badge: "🔥 Mais escolhido",
    cta: "Assinar plano",
    features: [
      "Até 10 vagas ativas",
      "Até 5 usuários",
      "Pipeline completo",
      "Score de candidatos",
      "Análise inteligente",
      "Relatórios básicos",
      "Suporte prioritário",
    ],
  },
  {
    key: "enterprise" as const,
    name: "Enterprise",
    tagline: "Para operações mais robustas e escaláveis",
    price: 0,
    priceLabel: "Sob consulta",
    period: "",
    priceId: null as string | null,
    highlighted: false,
    badge: null,
    cta: "Falar com especialista",
    features: [
      "Vagas ampliadas ou ilimitadas",
      "Usuários ampliados",
      "IA avançada",
      "Dashboard executivo",
      "Fluxos personalizados",
      "Onboarding assistido",
      "Suporte dedicado",
    ],
  },
];

const BENEFITS = [
  {
    icon: BarChart3,
    title: "Centralização total",
    desc: "Gerencie vagas, candidatos e etapas em um único ambiente.",
  },
  {
    icon: Zap,
    title: "Mais velocidade na triagem",
    desc: "Veja rapidamente quem realmente faz sentido para a vaga.",
  },
  {
    icon: Brain,
    title: "Avaliação estruturada",
    desc: "Aplique critérios consistentes para todos os candidatos.",
  },
  {
    icon: Target,
    title: "Melhor tomada de decisão",
    desc: "Tenha mais segurança para escolher quem avançar no processo.",
  },
];

const AI_POINTS = [
  "Score automático de compatibilidade",
  "Avaliação rápida e padronizada",
  "Análise de respostas dos candidatos",
  "Mais clareza na triagem inicial",
  "Apoio na priorização de perfis",
];

const COMPARISON = [
  { without: "Currículos desorganizados", with: "Pipeline estruturado" },
  { without: "Avaliação subjetiva", with: "Critérios padronizados" },
  { without: "Demora na triagem", with: "Decisão mais rápida" },
  { without: "Dificuldade de priorização", with: "Score e análise clara" },
];

const FAQ_ITEMS = [
  {
    q: "Posso testar antes de contratar?",
    a: "Sim, você pode começar e validar na prática como funciona dentro da sua operação.",
  },
  {
    q: "Posso mudar de plano depois?",
    a: "Sim, você pode fazer upgrade ou downgrade conforme sua necessidade.",
  },
  {
    q: "Como funciona a cobrança?",
    a: "A cobrança é mensal e recorrente. Você pode cancelar quando quiser.",
  },
  {
    q: "O que acontece se eu atingir o limite do plano?",
    a: "Você pode fazer upgrade para continuar utilizando sem restrições.",
  },
  {
    q: "Posso cadastrar minha equipe?",
    a: "Sim, você pode adicionar usuários conforme o limite do plano.",
  },
  {
    q: "A plataforma funciona para qualquer empresa?",
    a: "Sim, o sistema pode ser usado por empresas de diferentes segmentos.",
  },
  {
    q: "O que acontece se meu pagamento falhar?",
    a: "Você será notificado e poderá regularizar para continuar utilizando a plataforma.",
  },
];

const Planos = () => {
  const { user, isEmpresa, subscription } = useAuth();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponValid, setCouponValid] = useState<null | boolean>(null);
  const [couponInfo, setCouponInfo] = useState<{ description?: string; duration_label?: string } | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [appliedCouponCode, setAppliedCouponCode] = useState("");

  const validateCoupon = async (plan: string) => {
    if (!couponCode.trim()) return;
    setCouponValidating(true);
    try {
      const { data, error } = await supabase.functions.invoke("validate-coupon", {
        body: { code: couponCode, plan },
      });
      if (error) throw error;
      if (data?.valid) {
        setCouponValid(true);
        setCouponInfo({ description: data.description, duration_label: data.duration_label });
        setAppliedCouponCode(couponCode.toUpperCase().trim());
        toast.success(`Cupom aplicado: ${data.description} ${data.duration_label}`);
      } else {
        setCouponValid(false);
        setCouponInfo(null);
        setAppliedCouponCode("");
        toast.error(data?.reason || "Cupom inválido");
      }
    } catch {
      setCouponValid(false);
      setCouponInfo(null);
      toast.error("Erro ao validar cupom");
    } finally {
      setCouponValidating(false);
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
      const body: Record<string, string> = { priceId };
      if (appliedCouponCode) body.couponCode = appliedCouponCode;

      const { data, error } = await supabase.functions.invoke("create-checkout", { body });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) window.open(data.url, "_blank");
    } catch (err: any) {
      toast.error("Erro ao iniciar checkout: " + (err.message || "Tente novamente"));
    } finally {
      setCheckoutLoading(null);
    }
  };

  const getPlanCta = (plan: (typeof PLANS)[number]) => {
    const isCurrent = isEmpresa && subscription.plan === plan.key;

    if (isCurrent) {
      return (
        <div className="mt-8 flex h-12 w-full items-center justify-center rounded-xl border-2 border-primary/30 bg-primary/5 text-sm font-bold text-primary">
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Seu plano atual
        </div>
      );
    }

    // Enterprise → WhatsApp
    if (!plan.priceId) {
      return (
        <a
          href="https://wa.me/5500000000000?text=Olá! Quero saber mais sobre o plano Enterprise do Amplify Talentos"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 flex h-12 w-full items-center justify-center rounded-xl border-2 border-primary text-sm font-bold text-primary transition-all hover:bg-primary hover:text-primary-foreground"
        >
          <MessageCircle className="mr-2 h-4 w-4" />
          {plan.cta}
        </a>
      );
    }

    if (user && isEmpresa) {
      return (
        <button
          onClick={() => handleCheckout(plan.priceId!)}
          disabled={checkoutLoading === plan.priceId}
          className={`mt-8 flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all disabled:opacity-50 ${
            plan.highlighted
              ? "bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 hover:shadow-xl hover:-translate-y-0.5"
              : "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"
          }`}
        >
          {checkoutLoading === plan.priceId ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              {plan.cta}
              <ArrowRight className="ml-2 h-4 w-4" />
            </>
          )}
        </button>
      );
    }

    return (
      <Link
        to="/cadastro-empresa"
        className={`mt-8 flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all ${
          plan.highlighted
            ? "bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 hover:shadow-xl hover:-translate-y-0.5"
            : "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"
        }`}
      >
        Começar agora
        <ArrowRight className="ml-2 h-4 w-4" />
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />

      {/* ─── HERO ─── */}
      <section className="relative overflow-hidden bg-primary px-4 py-20 md:py-28 lg:py-32">
        <div className="absolute inset-0 opacity-[0.04]">
          <div className="absolute left-[5%] top-[10%] h-64 w-64 rounded-full border border-primary-foreground" />
          <div className="absolute right-[10%] bottom-[15%] h-48 w-48 rounded-full border border-primary-foreground" />
          <div className="absolute left-[45%] top-[55%] h-32 w-32 border border-primary-foreground rotate-45" />
        </div>

        <div className="container relative z-10 mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1.5 text-xs font-medium text-primary-foreground/80">
              <Sparkles className="h-3.5 w-3.5" />
              Recrutamento inteligente para sua empresa
            </div>

            <h1 className="font-heading text-3xl font-extrabold leading-[1.1] tracking-tight text-primary-foreground md:text-5xl lg:text-6xl">
              Contrate melhor, mais rápido
              <br />
              e com mais{" "}
              <span className="relative">
                precisão
                <svg className="absolute -bottom-1 left-0 w-full" viewBox="0 0 250 8" fill="none">
                  <path d="M2 6C50 2 200 2 248 6" stroke="hsl(var(--accent))" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-primary-foreground/70">
              Centralize vagas, candidatos e avaliações em um só lugar e use inteligência para
              identificar os perfis mais aderentes antes mesmo da entrevista.
            </p>

            {/* Quick bullets */}
            <div className="mx-auto mt-8 flex max-w-lg flex-col items-start gap-2 text-left sm:items-center sm:text-center">
              {[
                "Organize todo seu recrutamento em uma única plataforma",
                "Avalie candidatos com critérios padronizados",
                "Priorize os melhores perfis com score inteligente",
                "Reduza tempo e erro nas contratações",
              ].map((b) => (
                <span key={b} className="flex items-center gap-2 text-sm text-primary-foreground/70">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary-foreground/50" />
                  {b}
                </span>
              ))}
            </div>

            <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <a
                href="#planos"
                className="inline-flex h-12 items-center justify-center rounded-xl bg-accent px-8 text-sm font-bold text-accent-foreground shadow-lg transition-all hover:bg-accent/90 hover:shadow-xl hover:-translate-y-0.5"
              >
                Começar agora
                <ArrowRight className="ml-2 h-4 w-4" />
              </a>
              <a
                href="https://wa.me/5500000000000?text=Olá! Quero saber mais sobre o Amplify Talentos"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 px-8 text-sm font-semibold text-primary-foreground backdrop-blur-sm transition-all hover:bg-primary-foreground/20"
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Falar com especialista
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── VALUE BLOCK ─── */}
      <section className="container py-16 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
              Seu processo de recrutamento, finalmente organizado
            </h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              Pare de perder tempo analisando currículos de forma manual e subjetiva.
              Com o Amplify Talentos, você estrutura seu processo, padroniza avaliações e toma decisões com mais clareza.
            </p>
          </motion.div>
        </div>

        <div className="mx-auto mt-14 grid max-w-4xl gap-6 sm:grid-cols-2">
          {BENEFITS.map((b, i) => (
            <motion.div
              key={b.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.07 }}
              className="group rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)] transition-all hover:shadow-[var(--shadow-elevated)] hover:-translate-y-1"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 transition-colors group-hover:bg-primary/20">
                <b.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-heading text-base font-semibold text-foreground">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{b.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ─── PRICING CARDS ─── */}
      <section id="planos" className="scroll-mt-20 border-y border-border bg-secondary/40 py-16 md:py-24">
        <div className="container">
          {isEmpresa && subscription.plan === "enterprise" && subscription.subscription_active ? (
            <div className="mx-auto max-w-2xl text-center">
              <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
                <div className="mx-auto mb-6 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                  <CheckCircle2 className="h-7 w-7 text-primary" />
                </div>
                <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
                  Você já está no plano Enterprise
                </h2>
                <p className="mt-4 text-muted-foreground">
                  Sua empresa possui o plano mais completo do Amplify Talentos com todos os recursos liberados.
                  Para ajustes ou expansões, fale com seu especialista dedicado.
                </p>
                <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                  <Link
                    to="/minha-assinatura"
                    className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-8 text-sm font-bold text-primary-foreground shadow-lg transition-all hover:bg-primary/90 hover:shadow-xl hover:-translate-y-0.5"
                  >
                    Gerenciar assinatura
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                  <a
                    href="https://wa.me/5500000000000?text=Olá! Sou cliente Enterprise do Amplify Talentos e preciso de suporte"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-12 items-center justify-center rounded-xl border-2 border-primary px-8 text-sm font-bold text-primary transition-all hover:bg-primary hover:text-primary-foreground"
                  >
                    <MessageCircle className="mr-2 h-4 w-4" />
                    Falar com especialista
                  </a>
                </div>
              </motion.div>
            </div>
          ) : (
            <>
          {(() => {
            const planOrder = { starter: 0, growth: 1, enterprise: 2 } as const;
            const isUpgradeMode = isEmpresa && (subscription.plan === "starter" || subscription.plan === "growth") && subscription.subscription_active;
            const currentRank = isUpgradeMode ? planOrder[subscription.plan as "starter" | "growth"] : -1;
            const visiblePlans = isUpgradeMode
              ? PLANS.filter((p) => planOrder[p.key] > currentRank)
              : PLANS;
            const gridCols = visiblePlans.length === 1 ? "lg:grid-cols-1 max-w-md" : visiblePlans.length === 2 ? "lg:grid-cols-2 max-w-3xl" : "lg:grid-cols-3 max-w-5xl";
            return (
              <>
          <div className="mx-auto max-w-2xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
              <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
                {isUpgradeMode ? "Faça upgrade do seu plano" : "Escolha o plano ideal para sua empresa"}
              </h2>
              <p className="mt-4 text-muted-foreground">
                {isUpgradeMode
                  ? `Você está no plano ${subscription.plan === "starter" ? "Starter" : "Growth"}. Veja as opções disponíveis para evoluir sua operação.`
                  : "Comece simples e evolua conforme sua operação cresce."}
              </p>
            </motion.div>
          </div>

          <div className={`mx-auto mt-14 grid gap-6 ${gridCols}`}>
            {visiblePlans.map((plan, i) => {
              const isCurrent = isEmpresa && subscription.plan === plan.key;
              return (
                <motion.div
                  key={plan.key}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className={`relative flex flex-col rounded-2xl border-2 p-8 transition-all ${
                    isCurrent
                      ? "border-primary bg-card shadow-xl ring-2 ring-primary/20"
                      : plan.highlighted
                        ? "border-primary bg-card shadow-xl ring-2 ring-primary/20 scale-[1.02] lg:scale-105"
                        : "border-border bg-card hover:border-primary/40 hover:shadow-lg"
                  }`}
                >
                  {isCurrent && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-xs font-bold text-primary-foreground shadow-md">
                      Seu plano
                    </span>
                  )}
                  {plan.badge && !isCurrent && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1 text-xs font-bold text-primary-foreground shadow-md">
                      <Star className="h-3 w-3" />
                      {plan.badge}
                    </span>
                  )}

                  <div className="flex-1">
                    <h3 className="font-heading text-xl font-bold text-foreground">{plan.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>

                    <div className="mt-6">
                      <span className="font-heading text-4xl font-extrabold text-foreground">
                        {plan.priceLabel}
                      </span>
                      {plan.period && (
                        <span className="text-base font-normal text-muted-foreground">{plan.period}</span>
                      )}
                    </div>

                    <ul className="mt-8 space-y-3">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/80">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {getPlanCta(plan)}
                </motion.div>
              );
            })}
          </div>

          {/* Coupon Input */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto mt-10 max-w-md"
          >
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <Tag className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Código promocional</span>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Ex: AMPLIFY50"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    if (couponValid !== null) {
                      setCouponValid(null);
                      setCouponInfo(null);
                      setAppliedCouponCode("");
                    }
                  }}
                  maxLength={30}
                  className={`font-mono text-sm ${
                    couponValid === true
                      ? "border-green-500 focus-visible:ring-green-500"
                      : couponValid === false
                        ? "border-destructive focus-visible:ring-destructive"
                        : ""
                  }`}
                />
                <button
                  onClick={() => validateCoupon("growth")}
                  disabled={couponValidating || !couponCode.trim()}
                  className="shrink-0 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
                >
                  {couponValidating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Aplicar"
                  )}
                </button>
              </div>
              {couponValid === true && couponInfo && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-950/30 px-3 py-2 text-sm text-green-700 dark:text-green-400">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{couponInfo.description} {couponInfo.duration_label}</span>
                </div>
              )}
              {couponValid === false && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  <X className="h-4 w-4 shrink-0" />
                  <span>Cupom inválido ou expirado</span>
                </div>
              )}
            </div>
          </motion.div>

          <p className="mx-auto mt-8 max-w-lg text-center text-xs text-muted-foreground">
            Todos os planos incluem segurança com dados isolados por empresa, SSL e backups automáticos.
            Preços em Reais (BRL). Cobrança mensal recorrente.
          </p>
              </>
            );
          })()}
          </>
          )}
        </div>
      </section>

      {/* ─── UPGRADE COMPARISON ─── */}
      {isEmpresa && subscription.subscription_active && (subscription.plan === "starter" || subscription.plan === "growth") && (() => {
        const PLAN_LIMITS: Record<"starter" | "growth" | "enterprise", { name: string; vagas: string; usuarios: string; ai: string; extras: string[] }> = {
          starter: { name: "Starter", vagas: "3 vagas ativas", usuarios: "2 usuários", ai: "10 análises IA/mês", extras: ["Pipeline básico", "Cadastro de candidatos"] },
          growth: { name: "Growth", vagas: "10 vagas ativas", usuarios: "5 usuários", ai: "100 análises IA/mês", extras: ["Pipeline completo", "Score inteligente de candidatos", "Análise IA avançada", "Suporte prioritário"] },
          enterprise: { name: "Enterprise", vagas: "Vagas ilimitadas", usuarios: "Usuários ampliados", ai: "IA avançada sem limite", extras: ["Dashboard executivo", "Fluxos personalizados", "Onboarding assistido", "Suporte dedicado"] },
        };
        const currentKey = subscription.plan as "starter" | "growth";
        const targetKey = currentKey === "starter" ? "growth" : "enterprise";
        const current = PLAN_LIMITS[currentKey];
        const target = PLAN_LIMITS[targetKey];
        const rows = [
          { label: "Vagas ativas", from: current.vagas, to: target.vagas },
          { label: "Usuários", from: current.usuarios, to: target.usuarios },
          { label: "Análises de IA", from: current.ai, to: target.ai },
        ];
        return (
          <section className="container py-16 md:py-24">
            <div className="mx-auto max-w-3xl text-center">
              <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
                <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  Veja o que você ganha no upgrade
                </div>
                <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
                  De {current.name} para {target.name}
                </h2>
                <p className="mt-4 text-muted-foreground">
                  Compare lado a lado e descubra exatamente os benefícios extras incluídos no novo plano.
                </p>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
            >
              <div className="grid grid-cols-3 border-b border-border bg-secondary/40">
                <div className="p-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recurso</div>
                <div className="border-l border-border p-4 text-center">
                  <p className="text-xs font-medium text-muted-foreground">Seu plano atual</p>
                  <p className="mt-0.5 font-heading text-base font-bold text-foreground">{current.name}</p>
                </div>
                <div className="border-l border-border bg-primary/5 p-4 text-center">
                  <p className="text-xs font-medium text-primary">Upgrade recomendado</p>
                  <p className="mt-0.5 font-heading text-base font-bold text-primary">{target.name}</p>
                </div>
              </div>

              {rows.map((r) => (
                <div key={r.label} className="grid grid-cols-3 border-b border-border">
                  <div className="flex items-center p-4 text-sm font-medium text-foreground">{r.label}</div>
                  <div className="flex items-center justify-center border-l border-border p-4 text-center text-sm text-muted-foreground">{r.from}</div>
                  <div className="flex items-center justify-center gap-2 border-l border-border bg-primary/5 p-4 text-center text-sm font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    {r.to}
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-3">
                <div className="p-4 text-sm font-medium text-foreground">Recursos extras inclusos</div>
                <div className="border-l border-border p-4">
                  <ul className="space-y-2">
                    {current.extras.map((e) => (
                      <li key={e} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/50" />
                        {e}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="border-l border-border bg-primary/5 p-4">
                  <ul className="space-y-2">
                    {current.extras.map((e) => (
                      <li key={`inh-${e}`} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-primary/60" />
                        {e}
                      </li>
                    ))}
                    {target.extras.map((e) => (
                      <li key={`new-${e}`} className="flex items-start gap-1.5 text-xs font-semibold text-foreground">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                        <span className="flex-1">{e}</span>
                        <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                          Novo
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="border-t border-border bg-secondary/30 p-5 text-center">
                <a
                  href="#planos"
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-md transition-all hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5"
                >
                  Ver opções de upgrade
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </motion.div>
          </section>
        );
      })()}

      {/* ─── AI DIFFERENTIALS ─── */}
      <section className="container py-16 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Brain className="h-3.5 w-3.5" />
              Inteligência artificial
            </div>
            <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
              Mais inteligência na sua decisão de contratação
            </h2>
            <p className="mt-4 max-w-lg text-muted-foreground leading-relaxed">
              Utilize dados e estrutura para reduzir subjetividade e priorizar candidatos
              com maior aderência à vaga.
            </p>

            <ul className="mt-8 space-y-3">
              {AI_POINTS.map((p) => (
                <li key={p} className="flex items-center gap-2.5 text-sm text-foreground/80">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                  {p}
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Comparison Table */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <div className="rounded-xl border border-border bg-card overflow-hidden shadow-[var(--shadow-card)]">
              <div className="grid grid-cols-2">
                <div className="border-b border-r border-border bg-destructive/5 px-5 py-3">
                  <p className="text-xs font-bold text-destructive uppercase tracking-wide">Sem Amplify</p>
                </div>
                <div className="border-b border-border bg-primary/5 px-5 py-3">
                  <p className="text-xs font-bold text-primary uppercase tracking-wide">Com Amplify</p>
                </div>
              </div>
              {COMPARISON.map((row, i) => (
                <div key={i} className="grid grid-cols-2 border-b border-border last:border-b-0">
                  <div className="flex items-center gap-2 border-r border-border px-5 py-3.5">
                    <X className="h-3.5 w-3.5 shrink-0 text-destructive/60" />
                    <span className="text-sm text-muted-foreground">{row.without}</span>
                  </div>
                  <div className="flex items-center gap-2 px-5 py-3.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="text-sm font-medium text-foreground">{row.with}</span>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Do recrutamento manual para um processo estruturado
            </p>
          </motion.div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="border-t border-border bg-secondary/30 py-16 md:py-24">
        <div className="container">
          <div className="mx-auto max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-center"
            >
              <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl">
                Perguntas frequentes
              </h2>
              <p className="mt-3 text-muted-foreground">
                Tudo que você precisa saber antes de começar.
              </p>
            </motion.div>

            <Accordion type="single" collapsible className="mt-10">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={`faq-${i}`} className="border-border">
                  <AccordionTrigger className="text-left text-sm font-semibold text-foreground hover:text-primary hover:no-underline">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </section>

      {/* ─── FINAL CTA ─── */}
      <section className="bg-primary py-16 md:py-24">
        <div className="container mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-primary-foreground md:text-3xl lg:text-4xl">
              Estruture seu recrutamento com mais
              <br className="hidden sm:block" />
              clareza, velocidade e organização
            </h2>
            <p className="mt-4 text-primary-foreground/70 leading-relaxed">
              Escolha um plano e comece a usar o Amplify Talentos na sua empresa hoje.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <a
                href="#planos"
                className="inline-flex h-12 items-center rounded-xl bg-accent px-8 text-sm font-bold text-accent-foreground shadow-lg transition-all hover:bg-accent/90 hover:shadow-xl hover:-translate-y-0.5"
              >
                Assinar agora
                <ArrowRight className="ml-2 h-4 w-4" />
              </a>
              <a
                href="https://wa.me/5500000000000?text=Olá! Quero saber mais sobre o Amplify Talentos"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 px-8 text-sm font-semibold text-primary-foreground backdrop-blur-sm transition-all hover:bg-primary-foreground/20"
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Falar com especialista
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <PortalFooter />
    </div>
  );
};

export default Planos;
