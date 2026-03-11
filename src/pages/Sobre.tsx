import { motion } from "framer-motion";
import { Brain, Users, Target, Shield } from "lucide-react";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";

const features = [
  {
    icon: Brain,
    title: "IA de Triagem",
    description: "Nossa inteligência artificial analisa perfis e vagas para encontrar os melhores matches automaticamente.",
  },
  {
    icon: Target,
    title: "Pipeline Inteligente",
    description: "Acompanhe cada etapa do processo seletivo com nosso quadro Kanban visual e intuitivo.",
  },
  {
    icon: Users,
    title: "Gestão de Talentos",
    description: "Banco de talentos organizado, com tags, favoritos e ranking para nunca perder um bom candidato.",
  },
  {
    icon: Shield,
    title: "Segurança e Privacidade",
    description: "Dados criptografados e controle de acesso rigoroso para proteger informações sensíveis.",
  },
];

const Sobre = () => {
  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />

      <main>
        {/* Hero */}
        <section className="bg-primary px-4 py-20 text-center md:py-28">
          <div className="container max-w-3xl">
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="font-heading text-3xl font-extrabold text-primary-foreground md:text-5xl">
                Recrutamento inteligente para empresas que valorizam pessoas
              </h1>
              <p className="mx-auto mt-5 max-w-lg text-base text-primary-foreground/70">
                A Amplify Talentos é uma plataforma SaaS de recrutamento e seleção que usa IA para automatizar a triagem e conectar empresas aos melhores talentos.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section className="container py-16">
          <div className="mb-12 text-center">
            <h2 className="font-heading text-2xl font-bold text-foreground">Por que a Amplify Talentos?</h2>
            <p className="mt-2 text-sm text-muted-foreground">Tecnologia e humanização caminhando juntas</p>
          </div>

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="rounded-xl border border-border bg-card p-6 shadow-card text-center"
              >
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <f.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-heading text-base font-semibold text-foreground">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="bg-secondary py-16 text-center">
          <div className="container max-w-2xl">
            <h2 className="font-heading text-2xl font-bold text-foreground">Pronto para transformar seu recrutamento?</h2>
            <p className="mt-2 text-muted-foreground">Crie sua conta gratuitamente e comece a encontrar os melhores talentos.</p>
            <a
              href="/cadastro"
              className="mt-6 inline-flex h-11 items-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Comece Agora — É Grátis
            </a>
          </div>
        </section>
      </main>

      <PortalFooter />
    </div>
  );
};

export default Sobre;
