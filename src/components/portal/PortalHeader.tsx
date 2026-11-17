import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import { Menu, X, LogOut, ChevronDown, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import NotificationBell from "@/components/NotificationBell";

const navLinkClass = "text-sm font-medium text-muted-foreground transition-colors hover:text-foreground whitespace-nowrap";

const PortalHeader = () => {
  const { user, isEmpresa, isCandidato, isSuperAdmin, loading, initialized, signOut, subscription } = useAuth();
  const isMasterAdmin = user?.email?.toLowerCase() === "mateuslevi@grupoamplifygrowth.com";
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLoggedIn = !!user;
  // Only show role-specific nav items once auth is fully resolved
  const showRoleNav = initialized && !loading;
  // Hide public "Planos" link for active Enterprise customers
  const hidePlanosLink = isEmpresa && subscription.plan === "enterprise" && subscription.subscription_active;

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md">
      <div className="container flex h-16 min-w-0 items-center justify-between gap-3">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="hsl(var(--primary-foreground))" />
              <path d="M2 17L12 22L22 17" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 12L12 17L22 12" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="hidden font-heading text-lg font-bold text-foreground sm:inline">
            Amplify <span className="text-primary">Talentos</span>
          </span>
        </Link>

        {/* Desktop Nav: a small, fixed set of primary destinations per role, with
            secondary ones grouped under "Mais" so the row never has to carry
            more links than fit at common desktop widths (1024px+). */}
        <nav className="hidden min-w-0 items-center gap-5 md:flex">
          <Link to="/" className={navLinkClass}>Vagas</Link>
          {!hidePlanosLink && <Link to="/planos" className={navLinkClass}>Planos</Link>}
          <Link to="/sobre" className={navLinkClass}>Sobre</Link>

          {showRoleNav && isEmpresa && (
            <>
              <Link to="/dashboard" className={navLinkClass}>Dashboard</Link>
              <Link to="/gestao-vagas" className={navLinkClass}>Vagas (Gestão)</Link>
              <Link to="/ats" className={navLinkClass}>Pipeline ATS</Link>
              <Link to="/equipe" className={navLinkClass}>Análise de Equipe</Link>

              <DropdownMenu>
                <DropdownMenuTrigger className={`flex items-center gap-1 ${navLinkClass} outline-none`}>
                  Mais <ChevronDown className="h-3.5 w-3.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem asChild><Link to="/config-empresa">Empresa</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/convidar-membros">Equipe (convites)</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/minha-assinatura">Assinatura</Link></DropdownMenuItem>
                  {isSuperAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs text-muted-foreground">Administração</DropdownMenuLabel>
                      <DropdownMenuItem asChild><Link to="/gestao-usuarios">Usuários</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link to="/gestao-planos">Planos (admin)</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link to="/gestao-cupons">Cupons</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link to="/gestao-empresas">Empresas</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link to="/gestao-analises-ia">Análises IA</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link to="/gestao-avaliacao-comportamental">Avaliação Comportamental</Link></DropdownMenuItem>
                      {isMasterAdmin && (
                        <DropdownMenuItem asChild><Link to="/crm-leads">CRM</Link></DropdownMenuItem>
                      )}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
          {showRoleNav && isCandidato && <Link to="/meu-perfil" className={navLinkClass}>Meu Perfil</Link>}
        </nav>

        {/* Desktop Auth */}
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          {showRoleNav && isLoggedIn && <NotificationBell />}
          {showRoleNav && !isLoggedIn && (
            <>
              <Link to="/cadastro-empresa" className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg border border-primary bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground">
                Para Empresas
              </Link>
              <Link to="/login" className={navLinkClass}>Entrar</Link>
              <Link to="/cadastro" className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Criar Conta</Link>
            </>
          )}
          {showRoleNav && isLoggedIn && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="max-w-[180px] gap-1.5">
                  <UserIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{user?.email}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="break-all text-xs font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut}>
                  <LogOut className="mr-2 h-4 w-4" />Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* Mobile toggle */}
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          {showRoleNav && isLoggedIn && <NotificationBell />}
          <button onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-border bg-background p-4 md:hidden">
          <nav className="flex flex-col gap-3">
            <Link to="/" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Vagas</Link>
            {!hidePlanosLink && (
              <Link to="/planos" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Planos</Link>
            )}
            <Link to="/sobre" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Sobre</Link>
            {showRoleNav && isEmpresa && (
              <>
                <Link to="/dashboard" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Dashboard</Link>
                <Link to="/gestao-vagas" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Gestão de Vagas</Link>
                <Link to="/ats" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Pipeline ATS</Link>
                <Link to="/equipe" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Análise de Equipe</Link>
                <Link to="/config-empresa" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Empresa</Link>
                <Link to="/convidar-membros" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Equipe (convites)</Link>
                <Link to="/minha-assinatura" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Assinatura</Link>
                {isSuperAdmin && (
                  <>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Administração</p>
                    <Link to="/gestao-usuarios" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Usuários</Link>
                    <Link to="/gestao-planos" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Planos (admin)</Link>
                    <Link to="/gestao-cupons" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Cupons</Link>
                    <Link to="/gestao-empresas" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Empresas</Link>
                    <Link to="/gestao-analises-ia" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Análises IA</Link>
                    <Link to="/gestao-avaliacao-comportamental" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Avaliação Comportamental</Link>
                    {isMasterAdmin && (
                      <Link to="/crm-leads" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>CRM</Link>
                    )}
                  </>
                )}
              </>
            )}
            {showRoleNav && isCandidato && (
              <Link to="/meu-perfil" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Meu Perfil</Link>
            )}
            {!isLoggedIn ? (
              <>
                <Link to="/login" className="text-sm font-medium text-foreground" onClick={() => setMobileOpen(false)}>Entrar</Link>
                <Link to="/cadastro" className="text-sm font-medium text-primary" onClick={() => setMobileOpen(false)}>Criar Conta</Link>
              </>
            ) : (
              <>
                <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
                <button className="text-left text-sm font-medium text-destructive" onClick={() => { handleSignOut(); setMobileOpen(false); }}>Sair</button>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default PortalHeader;
