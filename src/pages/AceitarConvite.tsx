import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle, Building2 } from "lucide-react";

const AceitarConvite = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const { user, initialized, loading: authLoading } = useAuth();

  const [invitation, setInvitation] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [status, setStatus] = useState<"loading" | "found" | "invalid" | "accepting" | "accepted" | "error">("loading");

  // Fetch invitation details
  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return;
    }

    const fetchInvitation = async () => {
      const { data, error } = await supabase
        .from("company_invitations")
        .select("*, companies(name, logo_url)")
        .eq("token", token)
        .eq("status", "pending" as any)
        .maybeSingle();

      if (error || !data) {
        setStatus("invalid");
        return;
      }

      // Check expiry
      if (new Date(data.expires_at) < new Date()) {
        setStatus("invalid");
        return;
      }

      setInvitation(data);
      setCompany((data as any).companies);
      setStatus("found");
    };

    fetchInvitation();
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setStatus("accepting");

    const { data, error } = await supabase.rpc("accept_invitation", {
      _token: token,
    });

    if (error) {
      console.error("Accept error:", error);
      toast.error("Erro ao aceitar convite");
      setStatus("error");
      return;
    }

    const result = data as any;
    if (result?.success) {
      toast.success("Convite aceito! Você agora faz parte da equipe.");
      setStatus("accepted");
      setTimeout(() => navigate("/dashboard"), 2000);
    } else {
      toast.error(result?.error || "Erro ao aceitar convite");
      setStatus("error");
    }
  };

  // Show loading while auth resolving
  if (authLoading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // If not logged in, redirect to login with return URL
  if (!user && status === "found") {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
          <Card className="w-full max-w-md">
            <CardHeader className="text-center">
              <Building2 className="mx-auto h-12 w-12 text-primary" />
              <CardTitle className="mt-4">Convite para {company?.name || "uma empresa"}</CardTitle>
              <CardDescription>
                Você foi convidado para se juntar à equipe. Faça login ou crie uma conta para aceitar o convite.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link to={`/login?redirect=/aceitar-convite?token=${token}`}>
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
        <Card className="w-full max-w-md">
          {status === "loading" && (
            <CardContent className="flex flex-col items-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="mt-4 text-sm text-muted-foreground">Carregando convite...</p>
            </CardContent>
          )}

          {status === "invalid" && (
            <CardContent className="flex flex-col items-center py-12 text-center">
              <XCircle className="h-12 w-12 text-destructive" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">Convite inválido</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Este convite não existe, já foi utilizado ou está expirado.
              </p>
              <Link to="/" className="mt-6">
                <Button variant="outline">Voltar ao início</Button>
              </Link>
            </CardContent>
          )}

          {status === "found" && user && (
            <>
              <CardHeader className="text-center">
                <Building2 className="mx-auto h-12 w-12 text-primary" />
                <CardTitle className="mt-4">Convite para {company?.name || "empresa"}</CardTitle>
                <CardDescription>
                  Você foi convidado como <strong>{invitation?.role === "admin" ? "Administrador" : "Membro"}</strong> da equipe.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button className="w-full" onClick={handleAccept}>
                  Aceitar Convite
                </Button>
                <Link to="/">
                  <Button variant="outline" className="w-full">Recusar</Button>
                </Link>
              </CardContent>
            </>
          )}

          {status === "accepting" && (
            <CardContent className="flex flex-col items-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="mt-4 text-sm text-muted-foreground">Aceitando convite...</p>
            </CardContent>
          )}

          {status === "accepted" && (
            <CardContent className="flex flex-col items-center py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-500" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">Convite aceito!</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Redirecionando para o painel...
              </p>
            </CardContent>
          )}

          {status === "error" && (
            <CardContent className="flex flex-col items-center py-12 text-center">
              <XCircle className="h-12 w-12 text-destructive" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">Erro ao aceitar</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Não foi possível aceitar o convite. Tente novamente.
              </p>
              <Button className="mt-4" onClick={handleAccept}>Tentar novamente</Button>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
};

export default AceitarConvite;
