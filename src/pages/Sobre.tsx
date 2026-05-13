import { motion } from "framer-motion";
import { Users, Target, Shield, Heart, Building2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import SEO from "@/components/SEO";


const values = [
  {
    icon: Heart,
    title: "Pessoas em Primeiro Lugar",
    description: "Acreditamos que por trás de cada currículo existe uma história. Nosso processo valoriza o ser humano, não apenas palavras-chave.",
  },
  {
    icon: Target,
    title: "Processos Transparentes",
    description: "Candidatos acompanham cada etapa em tempo real. Empresas mantêm tudo organizado com nosso pipeline visual.",
  },
  {
    icon: Users,
    title: "Conexões que Importam",
    description: "Facilitamos o encontro entre profissionais talentosos e empresas que valorizam seu potencial.",
  },
  {
    icon: Shield,
    title: "Privacidade e Confiança",
    description: "Dados protegidos com criptografia e controle de acesso rigoroso. Sua informação está segura conosco.",
  },
];


const Sobre = () => {
  const { data: statsData } = useQuery({
    queryKey: ["public-platform-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_public_platform_stats");

      if (error) {
        throw error;
      }

      const stats = Array.isArray(data) ? data[0] : data;

      return {
        jobCount: Number(stats?.job_count ?? 0),
        candidateCount: Number(stats?.candidate_count ?? 0),
        companyCount: Number(stats?.company_count ?? 0),
      };
    },
  });

  const stats = [
    { value: String(statsData?.jobCount ?? 0), label: "Vagas publicadas" },
    { value: String(statsData?.candidateCount ?? 0), label: "Candidatos cadastrados" },
    { value: String(statsData?.companyCount ?? 0), label: "Empresas parceiras" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="Sobre Nós" 
        description="A Amplify Talentos conecta profissionais qualificados a empresas que valorizam o potencial humano. Conheça nossa missão, valores e o time por trás da plataforma de recrutamento com IA."
        canonical="https://amplifytalentos.com.br/sobre"
        schema={{
          "@context": "https://schema.org",
          "@type": "Organization",
          "name": "Amplify Talentos",
          "url": "https://amplifytalentos.com.br",
          "logo": "https://amplifytalentos.com.br/favicon-512.png?v=5",
          "sameAs": [
            "https://www.instagram.com/amplifycarreira",
            "https://www.instagram.com/somos.amplify"
          ],
          "description": "Plataforma de Recrutamento e Seleção com Inteligencia Artificial para empresas que buscam os melhores talentos.",
          "areaServed": "BR",
          "knowsAbout": ["Recrutamento e Selecao", "ATS", "Inteligencia Artificial", "RH Digital"]
        }}
      />
      <PortalHeader />


      <main>
        {/* Hero */}
        <section className="relative overflow-hidden bg-primary px-4 py-20 md:py-28">
          <div className="absolute inset-0 opacity-[0.05]">
            <div className="absolute left-[10%] top-[15%] h-48 w-48 rounded-full border border-primary-foreground" />
            <div className="absolute bottom-[20%] right-[10%] h-32 w-32 border border-primary-foreground" />
          </div>
          <div className="container relative z-10 max-w-3xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1.5 text-xs font-medium text-primary-foreground/80">
                <Sparkles className="h-3.5 w-3.5" />
                Sobre nós
              </p>
              <h1 className="font-heading text-3xl font-extrabold leading-tight text-primary-foreground md:text-5xl">
                Recrutamento humano para empresas que valorizam pessoas
              </h1>
              <p className="mx-auto mt-5 max-w-lg text-base text-primary-foreground/70">
                A Amplify Talentos conecta profissionais qualificados a empresas que entendem que o maior diferencial competitivo são as pessoas.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Mission */}
        <section className="container py-16">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
              <Building2 className="mx-auto mb-4 h-10 w-10 text-primary" />
              <h2 className="font-heading text-2xl font-bold text-foreground">Nossa Missão</h2>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                Tornar o processo de recrutamento mais eficiente, justo e humano. Queremos que cada candidato tenha visibilidade sobre sua jornada e que cada empresa encontre as pessoas certas para crescer junto.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Stats */}
        <section className="border-y border-border bg-secondary/50 py-12">
          <div className="container">
            <div className="grid grid-cols-3 gap-8 text-center">
              {stats.map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  <p className="font-heading text-3xl font-extrabold text-primary md:text-4xl">{s.value}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Values */}
        <section className="container py-16">
          <div className="mb-12 text-center">
            <h2 className="font-heading text-2xl font-bold text-foreground">Nossos Valores</h2>
            <p className="mt-2 text-sm text-muted-foreground">O que nos move todos os dias</p>
          </div>

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((v, i) => (
              <motion.div
                key={v.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="rounded-xl border border-border bg-card p-6 shadow-card text-center"
              >
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <v.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-heading text-base font-semibold text-foreground">{v.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{v.description}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="bg-secondary py-16 text-center">
          <div className="container max-w-2xl">
            <h2 className="font-heading text-2xl font-bold text-foreground">Faça parte da nossa comunidade</h2>
            <p className="mt-2 text-muted-foreground">Explore as vagas disponíveis ou crie sua conta para começar.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Explorar Vagas
              </Link>
              <Link
                to="/cadastro"
                className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                Criar Conta
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PortalFooter />
    </div>
  );
};

export default Sobre;
