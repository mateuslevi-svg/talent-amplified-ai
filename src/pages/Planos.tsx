import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Zap,
  BarChart3,
  Users,
  Shield,
  Brain,
  Target,
  Clock,
  ChevronDown,
  Loader2,
  Star,
  MessageCircle,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth, STRIPE_PLANS } from "@/contexts/AuthContext";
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

/* ─── Plan Data (single source of truth) ─── */
const PLANS = [
  {
    key: "starter" as const,
    name: "Starter",
    tagline: "Para empresas começando a organizar o recrutamento",
    price: 0,
    priceLabel: "Grátis",
    period: "",
    priceId: null as string | null,
    highlighted: false,
    badge: null as string | null,
    features: [
      "Até 3 vagas ativas",
      "Até 2 usuários da empresa",
      "50 candidatos por vaga",
      "Pipeline básico (Kanban)",
      "Perfil completo do candidato",
      "Avaliação rápida padronizada",
      "10 análises IA por mês",
      "Suporte por email",
    ],
    limits: { jobs: 3, users: 2, candidates: 50, ai: 10 },
  },
  {
    key: "growth" as const,
    name: "Growth",
    tagline: "Para empresas que contratam com frequência",
    price: 199,
    priceLabel: "R$ 199",
    period: "/mês",
    priceId: STRIPE_PLANS.growth.price_id,
    highlighted: true,
    badge: "Mais escolhido",
    features: [
      "Até 20 vagas ativas",
      "Até 5 usuários da empresa",
      "500 candidatos por vaga",
      "Pipeline completo com notas",
      "Score de compatibilidade IA",
      "100 análises IA por mês",
      "Relatórios de recrutamento",
      "Suporte prioritário",
    ],
    limits: { jobs: 20, users: 5, candidates: 500, ai: 100 },
  },
  {
    key: "enterprise" as const,
    name: "Enterprise",
    tagline: "Para operações maiores com necessidades avançadas",
    price: 499,
    priceLabel: "R$ 499",
    period: "/mês",
    priceId: STRIPE_PLANS.enterprise.price_id,
    highlighted: false,
    badge: null,
    features: [
      "Vagas ilimitadas",
      "Usuários ilimitados",
      "Candidatos ilimitados",
      "IA avançada ilimitada",
      "Dashboard executivo",
      "Fluxos personalizados",
      "Onboarding assistido",
      "SLA dedicado",
    ],
    limits: { jobs: 9999, users: 999, candidates: 9999, ai: 9999 },
  },
];

const BENEFITS = [
  {
    icon: Target,
    title: "Centralize vagas e candidatos",
    desc: "Publique vagas, receba candidaturas e organize tudo em um único painel. Chega de planilhas e emails perdidos.",
  },
  {
    icon: Brain,
    title: "Score de compatibilidade por IA",
    desc: "Cada candidato recebe um score automático baseado nas competências da vaga. Priorize quem realmente se encaixa.",
  },
  {
    icon: BarChart3,
    title: "Pipeline visual estilo Kanban",
    desc: "Acompanhe candidatos da candidatura até a contratação em um fluxo visual com drag-and-drop.",
  },
  {
    icon: Zap,
    title: "Avaliação padronizada",
    desc: "Aplique questionários automáticos que avaliam habilidades técnicas e comportamentais antes da entrevista.",
  },
  {
    icon: Users,
    title: "Equipe colaborativa",
    desc: "Convide RH, gestores e diretores com diferentes níveis de acesso e permissões definidas.",
  },
  {
    icon: Clock,
    title: "Reduza o tempo de contratação",
    desc: "Automação, IA e fluxos organizados significam decisões mais rápidas e menos retrabalho no processo seletivo.",
  },
];

const AI_DIFFERENTIALS = [
  {
    title: "Score automático de compatibilidade",
    desc: "O Amplify analisa o perfil do candidato e compara com os requisitos da vaga, gerando um score objetivo.",
  },
  {
    title: "Avaliação rápida por vaga",
    desc: "Questionários gerados por IA avaliam habilidades específicas antes mesmo de você analisar o currículo.",
  },
  {
    title: "Análise de respostas e aderência",
    desc: "Cada resposta do candidato é analisada para identificar pontos fortes e gaps em relação à vaga.",
  },
  {
    title: "Menos subjetividade, mais dados",
    desc: "Reduza viés na triagem inicial com dados estruturados e comparáveis entre candidatos.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Posso testar antes de assinar?",
    a: "Sim! O plano Starter é gratuito e não precisa de cartão de crédito. Você pode usar a plataforma com até 3 vagas ativas e experimentar os principais recursos.",
  },
  {
    q: "O que acontece quando meu plano atinge o limite?",
    a: "Você receberá um aviso e não poderá criar novos recursos acima do limite. Os dados existentes continuam acessíveis. Basta fazer upgrade para liberar mais capacidade.",
  },
  {
    q: "Posso mudar de plano depois?",
    a: "Sim. Você pode fazer upgrade ou downgrade a qualquer momento. Mudanças de plano são proporcionais ao período restante da sua assinatura.",
  },
  {
    q: "Como funciona a cobrança?",
    a: "A cobrança é mensal e recorrente via Stripe. Aceitamos cartão de crédito e débito. Você pode gerenciar pagamento e faturas a qualquer momento.",
  },
  {
    q: "Como funciona a IA da plataforma?",
    a: "Nossa IA analisa perfis de candidatos, gera scores de compatibilidade com cada vaga e avalia respostas de questionários. Tudo para priorizar os perfis mais aderentes sem viés.",
  },
  {
    q: "Posso cadastrar minha equipe?",
    a: "Sim! Cada plano tem um limite de usuários. Você pode convidar membros da equipe com diferentes papéis e permissões (RH, gestores, administradores).",
  },
  {
    q: "A plataforma serve para qualquer tipo de empresa?",
    a: "Sim. O Amplify Talentos funciona para empresas de qualquer porte e setor. Desde startups até grandes operações com dezenas de vagas simultâneas.",
  },
  {
    q: "O que acontece se meu pagamento falhar?",
    a: "Você será notificado e terá um período de tolerância para regularizar. Durante esse período, o acesso a novos recursos será limitado, mas seus dados permanecem seguros.",
  },
  {
    q: "Posso cancelar quando quiser?",
    a: "Sim. O cancelamento pode ser feito a qualquer momento pelo portal de assinatura. O acesso continua até o fim do período pago.",
  },
];

const Planos = () => {
  const { user, isEmpresa, subscription } = useAuth();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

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
      if (data?.url) {
        window.open(data.url, "_blank");
      }
    } catch (err: any) {
      toast.error("Erro ao iniciar checkout: " + (err.message || "Tente novamente"));
    } finally {
      setCheckoutLoading(null);
    }
  };

  const getPlanCta = (plan: typeof PLANS[number]) => {
    const isCurrent = isEmpresa && subscription.plan === plan.key;

    if (isCurrent) {
      return (
        <div className="mt-8 flex h-12 w-full items-center justify-center rounded-xl border-2 border-primary/30 bg-primary/5 text-sm font-bold text-primary">
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Seu plano atual
        </div>
      );
    }

    if (plan.priceId && user && isEmpresa) {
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
              Assinar {plan.name}
              <ArrowRight className="ml-2 h-4 w-4" />
            </>
          )}
        </button>
      );
    }

    // Not logged in or not empresa
    return (
      <Link
        to={user ? "/cadastro-empresa" : "/cadastro-empresa"}
        className={`mt-8 flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold transition-all ${
          plan.highlighted
            ? "bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 hover:shadow-xl hover:-translate-y-0.5"
            : plan.price === 0
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"
        }`}
      >
        {plan.price === 0 ? "Começar grátis" : "Começar agora"}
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
              Planos para empresas de todos os tamanhos
            </div>

            <h1 className="font-heading text-3xl font-extrabold leading-[1.1] tracking-tight text-primary-foreground md:text-5xl lg:text-6xl">
              Contrate melhor com
              <br />
              <span className="relative">
                menos esforço
                <svg className="absolute -bottom-1 left-0 w-full" viewBox="0 0 300 8" fill="none">
                  <path d="M2 6C60 2 240 2 298 6" stroke="hsl(var(--accent))" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-primary-foreground/70">
              Centralize vagas, candidatos, avaliações e pipeline em uma única plataforma.
              Use IA para priorizar os perfis mais aderentes e tome decisões mais rápidas.
            </p>

            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <a
                href="#planos"
                className="inline-flex h-12 items-center justify-center rounded-xl bg-accent px-8 text-sm font-bold text-accent-foreground shadow-lg transition-all hover:bg-accent/90 hover:shadow-xl hover:-translate-y-0.5"
              >
                Ver planos e preços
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

      {/* ─── BENEFITS ─── */}
      <section className="container py-16 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
              Organize seu recrutamento em um só lugar
            </h2>
            <p className="mt-4 text-muted-foreground">
              Pare de perder tempo com processos manuais. Avalie candidatos com mais precisão e contrate com mais velocidade.
            </p>
          </motion.div>
        </div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
          <div className="mx-auto max-w-2xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
              <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
                Planos simples, sem surpresas
              </h2>
              <p className="mt-4 text-muted-foreground">
                Comece grátis e escale conforme sua empresa cresce. Cancele quando quiser.
              </p>
            </motion.div>
          </div>

          <div className="mx-auto mt-14 grid max-w-5xl gap-6 lg:grid-cols-3">
            {PLANS.map((plan, i) => {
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
                  {/* Badges */}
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

          <p className="mx-auto mt-8 max-w-lg text-center text-xs text-muted-foreground">
            Todos os planos incluem segurança com dados isolados por empresa, SSL e backups automáticos.
            Preços em Reais (BRL). Cobrança recorrente via Stripe.
          </p>
        </div>
      </section>

      {/* ─── AI DIFFERENTIALS ─── */}
      <section className="container py-16 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Brain className="h-3.5 w-3.5" />
              Inteligência artificial
            </div>
            <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl lg:text-4xl">
              IA que trabalha pelo seu RH
            </h2>
            <p className="mt-4 max-w-lg text-muted-foreground leading-relaxed">
              Não prometemos mágica. Entregamos dados estruturados, scores objetivos
              e análises que economizam horas da sua equipe na triagem de candidatos.
            </p>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2">
            {AI_DIFFERENTIALS.map((d, i) => (
              <motion.div
                key={d.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]"
              >
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <h4 className="font-heading text-sm font-semibold text-foreground">{d.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{d.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SOCIAL PROOF (placeholder) ─── */}
      <section className="border-y border-border bg-secondary/30 py-12">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-medium text-muted-foreground">
              Empresas de diferentes setores já usam o Amplify Talentos para contratar melhor
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-8 opacity-30">
              {["Empresa A", "Empresa B", "Empresa C", "Empresa D", "Empresa E"].map((name) => (
                <div
                  key={name}
                  className="h-8 w-24 rounded bg-muted-foreground/20 flex items-center justify-center text-xs text-muted-foreground font-medium"
                >
                  {name}
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground/60 italic">
              Em breve: logos, depoimentos e estudos de caso de clientes.
            </p>
          </div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="container py-16 md:py-24">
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
      </section>

      {/* ─── FINAL CTA ─── */}
      <section className="bg-primary py-16 md:py-24">
        <div className="container mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-primary-foreground md:text-3xl lg:text-4xl">
              Estruture seu recrutamento com mais
              <br className="hidden sm:block" />
              velocidade, clareza e inteligência
            </h2>
            <p className="mt-4 text-primary-foreground/70 leading-relaxed">
              Escolha um plano e comece a usar o Amplify Talentos na sua empresa.
              Sem contrato mínimo, sem surpresas.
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
