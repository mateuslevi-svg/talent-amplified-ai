import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CalendarCheck } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(100),
  email: z.string().trim().email("E-mail inválido").max(255),
  company: z.string().trim().max(150).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  preferred_date: z.string().trim().max(50).optional().or(z.literal("")),
  message: z.string().trim().max(1000).optional().or(z.literal("")),
});

interface DemoRequestDialogProps {
  trigger: React.ReactNode;
  source?: string;
  defaultMessage?: string;
}

export function DemoRequestDialog({ trigger, source, defaultMessage }: DemoRequestDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    company: "",
    phone: "",
    preferred_date: "",
    message: defaultMessage || "",
  });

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
    const { error } = await supabase.from("demo_requests").insert({
      name: parsed.data.name,
      email: parsed.data.email,
      company: parsed.data.company || null,
      phone: parsed.data.phone || null,
      preferred_date: parsed.data.preferred_date || null,
      message: parsed.data.message || null,
      source: source || null,
      user_id: userData.user?.id || null,
    });
    setLoading(false);
    if (error) {
      toast.error("Não foi possível enviar. Tente novamente.");
      return;
    }
    toast.success("Solicitação enviada! Entraremos em contato em breve.");
    setOpen(false);
    setForm({ name: "", email: "", company: "", phone: "", preferred_date: "", message: defaultMessage || "" });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-primary" />
            Agendar uma demonstração
          </DialogTitle>
          <DialogDescription>
            Preencha o formulário e nosso time entrará em contato para agendar sua demo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="demo-name">Nome <span className="text-destructive">*</span></Label>
            <Input id="demo-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="demo-email">E-mail <span className="text-destructive">*</span></Label>
            <Input id="demo-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="demo-company">Empresa</Label>
              <Input id="demo-company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demo-phone">Telefone</Label>
              <Input id="demo-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="(00) 00000-0000" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="demo-date">Melhor data/horário</Label>
            <Input id="demo-date" value={form.preferred_date} onChange={(e) => setForm({ ...form, preferred_date: e.target.value })} placeholder="Ex.: 15/05 às 14h" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="demo-message">Mensagem</Label>
            <Textarea id="demo-message" rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Conte um pouco sobre sua necessidade" />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Solicitar demonstração"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
