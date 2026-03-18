import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index.tsx";
import JobDetail from "./pages/JobDetail.tsx";
import DashboardRH from "./pages/DashboardRH.tsx";
import Login from "./pages/Login.tsx";
import MeuPerfil from "./pages/MeuPerfil.tsx";
import ATSPipeline from "./pages/ATSPipeline.tsx";
import GestaoVagas from "./pages/GestaoVagas.tsx";
import Sobre from "./pages/Sobre.tsx";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 min - avoid unnecessary refetches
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
            <Route path="/" element={<Index />} />
            <Route path="/vaga/:id" element={<JobDetail />} />
            <Route path="/dashboard" element={<DashboardRH />} />
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Login />} />
            <Route path="/meu-perfil" element={<MeuPerfil />} />
            <Route path="/ats" element={<ATSPipeline />} />
            <Route path="/gestao-vagas" element={<GestaoVagas />} />
            <Route path="/sobre" element={<Sobre />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
