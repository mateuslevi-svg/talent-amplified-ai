import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";

const PortalFooter = () => {
  return (
    <>
      <footer className="border-t border-border bg-secondary/50 py-10">
        <div className="container">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="hsl(var(--primary-foreground))" />
                    <path d="M2 17L12 22L22 17" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" />
                    <path d="M2 12L12 17L22 12" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <span className="font-heading text-sm font-bold text-foreground">Amplify Talentos</span>
              </div>
              <p className="mt-3 text-xs text-muted-foreground leading-relaxed max-w-xs">
                Plataforma de recrutamento inteligente que conecta empresas aos melhores talentos usando IA.
              </p>
            </div>

            <div>
              <h4 className="font-heading text-sm font-semibold text-foreground">Plataforma</h4>
              <nav className="mt-3 flex flex-col gap-2">
                <Link to="/" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Vagas</Link>
                <Link to="/sobre" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Sobre</Link>
                <Link to="/cadastro-empresa" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Para Empresas</Link>
              </nav>
            </div>

            <div>
              <h4 className="font-heading text-sm font-semibold text-foreground">Ajuda</h4>
              <nav className="mt-3 flex flex-col gap-2">
                <Link to="/vagas" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Central de Ajuda</Link>
                <Link to="/sobre" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Termos de Uso</Link>
              </nav>
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6 text-center">
            <p className="text-xs text-muted-foreground">
              © 2026 Amplify Talentos. Potencializando talentos.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
};

export default PortalFooter;
