import { motion } from "framer-motion";
import { Search, ArrowRight, Sparkles, CheckCircle2, Users, Zap, BarChart3, Loader2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, STRIPE_PLANS } from "@/contexts/AuthContext";
import { toast } from "sonner";
import dashboardPreview from "@/assets/dashboard-preview.jpg";
import { DemoRequestDialog } from "@/components/DemoRequestDialog";

interface HeroSectionProps {
  onSearch: (query: string) => void;
  totalJobs: number;
  variant?: "candidate" | "company";
}

const HeroSection = ({ onSearch, totalJobs, variant = "candidate" }: HeroSectionProps) => {
  const [query, setQuery] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const { user, subscription, isEmpresa } = useAuth();

  const handleCheckout = async (priceId: string) => {
    if (!user) return;
    setCheckoutLoading(priceId);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { priceId },
      });
      if (error) throw error;
      if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (err: any) {
      toast.error("Erro ao iniciar checkout: " + (err.message || "Tente novamente"));
    } finally {
      setCheckoutLoading(null);
    }
  };

  const { data: stats } = useQuery({
    queryKey: ["public-platform-stats"],
    queryFn: async () => {
      const { data } = await supabase.rpc("get_public_platform_stats");
      const s = Array.isArray(data) ? data[0] : data;
      return {
        jobs: Number(s?.job_count ?? 0),
        candidates: Number(s?.candidate_count ?? 0),
        companies: Number(s?.company_count ?? 0),
      };
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query);
  };

  if (variant === "candidate") {
    return (
      <section className="relative overflow-hidden bg-primary px-4 py-20 md:py-28">
        <div className="absolute inset-0 opacity-[0.06]">
          <div className="absolute left-[10%] top-[20%] h-40 w-40 rounded-full border-2 border-primary-foreground" />
          <div className="absolute right-[15%] top-[30%] h-24 w-24 rounded-full border border-primary-foreground" />
          <div className="absolute bottom-[20%] left-[30%] h-32 w-32 border border-primary-foreground" />
        </div>

        <div className="container relative z-10 mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h1 className="font-heading text-3xl font-extrabold leading-tight tracking-tight text-primary-foreground md:text-5xl">
              Encontre a oportunidade
              <br />
              que{" "}
              <span className="relative">
                amplifica
                <svg className="absolute -bottom-1 left-0 w-full" viewBox="0 0 200 8" fill="none">
                  <path d="M2 6C40 2 160 2 198 6" stroke="hsl(var(--accent))" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>{" "}
              seu talento
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base text-primary-foreground/70">
              Sua próxima grande conquista profissional começa aqui.
            </p>
          </motion.div>

          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="mx-auto mt-8 flex max-w-xl items-center gap-2 rounded-xl bg-primary-foreground/10 p-1.5 backdrop-blur-sm"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-foreground/50" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  onSearch(e.target.value);
                }}
                placeholder="Buscar por cargo, habilidade ou empresa..."
                className="h-10 w-full rounded-lg bg-transparent pl-10 pr-4 text-sm text-primary-foreground placeholder:text-primary-foreground/40 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-10 shrink-0 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
            >
              Buscar
            </button>
          </motion.form>
        </div>
      </section>
    );
  }

  // variant === "company" — conversion-focused hero
  return (
    <>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-primary px-4 py-20 md:py-28 lg:py-32">
        <div className="absolute inset-0 opacity-[0.04]">
          <div className="absolute left-[5%] top-[10%] h-64 w-64 rounded-full border border-primary-foreground" />
          <div className="absolute right-[10%] bottom-[10%] h-48 w-48 rounded-full border border-primary-foreground" />
          <div className="absolute left-[40%] top-[60%] h-32 w-32 border border-primary-foreground rotate-45" />
        </div>

        <div className="container relative z-10">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1.5 text-xs font-medium text-primary-foreground/80">
                <Sparkles className="h-3.5 w-3.5" />
                Recrutamento potencializado por IA
              </div>

              <h1 className="font-heading text-3xl font-extrabold leading-[1.1] tracking-tight text-primary-foreground md:text-4xl lg:text-5xl">
                Contrate os melhores talentos em{" "}
                <span className="relative">
                  metade do tempo
                  <svg className="absolute -bottom-1 left-0 w-full" viewBox="0 0 280 8" fill="none">
                    <path d="M2 6C60 2 220 2 278 6" stroke="hsl(var(--accent))" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>

              <p className="mt-6 max-w-lg text-lg text-primary-foreground/70 leading-relaxed">
                Pipeline visual, análise de candidatos por IA e dashboard completo.
                Tudo o que seu RH precisa para recrutar melhor.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to={user ? "/dashboard" : "/cadastro-empresa"}
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-accent px-8 text-sm font-bold text-accent-foreground shadow-lg transition-all hover:bg-accent/90 hover:shadow-xl hover:-translate-y-0.5"
                >
                  Começar teste gratuito
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
                <Link
                  to="/sobre"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 px-8 text-sm font-semibold text-primary-foreground backdrop-blur-sm transition-all hover:bg-primary-foreground/20"
                >
                  Saiba mais
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-primary-foreground/60">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-primary-foreground/50" />
                  Sem cartão de crédito
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-primary-foreground/50" />
                  Configuração em 2 minutos
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-primary-foreground/50" />
                  3 vagas grátis
                </span>
              </div>
            </motion.div>

            {/* Dashboard Preview */}
            <motion.div
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className="hidden lg:block"
            >
              <div className="relative">
                <div className="absolute -inset-4 rounded-2xl bg-primary-foreground/5 blur-xl" />
                <img
                  src={dashboardPreview}
                  alt="Dashboard do Amplify Talentos mostrando pipeline de recrutamento e analytics"
                  className="relative rounded-xl border border-primary-foreground/10 shadow-2xl"
                  width={1024}
                  height={1024}
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Social Proof Stats */}
      <section className="border-b border-border bg-card py-8">
        <div className="container">
          <div className="grid grid-cols-3 gap-8 text-center">
            <motion.div initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
              <p className="font-heading text-2xl font-extrabold text-primary md:text-3xl">
                {stats?.companies ?? 0}+
              </p>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">Empresas usando</p>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }}>
              <p className="font-heading text-2xl font-extrabold text-primary md:text-3xl">
                {stats?.candidates ?? 0}+
              </p>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">Candidatos cadastrados</p>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 }}>
              <p className="font-heading text-2xl font-extrabold text-primary md:text-3xl">
                {stats?.jobs ?? 0}+
              </p>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">Vagas publicadas</p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="container py-16 md:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl">
              Por que empresas escolhem o Amplify?
            </h2>
            <p className="mt-3 text-muted-foreground">
              Tudo que você precisa para recrutar melhor, em um único lugar.
            </p>
          </motion.div>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "IA que ranqueia candidatos",
              description: "Análise automática de perfis com score de compatibilidade. Foque nos melhores candidatos sem perder tempo.",
            },
            {
              icon: BarChart3,
              title: "Pipeline visual completo",
              description: "Kanban drag-and-drop com todas as etapas do processo seletivo. Acompanhe cada candidato em tempo real.",
            },
            {
              icon: Users,
              title: "Equipe colaborativa",
              description: "Convide RH, gestores e diretores. Cada um com seu nível de acesso e permissões definidas.",
            },
            {
              icon: Sparkles,
              title: "Avaliação inteligente",
              description: "Questionários automáticos que avaliam habilidades técnicas e comportamentais antes da entrevista.",
            },
            {
              icon: CheckCircle2,
              title: "Multi-empresa (SaaS)",
              description: "Dados 100% isolados entre empresas. Cada organização com seu painel, vagas e candidatos.",
            },
            {
              icon: BarChart3,
              title: "Dashboard com métricas",
              description: "Visualize candidatos por vaga, funil de conversão e ranking de talentos em um painel gerencial.",
            },
          ].map((benefit, i) => (
            <motion.div
              key={benefit.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)] transition-all hover:shadow-[var(--shadow-elevated)] hover:-translate-y-0.5"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10">
                <benefit.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-heading text-base font-semibold text-foreground">{benefit.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{benefit.description}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="border-y border-border bg-secondary/50 py-16 md:py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
              <h2 className="font-heading text-2xl font-bold text-foreground md:text-3xl">
                Planos simples, sem surpresas
              </h2>
              <p className="mt-3 text-muted-foreground">
                Comece grátis e escale conforme sua empresa cresce.
              </p>
            </motion.div>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-3 max-w-4xl mx-auto">
            {[
              {
                name: "Starter",
                price: "R$ 147",
                desc: "Para empresas começando",
                features: ["Até 3 vagas ativas", "Até 2 usuários", "Score simples de candidatos", "50 análises IA/mês", "Dashboard básico"],
                highlighted: false,
                priceId: "price_1THGSRCXR5sNBWQDgEZLjwSw",
                isCurrent: isEmpresa && subscription.plan === 'starter',
              },
              {
                name: "Growth",
                price: "R$ 497",
                desc: "Mais escolhido pelas empresas",
                features: ["Até 10 vagas ativas", "Até 5 usuários", "Pipeline ATS completo", "500 análises IA/mês", "Automação completa", "Suporte prioritário"],
                highlighted: true,
                priceId: "price_1THGSnCXR5sNBWQDczSp2EWJ",
                isCurrent: subscription.plan === 'growth',
              },
              {
                name: "Enterprise",
                price: "R$ 1.497",
                desc: "Para operações robustas",
                features: ["Vagas e usuários ilimitados", "IA Enterprise avançada", "Analytics executivo", "Webhooks e API Pública", "SLA Premium"],
                highlighted: false,
                priceId: "price_EnterpriseID",
                isCurrent: subscription.plan === 'enterprise',
              },
            ].map((plan, i) => (


              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className={`relative rounded-xl border p-6 ${
                  plan.isCurrent
                    ? "border-primary bg-card shadow-lg ring-2 ring-primary/30"
                    : plan.highlighted
                      ? "border-primary bg-card shadow-lg ring-2 ring-primary/20"
                      : "border-border bg-card"
                }`}
              >
                {plan.isCurrent && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">
                    Seu plano
                  </span>
                )}
                {plan.highlighted && !plan.isCurrent && (
                  <span className="mb-4 inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    Mais popular
                  </span>
                )}
                <h3 className="font-heading text-lg font-bold text-foreground">{plan.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{plan.desc}</p>
                <p className="mt-4 font-heading text-3xl font-extrabold text-foreground">
                  {plan.price}
                  <span className="text-sm font-normal text-muted-foreground">/mês</span>
                </p>
                <ul className="mt-6 space-y-2.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                {plan.isCurrent ? (
                  <div className="mt-6 flex h-10 w-full items-center justify-center rounded-lg border border-primary/30 bg-primary/5 text-sm font-semibold text-primary">
                    Plano atual
                  </div>
                ) : plan.priceId && user && isEmpresa ? (
                  plan.name === 'Enterprise' ? (
                    <DemoRequestDialog
                      source="hero_enterprise_plan"
                      defaultMessage="Tenho interesse no plano Enterprise/Personalizado do Amplify Talentos."
                      trigger={
                        <button
                          className={`mt-6 flex h-10 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                            plan.highlighted
                              ? "bg-primary text-primary-foreground hover:bg-primary/90"
                              : "border border-border bg-background text-foreground hover:bg-secondary"
                          }`}
                        >
                          Agendar demonstração
                        </button>
                      }
                    />
                  ) : (
                    <button
                      onClick={() => handleCheckout(plan.priceId!)}
                      disabled={checkoutLoading === plan.priceId}
                      className={`mt-6 flex h-10 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
                        plan.highlighted
                          ? "bg-primary text-primary-foreground hover:bg-primary/90"
                          : "border border-border bg-background text-foreground hover:bg-secondary"
                      }`}
                    >
                      {checkoutLoading === plan.priceId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Assinar agora"
                      )}
                    </button>
                  )
                ) : (
                  <Link
                    to={user ? "/dashboard" : "/cadastro-empresa"}
                    className={`mt-6 flex h-10 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                      plan.highlighted
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border border-border bg-background text-foreground hover:bg-secondary"
                    }`}
                  >
                    {!user ? "Começar agora" : "Ir ao dashboard"}
                  </Link>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-primary py-16 md:py-20">
        <div className="container mx-auto max-w-2xl text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <h2 className="font-heading text-2xl font-bold text-primary-foreground md:text-3xl">
              Pronto para recrutar melhor?
            </h2>
            <p className="mt-3 text-primary-foreground/70">
              Crie sua conta em menos de 2 minutos e publique sua primeira vaga hoje.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link
                to={user ? "/dashboard" : "/cadastro-empresa"}
                className="inline-flex h-12 items-center rounded-xl bg-accent px-8 text-sm font-bold text-accent-foreground shadow-lg transition-all hover:bg-accent/90 hover:shadow-xl"
              >
                Criar conta gratuita
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
};

export default HeroSection;
