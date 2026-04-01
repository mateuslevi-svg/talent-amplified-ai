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
              <h4 className="font-heading text-sm font-semibold text-foreground">Contato</h4>
              <nav className="mt-3 flex flex-col gap-2">
                <a
                  href="https://wa.me/5500000000000?text=Olá! Quero saber mais sobre o Amplify Talentos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  WhatsApp
                </a>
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

      {/* Floating WhatsApp Button */}
      <a
        href="https://wa.me/5500000000000?text=Olá! Quero saber mais sobre o Amplify Talentos"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-110"
        title="Falar no WhatsApp"
      >
        <MessageCircle className="h-6 w-6" />
      </a>
    </>
  );
};

export default PortalFooter;
