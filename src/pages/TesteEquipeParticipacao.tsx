import { useEffect, useState, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import { Button } from "@/components/ui/button";
import { Loader2, XCircle, Building2, CalendarClock, ListChecks } from "lucide-react";
import TeamTestIdentificationForm from "@/components/team/TeamTestIdentificationForm";
import TeamEvaluationFlow from "@/components/team/TeamEvaluationFlow";

interface TestPreview {
  valid: boolean;
  reason?: string;
  test_id?: string;
  status?: "active" | "closed";
  company_name?: string;
  title?: string;
  description?: string | null;
  deadline?: string | null;
  role_mode?: "fixed" | "self_reported";
  fixed_role_title?: string | null;
  already_participating?: boolean;
}

const INVALID_REASONS: Record<string, string> = {
  not_found: "Este link de teste não existe.",
};

const STEP_LABELS = [
  "Dados pessoais e profissionais", "Experiência e atividades atuais", "Habilidades técnicas e comportamentais",
  "Questionário técnico e situacional", "Avaliação comportamental", "Interesses profissionais", "Revisão e envio",
];

const TesteEquipeParticipacao = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { user, initialized, loading: authLoading } = useAuth();

  const [preview, setPreview] = useState<TestPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [starting, setStarting] = useState(false);
  const [participationState, setParticipationState] = useState<any>(null);
  const [needsIdentification, setNeedsIdentification] = useState<{ defaults: any } | null>(null);

  const loadPreview = useCallback(async () => {
    if (!token) { setLoadingPreview(false); return; }
    setLoadingPreview(true);
    const { data, error } = await (supabase.rpc as any)("get_team_test_preview", { p_share_token: token });
    setPreview(error || !data ? { valid: false, reason: "not_found" } : (data as TestPreview));
    setLoadingPreview(false);
  }, [token]);

  useEffect(() => { loadPreview(); }, [loadPreview]);

  const handleEnter = async () => {
    if (!token || !user) return;
    setStarting(true);
    try {
      const { data, error } = await (supabase.rpc as any)("get_team_test_participation_state", { p_share_token: token });
      if (error) throw error;
      if (data.exists) {
        setParticipationState(data.state);
      } else {
        setNeedsIdentification({ defaults: data.defaults || {} });
      }
    } catch (err) {
      console.error("get_team_test_participation_state failed:", err);
    } finally {
      setStarting(false);
    }
  };

  if (!token || loadingPreview || authLoading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!preview?.valid) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center text-center">
          <XCircle className="h-12 w-12 text-destructive" />
          <h2 className="mt-4 text-lg font-semibold text-foreground">Link inválido</h2>
          <p className="mt-2 text-sm text-muted-foreground">{INVALID_REASONS[preview?.reason || "not_found"]}</p>
          <Link to="/" className="mt-6"><Button variant="outline">Voltar ao início</Button></Link>
        </div>
      </div>
    );
  }

  if (user && participationState) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container max-w-2xl py-10">
          <TeamEvaluationFlow initialState={participationState} userId={user.id} />
        </div>
        <PortalFooter />
      </div>
    );
  }

  if (user && needsIdentification) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container max-w-xl py-10">
          <TeamTestIdentificationForm
            shareToken={token}
            roleMode={preview.role_mode!}
            fixedRoleTitle={preview.fixed_role_title || null}
            defaults={needsIdentification.defaults}
            onDone={(state) => setParticipationState(state)}
          />
        </div>
        <PortalFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />

      {/* Hero, same visual language as the job page */}
      <section className="border-b border-border bg-secondary/20 py-12">
        <div className="container max-w-2xl">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="h-4 w-4" />{preview.company_name}
            </div>
            <h1 className="font-heading text-2xl font-bold text-foreground sm:text-3xl">{preview.title}</h1>
            {preview.description && <p className="mt-3 text-muted-foreground">{preview.description}</p>}
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
              {preview.deadline && (
                <span className="flex items-center gap-1 rounded-full border border-border px-3 py-1">
                  <CalendarClock className="h-3.5 w-3.5" />Prazo: {new Date(preview.deadline).toLocaleDateString("pt-BR")}
                </span>
              )}
              <span className="flex items-center gap-1 rounded-full border border-border px-3 py-1">
                <ListChecks className="h-3.5 w-3.5" />{preview.role_mode === "fixed" ? `Cargo: ${preview.fixed_role_title}` : "Você informa seu cargo ao iniciar"}
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="container max-w-2xl py-10">
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-heading text-base font-bold text-foreground">Etapas da avaliação</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            {STEP_LABELS.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">
            Leva cerca de 20-30 minutos, sem tempo limite — você pode fechar e continuar depois de onde parou. O relatório é consultado apenas por {preview.company_name}.
          </p>

          {preview.status === "closed" ? (
            <p className="mt-6 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">Este teste foi encerrado e não aceita novas participações.</p>
          ) : !user ? (
            <Link to="/login" state={{ from: `/teste-equipe?token=${token}` }} className="mt-6 block">
              <Button className="w-full">Entrar ou criar conta para participar</Button>
            </Link>
          ) : (
            <Button className="mt-6 w-full" onClick={handleEnter} disabled={starting}>
              {starting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {preview.already_participating ? "Continuar avaliação" : "Iniciar avaliação"}
            </Button>
          )}
        </div>
      </section>

      <PortalFooter />
    </div>
  );
};

export default TesteEquipeParticipacao;
