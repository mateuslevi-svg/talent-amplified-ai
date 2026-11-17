import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
// Eager: landing page (LCP) and lightweight 404
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
// Lazy: all other routes (code-split to reduce initial JS)
const JobDetail = lazy(() => import("./pages/JobDetail.tsx"));
const DashboardRH = lazy(() => import("./pages/DashboardRH.tsx"));
const Login = lazy(() => import("./pages/Login.tsx"));
const MeuPerfil = lazy(() => import("./pages/MeuPerfil.tsx"));
const ATSPipeline = lazy(() => import("./pages/ATSPipeline.tsx"));
const GestaoVagas = lazy(() => import("./pages/GestaoVagas.tsx"));
const GestaoUsuarios = lazy(() => import("./pages/GestaoUsuarios.tsx"));
const Sobre = lazy(() => import("./pages/Sobre.tsx"));
const CadastroEmpresa = lazy(() => import("./pages/CadastroEmpresa.tsx"));
const GestaoPlanos = lazy(() => import("./pages/GestaoPlanos.tsx"));
const ConfigEmpresa = lazy(() => import("./pages/ConfigEmpresa.tsx"));
const ConvidarMembros = lazy(() => import("./pages/ConvidarMembros.tsx"));
const AceitarConvite = lazy(() => import("./pages/AceitarConvite.tsx"));
const OnboardingEmpresa = lazy(() => import("./pages/OnboardingEmpresa.tsx"));
const MinhaAssinatura = lazy(() => import("./pages/MinhaAssinatura.tsx"));
const Planos = lazy(() => import("./pages/Planos.tsx"));
const GestaoCupons = lazy(() => import("./pages/GestaoCupons.tsx"));
const GestaoEmpresas = lazy(() => import("./pages/GestaoEmpresas.tsx"));
const GestaoAnalisesIA = lazy(() => import("./pages/GestaoAnalisesIA.tsx"));
const Contato = lazy(() => import("./pages/Contato.tsx"));
const CRMLeads = lazy(() => import("./pages/CRMLeads.tsx"));
const AuditTrail = lazy(() => import("./pages/AuditTrail.tsx"));
const GestaoAvaliacaoComportamental = lazy(() => import("./pages/GestaoAvaliacaoComportamental.tsx"));
const AnaliseEquipe = lazy(() => import("./pages/AnaliseEquipe.tsx"));
const RelatorioEquipe = lazy(() => import("./pages/RelatorioEquipe.tsx"));
const AvaliacaoEquipeConvite = lazy(() => import("./pages/AvaliacaoEquipeConvite.tsx"));
import SupportAIAgent from "./components/SupportAIAgent";

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="h-8 w-8 rounded-full border-2 border-muted border-t-primary animate-spin" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      retry: 1,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <ImpersonationProvider>
          <ImpersonationBanner />
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<ErrorBoundary fallbackTitle="Erro ao carregar portal"><Index /></ErrorBoundary>} />
            <Route path="/vaga/:id" element={<ErrorBoundary fallbackTitle="Erro ao carregar vaga"><JobDetail /></ErrorBoundary>} />
            <Route path="/vagas/:id" element={<ErrorBoundary fallbackTitle="Erro ao carregar vaga"><JobDetail /></ErrorBoundary>} />
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Login />} />
            <Route path="/sobre" element={<ErrorBoundary fallbackTitle="Erro ao carregar página"><Sobre /></ErrorBoundary>} />
            <Route path="/aceitar-convite" element={<ErrorBoundary fallbackTitle="Erro ao carregar convite"><AceitarConvite /></ErrorBoundary>} />
            <Route path="/planos" element={<ErrorBoundary fallbackTitle="Erro ao carregar planos"><Planos /></ErrorBoundary>} />
            <Route path="/contato" element={<ErrorBoundary fallbackTitle="Erro ao carregar Contato"><Contato /></ErrorBoundary>} />
            <Route path="/avaliacao-equipe" element={<ErrorBoundary fallbackTitle="Erro ao carregar avaliação"><AvaliacaoEquipeConvite /></ErrorBoundary>} />
            <Route
              path="/cadastro-empresa"
              element={
                <ProtectedRoute>
                  <ErrorBoundary fallbackTitle="Erro ao registrar empresa">
                    <CadastroEmpresa />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding-empresa"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Onboarding">
                    <OnboardingEmpresa />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />

            {/* Protected: empresa/admin only */}
            <Route
              path="/config-empresa"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Configurações">
                    <ConfigEmpresa />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/convidar-membros"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Convites">
                    <ConvidarMembros />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Dashboard">
                    <DashboardRH />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-vagas"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Gestão de Vagas">
                    <GestaoVagas />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/ats"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Pipeline ATS">
                    <ATSPipeline />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/equipe"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Análise de Equipe">
                    <AnaliseEquipe />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/equipe/relatorio/:evaluationId"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar relatório">
                    <RelatorioEquipe />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/minha-assinatura"
              element={
                <ProtectedRoute allowedRoles={["empresa", "admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Assinatura">
                    <MinhaAssinatura />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-usuarios"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Gestão de Usuários">
                    <GestaoUsuarios />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-planos"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Gestão de Planos">
                    <GestaoPlanos />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-cupons"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Gestão de Cupons">
                    <GestaoCupons />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/crm-leads"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar CRM">
                    <CRMLeads />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-empresas"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Gestão de Empresas">
                    <GestaoEmpresas />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-analises-ia"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Análises IA">
                    <GestaoAnalisesIA />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/auditoria-candidaturas"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Trilha de Auditoria">
                    <AuditTrail />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/gestao-avaliacao-comportamental"
              element={
                <ProtectedRoute allowedRoles={["super_admin"]}>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Avaliação Comportamental">
                    <GestaoAvaliacaoComportamental />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />

            {/* Protected: any authenticated user */}
            <Route
              path="/meu-perfil"
              element={
                <ProtectedRoute>
                  <ErrorBoundary fallbackTitle="Erro ao carregar Perfil">
                    <MeuPerfil />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <SupportAIAgent />
          </ImpersonationProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
