import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import { Loader2, Building2 } from "lucide-react";
import SEO from "@/components/SEO";


const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading, initialized, isEmpresa } = useAuth();
  const [loading, setLoading] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Signup state
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupWhatsapp, setSignupWhatsapp] = useState("");
  const [signupInstagram, setSignupInstagram] = useState("");

  // Redirect if already logged in
  useEffect(() => {
    if (initialized && user) {
      const from = (location.state as any)?.from;
      if (from) {
        // If we came from a job URL, ensure we preserve it
        navigate(from, { replace: true });
      } else if (isEmpresa) {
        navigate("/dashboard", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    }
  }, [initialized, user, isEmpresa, navigate, location.state]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });
    setLoading(false);
    if (error) {
      console.error("[Login] Error:", error.message);
      toast.error(error.message);
    } else {
      toast.success("Login realizado com sucesso!");
      // Redirect will happen via useEffect above
    }
  };

  // WhatsApp mask: (XX) XXXXX-XXXX
  const formatWhatsapp = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 2) return digits.length ? `(${digits}` : "";
    if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  };

  const handleWhatsappChange = (value: string) => {
    setSignupWhatsapp(formatWhatsapp(value));
  };

  const normalizeInstagram = (value: string) => {
    return value.trim().replace(/^@/, "");
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate WhatsApp
    const whatsappDigits = signupWhatsapp.replace(/\D/g, "");
    if (whatsappDigits.length < 10) {
      toast.error("Informe um número de WhatsApp válido com DDD");
      return;
    }

    // Validate Instagram
    const normalizedInsta = normalizeInstagram(signupInstagram);
    if (!normalizedInsta || normalizedInsta.length < 2) {
      toast.error("Informe um Instagram válido");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: signupEmail,
      password: signupPassword,
      options: {
        data: {
          full_name: signupName,
          whatsapp: whatsappDigits,
          instagram: normalizedInsta,
        },
        emailRedirectTo: window.location.origin,
      },
    });
    setLoading(false);
    if (error) {
      console.error("[Signup] Error:", error.message);
      toast.error(error.message);
    } else {
      toast.success("Cadastro realizado com sucesso. Bem-vindo(a) à plataforma!");
    }
  };

  // Show loader while auth is resolving
  if (authLoading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Already logged in — will redirect via useEffect
  if (user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SEO title="Entrar" description="Acesse sua plataforma de recrutamento Amplify Talentos." />
      <PortalHeader />

      <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="mb-8 text-center">
            <h1 className="font-heading text-2xl font-bold text-foreground">
              Bem-vindo ao Amplify Talentos
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Entre ou crie sua conta para continuar
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <Tabs defaultValue="login">
              <TabsList className="w-full">
                <TabsTrigger value="login" className="flex-1">Entrar</TabsTrigger>
                <TabsTrigger value="signup" className="flex-1">Criar Conta</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="seu@email.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Senha</Label>
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? "Entrando..." : "Entrar"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleSignup} className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Nome completo</Label>
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="Seu nome"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="seu@email.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Senha</Label>
                    <Input
                      id="signup-password"
                      type="password"
                      placeholder="Mínimo 6 caracteres"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      required
                      minLength={6}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-whatsapp">WhatsApp</Label>
                    <Input
                      id="signup-whatsapp"
                      type="tel"
                      placeholder="(88) 99999-9999"
                      value={signupWhatsapp}
                      onChange={(e) => handleWhatsappChange(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-instagram">Instagram</Label>
                    <Input
                      id="signup-instagram"
                      type="text"
                      placeholder="@seuinstagram"
                      value={signupInstagram}
                      onChange={(e) => setSignupInstagram(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? "Criando conta..." : "Criar Conta"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="mt-4 border-t border-border pt-4 text-center">
              <p className="text-xs text-muted-foreground mb-2">Quer contratar talentos?</p>
              <Link to="/cadastro-empresa">
                <Button variant="outline" className="w-full" size="sm">
                  <Building2 className="mr-2 h-4 w-4" />
                  Registrar minha Empresa
                </Button>
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Login;
