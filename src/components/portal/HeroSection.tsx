import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { useState } from "react";

interface HeroSectionProps {
  onSearch: (query: string) => void;
  totalJobs: number;
}

const HeroSection = ({ onSearch, totalJobs }: HeroSectionProps) => {
  const [query, setQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query);
  };

  return (
    <section className="relative overflow-hidden bg-primary px-4 py-20 md:py-28">
      {/* Geometric pattern inspired by MASP */}
      <div className="absolute inset-0 opacity-[0.06]">
        <div className="absolute left-[10%] top-[20%] h-40 w-40 rounded-full border-2 border-primary-foreground" />
        <div className="absolute right-[15%] top-[30%] h-24 w-24 rounded-full border border-primary-foreground" />
        <div className="absolute bottom-[20%] left-[30%] h-32 w-32 border border-primary-foreground" />
        <div className="absolute bottom-[25%] right-[25%] h-20 w-px bg-primary-foreground" />
      </div>

      <div className="container relative z-10 mx-auto max-w-3xl text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1.5 text-xs font-medium text-primary-foreground/80">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
            Potencializado por IA
          </p>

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
            Explore {totalJobs} oportunidades em empresas que colocam pessoas em primeiro lugar.
            Com inteligência artificial, encontramos a vaga perfeita para o seu próximo passo.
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
};

export default HeroSection;
