import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
import Index from "./pages/Index.tsx";
import JobDetail from "./pages/JobDetail.tsx";
import DashboardRH from "./pages/DashboardRH.tsx";
import Login from "./pages/Login.tsx";
import MeuPerfil from "./pages/MeuPerfil.tsx";
import ATSPipeline from "./pages/ATSPipeline.tsx";
import GestaoVagas from "./pages/GestaoVagas.tsx";
import GestaoUsuarios from "./pages/GestaoUsuarios.tsx";
import Sobre from "./pages/Sobre.tsx";
import CadastroEmpresa from "./pages/CadastroEmpresa.tsx";
import GestaoPlanos from "./pages/GestaoPlanos.tsx";
import ConfigEmpresa from "./pages/ConfigEmpresa.tsx";
import ConvidarMembros from "./pages/ConvidarMembros.tsx";
import AceitarConvite from "./pages/AceitarConvite.tsx";
import OnboardingEmpresa from "./pages/OnboardingEmpresa.tsx";
import MinhaAssinatura from "./pages/MinhaAssinatura.tsx";
import Planos from "./pages/Planos.tsx";
import GestaoCupons from "./pages/GestaoCupons.tsx";
import GestaoEmpresas from "./pages/GestaoEmpresas.tsx";
import GestaoAnalisesIA from "./pages/GestaoAnalisesIA.tsx";
import NotFound from "./pages/NotFound.tsx";
import SupportAIAgent from "./components/SupportAIAgent";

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
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<ErrorBoundary fallbackTitle="Erro ao carregar portal"><Index /></ErrorBoundary>} />
            <Route path="/vaga/:id" element={<ErrorBoundary fallbackTitle="Erro ao carregar vaga"><JobDetail /></ErrorBoundary>} />
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Login />} />
            <Route path="/sobre" element={<ErrorBoundary fallbackTitle="Erro ao carregar página"><Sobre /></ErrorBoundary>} />
            <Route path="/aceitar-convite" element={<ErrorBoundary fallbackTitle="Erro ao carregar convite"><AceitarConvite /></ErrorBoundary>} />
            <Route path="/planos" element={<ErrorBoundary fallbackTitle="Erro ao carregar planos"><Planos /></ErrorBoundary>} />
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
          <SupportAIAgent />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
