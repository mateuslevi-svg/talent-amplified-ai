import { useState } from "react";
import { motion } from "framer-motion";
import { Mail, MessageSquare, Building2, Loader2, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import SEO from "@/components/SEO";
import { supabase } from "@/integrations/supabase/client";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(100),
  email: z.string().trim().email("E-mail inválido").max(255),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  subject: z.string().trim().max(150).optional().or(z.literal("")),
  message: z.string().trim().min(10, "Conte um pouco mais (mín. 10 caracteres)").max(2000),
});

const Contato = () => {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const first = Object.values(parsed.error.flatten().fieldErrors)[0]?.[0];
      toast.error(first || "Verifique os campos do formulário");
      return;
    }
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    const id = crypto.randomUUID();
    const { error } = await supabase.from("contact_messages").insert({
      id,
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      subject: parsed.data.subject || null,
      message: parsed.data.message,
      source: "pagina_contato",
      user_id: userData.user?.id || null,
    });

    if (error) {
      setLoading(false);
      toast.error("Não foi possível enviar agora. Tente novamente em instantes.");
      return;
    }

    // Best-effort: send confirmation e-mail (will no-op if infra not ready)
    try {
      await supabase.functions.invoke("send-transactional-email", {
        body: {
          templateName: "contact-form-confirmation",
          recipientEmail: parsed.data.email,
          idempotencyKey: `contact-${id}`,
          templateData: { name: parsed.data.name },
        },
      });
    } catch {
      // ignore email failure — message is safely stored
    }

    setLoading(false);
    setSent(true);
    setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    toast.success("Mensagem enviada! Entraremos em contato em breve.");
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Contato"
        description="Fale com o time do Amplify Talentos. Envie sua mensagem e responderemos por e-mail em ate 1 dia util. Suporte e atendimento para empresas e candidatos."
        canonical="https://amplifytalentos.com.br/contato"
        schema={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          "name": "Contato - Amplify Talentos",
          "url": "https://amplifytalentos.com.br/contato",
          "mainEntity": {
            "@type": "Organization",
            "name": "Amplify Talentos",
            "url": "https://amplifytalentos.com.br",
            "logo": "https://amplifytalentos.com.br/favicon-512.png?v=5"
          }
        }}
      />
      <PortalHeader />

      <main className="container mx-auto max-w-6xl px-4 py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mx-auto max-w-2xl text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
            <MessageSquare className="h-3.5 w-3.5" /> Estamos por aqui
          </span>
          <h1 className="mt-4 font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Fale com a gente
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            Tire dúvidas, peça uma demonstração ou conheça os planos. Respondemos por e-mail em até 1 dia útil.
          </p>
        </motion.div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <aside className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-6">
              <Mail className="h-5 w-5 text-primary" />
              <h3 className="mt-3 font-semibold text-foreground">E-mail</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Envie sua mensagem pelo formulário e responderemos diretamente para o e-mail informado.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-6">
              <Building2 className="h-5 w-5 text-primary" />
              <h3 className="mt-3 font-semibold text-foreground">Para empresas</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Quer testar o Amplify Talentos com seu time? Nos diga sobre sua operação no campo de mensagem.
              </p>
            </div>
            <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-6">
              <h3 className="font-semibold text-foreground">Tempo de resposta</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Em dias úteis, normalmente respondemos em poucas horas.
              </p>
            </div>
          </aside>

          <section className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm">
            {sent ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <CheckCircle2 className="h-12 w-12 text-primary" />
                <h2 className="mt-4 font-heading text-2xl font-bold text-foreground">Mensagem enviada</h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  Recebemos sua mensagem e retornaremos por e-mail em breve.
                </p>
                <Button className="mt-6" variant="outline" onClick={() => setSent(false)}>
                  Enviar outra mensagem
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="c-name">Nome <span className="text-destructive">*</span></Label>
                    <Input id="c-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="c-email">E-mail <span className="text-destructive">*</span></Label>
                    <Input id="c-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="c-phone">Telefone</Label>
                    <Input id="c-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="(00) 00000-0000" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="c-subject">Assunto</Label>
                    <Input id="c-subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Sobre o que quer falar?" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-message">Mensagem <span className="text-destructive">*</span></Label>
                  <Textarea
                    id="c-message"
                    rows={6}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Conte como podemos ajudar"
                    required
                  />
                </div>
                <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar mensagem"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Ao enviar, você concorda em ser contatado por e-mail sobre sua solicitação.
                </p>
              </form>
            )}
          </section>
        </div>
      </main>

      <PortalFooter />
    </div>
  );
};

export default Contato;
