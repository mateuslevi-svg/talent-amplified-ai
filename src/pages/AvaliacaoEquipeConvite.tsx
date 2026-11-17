import { useEffect, useState, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, XCircle, Building2, ShieldCheck } from "lucide-react";
import TeamEvaluationFlow from "@/components/team/TeamEvaluationFlow";

interface InvitePreview {
  valid: boolean;
  reason?: string;
  evaluation_status?: "pending" | "completed";
  company_name?: string;
  member_full_name?: string;
  role_title_input?: string;
}

const INVALID_REASONS: Record<string, string> = {
  not_found: "Este convite não existe.",
  revoked: "Este convite foi revogado pela empresa.",
  expired: "Este convite expirou. Peça à empresa para gerar um novo link.",
};

const AvaliacaoEquipeConvite = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { user, initialized, loading: authLoading } = useAuth();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [evaluationState, setEvaluationState] = useState<any>(null);

  const loadPreview = useCallback(async () => {
    if (!token) { setLoadingPreview(false); return; }
    setLoadingPreview(true);
    const { data, error } = await (supabase.rpc as any)("get_team_invite_preview", { p_token: token });
    if (error || !data) {
      setPreview({ valid: false, reason: "not_found" });
    } else {
      setPreview(data as InvitePreview);
    }
    setLoadingPreview(false);
  }, [token]);

  useEffect(() => { loadPreview(); }, [loadPreview]);

  const handleStart = async () => {
    if (!token) return;
    setAccepting(true);
    setAcceptError(null);
    try {
      const { data, error } = await (supabase.rpc as any)("accept_team_invite", { p_token: token });
      if (error) throw error;
      setEvaluationState(data);
    } catch (err: any) {
      const msg = err?.message || "";
      if (msg.includes("invite_claimed_by_other_account")) {
        setAcceptError("Este convite já foi aceito por outra conta. Entre com a mesma conta usada anteriormente.");
      } else if (msg.includes("invite_expired")) {
        setAcceptError("Este convite expirou.");
      } else if (msg.includes("invite_revoked")) {
        setAcceptError("Este convite foi revogado.");
      } else {
        setAcceptError("Não foi possível iniciar a avaliação agora. Tente novamente.");
      }
    } finally {
      setAccepting(false);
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
        <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
          <Card className="w-full max-w-md">
            <CardContent className="flex flex-col items-center py-12 text-center">
              <XCircle className="h-12 w-12 text-destructive" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">Convite inválido</h2>
              <p className="mt-2 text-sm text-muted-foreground">{INVALID_REASONS[preview?.reason || "not_found"]}</p>
              <Link to="/" className="mt-6"><Button variant="outline">Voltar ao início</Button></Link>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (evaluationState && user) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container max-w-2xl py-10">
          <TeamEvaluationFlow initialState={evaluationState} userId={user.id} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
          <Card className="w-full max-w-md">
            <CardHeader className="text-center">
              <Building2 className="mx-auto h-12 w-12 text-primary" />
              <CardTitle className="mt-4">Avaliação de {preview.member_full_name}</CardTitle>
              <CardDescription>
                {preview.company_name} convidou você para uma avaliação de equipe sobre o cargo de <strong>{preview.role_title_input}</strong>.
                Para continuar com segurança, entre ou crie uma conta.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/login" state={{ from: `/avaliacao-equipe?token=${token}` }}>
                <Button className="w-full">Entrar ou Criar Conta</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
        <Card className="w-full max-w-lg">
          <CardHeader className="text-center">
            <ShieldCheck className="mx-auto h-12 w-12 text-primary" />
            <CardTitle className="mt-4">Avaliação de equipe — {preview.company_name}</CardTitle>
            <CardDescription>
              Olá, {preview.member_full_name}. Você foi convidado(a) pela {preview.company_name} para uma avaliação sobre seu cargo atual de <strong>{preview.role_title_input}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-left text-sm text-muted-foreground">
            <p><strong className="text-foreground">Objetivo:</strong> entender sua aderência ao cargo atual, seus pontos fortes e possíveis caminhos de desenvolvimento — não é um processo eliminatório.</p>
            <p><strong className="text-foreground">Quem acessa o resultado:</strong> o relatório é consultado pela sua empresa (gestor/RH) para apoiar conversas de desenvolvimento.</p>
            <p><strong className="text-foreground">Etapas:</strong> conferência do cargo, experiência, autoavaliação, questionário técnico, avaliação comportamental e interesses profissionais. Leva cerca de 20-30 minutos, sem tempo limite — você pode fechar e continuar depois.</p>
            {preview.evaluation_status === "completed" && (
              <p className="rounded-lg bg-primary/5 p-3 text-xs text-foreground">Você já concluiu esta avaliação anteriormente.</p>
            )}
            {acceptError && <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">{acceptError}</p>}
            <Button className="w-full" onClick={handleStart} disabled={accepting}>
              {accepting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {preview.evaluation_status === "completed" ? "Ver status da avaliação" : "Iniciar avaliação"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AvaliacaoEquipeConvite;
