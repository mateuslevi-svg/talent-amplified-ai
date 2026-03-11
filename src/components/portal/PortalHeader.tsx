import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import { Menu, X, LayoutDashboard, Briefcase, User, LogOut, KanbanSquare } from "lucide-react";
import { Button } from "@/components/ui/button";

const PortalHeader = () => {
  const { user, roles, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isEmpresa = roles.includes("empresa") || roles.includes("admin");
  const isCandidato = roles.includes("candidato");
  const isLoggedIn = !!user;

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="container flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="hsl(var(--primary-foreground))" />
              <path d="M2 17L12 22L22 17" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 12L12 17L22 12" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="font-heading text-lg font-bold text-foreground">
            Amplify <span className="text-primary">Talentos</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex">
          <Link to="/" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            Vagas
          </Link>
          <Link to="/sobre" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            Sobre
          </Link>
          {isEmpresa && (
            <>
              <Link to="/dashboard" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                Dashboard
              </Link>
              <Link to="/gestao-vagas" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                Gestão de Vagas
              </Link>
              <Link to="/ats" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                Pipeline ATS
              </Link>
            </>
          )}
          {isCandidato && (
            <Link to="/meu-perfil" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              Meu Perfil
            </Link>
          )}
        </nav>

        {/* Desktop Auth */}
        <div className="hidden items-center gap-3 md:flex">
          {!loading && !isLoggedIn && (
            <>
              <Link
                to="/login"
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Entrar
              </Link>
              <Link
                to="/cadastro"
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Criar Conta
              </Link>
            </>
          )}
          {!loading && isLoggedIn && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{user?.email}</span>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                <LogOut className="mr-1 h-4 w-4" />
                Sair
              </Button>
            </div>
          )}
        </div>

        {/* Mobile toggle */}
        <button className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-border bg-background p-4 md:hidden">
          <nav className="flex flex-col gap-3">
            <Link to="/" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Vagas</Link>
            <Link to="/sobre" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Sobre</Link>
            {isEmpresa && (
              <>
                <Link to="/dashboard" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Dashboard</Link>
                <Link to="/gestao-vagas" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Gestão de Vagas</Link>
                <Link to="/ats" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Pipeline ATS</Link>
              </>
            )}
            {isCandidato && (
              <Link to="/meu-perfil" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Meu Perfil</Link>
            )}
            {!isLoggedIn ? (
              <>
                <Link to="/login" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Entrar</Link>
                <Link to="/cadastro" className="text-sm font-medium text-primary" onClick={() => setMobileOpen(false)}>Criar Conta</Link>
              </>
            ) : (
              <button className="text-left text-sm font-medium text-destructive" onClick={() => { handleSignOut(); setMobileOpen(false); }}>
                Sair
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default PortalHeader;
