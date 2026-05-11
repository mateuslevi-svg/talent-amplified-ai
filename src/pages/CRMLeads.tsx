import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Phone, Building2, Calendar, MessageSquare } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const ALLOWED_EMAIL = "mateuslevi@grupoamplifygrowth.com";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  source: string | null;
  created_at: string;
}

interface DemoRequest {
  id: string;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  preferred_date: string | null;
  message: string | null;
  source: string | null;
  created_at: string;
}

const CRMLeads = () => {
  const { user, loading: authLoading } = useAuth();
  const [contacts, setContacts] = useState<ContactMessage[]>([]);
  const [demos, setDemos] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const isAllowed = user?.email?.toLowerCase() === ALLOWED_EMAIL.toLowerCase();

  useEffect(() => {
    if (!isAllowed) {
      setLoading(false);
      return;
    }
    (async () => {
      const [c, d] = await Promise.all([
        supabase.from("contact_messages").select("*").order("created_at", { ascending: false }),
        supabase.from("demo_requests").select("*").order("created_at", { ascending: false }),
      ]);
      if (c.data) setContacts(c.data as ContactMessage[]);
      if (d.data) setDemos(d.data as DemoRequest[]);
      setLoading(false);
    })();
  }, [isAllowed]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <PortalHeader />
        <main className="flex flex-1 items-center justify-center px-4">
          <div className="text-center">
            <h1 className="font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Esta página é exclusiva para o administrador geral.
            </p>
            <a href="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              ← Voltar ao início
            </a>
          </div>
        </main>
        <PortalFooter />
      </div>
    );
  }

  const fmt = (d: string) => format(new Date(d), "dd/MM/yyyy HH:mm", { locale: ptBR });

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PortalHeader />
      <main className="container mx-auto flex-1 px-4 py-8">
        <div className="mb-6">
          <h1 className="font-heading text-3xl font-bold text-foreground">CRM — Leads</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Mensagens de contato e solicitações de demonstração recebidas pelo site.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <Tabs defaultValue="contacts" className="w-full">
            <TabsList>
              <TabsTrigger value="contacts">
                Contatos <Badge variant="secondary" className="ml-2">{contacts.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="demos">
                Demonstrações <Badge variant="secondary" className="ml-2">{demos.length}</Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="contacts" className="mt-4 space-y-3">
              {contacts.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum contato recebido ainda.</p>
              )}
              {contacts.map((c) => (
                <Card key={c.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">{c.name}</CardTitle>
                      <span className="text-xs text-muted-foreground">{fmt(c.created_at)}</span>
                    </div>
                    {c.subject && <p className="text-sm font-medium text-foreground">{c.subject}</p>}
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{c.email}</span>
                      {c.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{c.phone}</span>}
                      {c.source && <Badge variant="outline" className="text-xs">{c.source}</Badge>}
                    </div>
                    <p className="whitespace-pre-wrap text-foreground">{c.message}</p>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="demos" className="mt-4 space-y-3">
              {demos.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma solicitação de demonstração ainda.</p>
              )}
              {demos.map((d) => (
                <Card key={d.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">{d.name}</CardTitle>
                      <span className="text-xs text-muted-foreground">{fmt(d.created_at)}</span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{d.email}</span>
                      {d.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{d.phone}</span>}
                      {d.company && <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{d.company}</span>}
                      {d.preferred_date && <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{d.preferred_date}</span>}
                      {d.source && <Badge variant="outline" className="text-xs">{d.source}</Badge>}
                    </div>
                    {d.message && (
                      <p className="inline-flex items-start gap-1 whitespace-pre-wrap text-foreground">
                        <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        {d.message}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        )}
      </main>
      <PortalFooter />
    </div>
  );
};

export default CRMLeads;
