import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck, AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface InstrumentVersion {
  id: string;
  version_number: number;
  status: "draft" | "published" | "archived";
  methodology_notes: string;
  calculation_rule: string;
  created_at: string;
  published_at: string | null;
}

interface InstrumentItem {
  id: string;
  item_code: string;
  dimension: "D" | "I" | "S" | "C";
  order_index: number;
  statement: string;
  is_active: boolean;
}

const DIMENSION_LABEL: Record<string, string> = {
  D: "D — Dominância",
  I: "I — Influência",
  S: "S — Estabilidade",
  C: "C — Conformidade",
};

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  draft: { label: "Rascunho", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" },
  published: { label: "Publicada", className: "bg-[hsl(142,71%,45%)]/10 text-[hsl(142,71%,45%)]" },
  archived: { label: "Arquivada", className: "bg-muted text-muted-foreground" },
};

const GestaoAvaliacaoComportamental = () => {
  const { isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [expandedVersion, setExpandedVersion] = useState<string | null>(null);
  const [versionToPublish, setVersionToPublish] = useState<InstrumentVersion | null>(null);
  const [publishing, setPublishing] = useState(false);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ["behavioral-instrument-versions"],
    enabled: isSuperAdmin,
    queryFn: async () => {
      const { data, error } = await (supabase.from("behavioral_instrument_versions" as any) as any)
        .select("*")
        .order("version_number", { ascending: false });
      if (error) throw error;
      return data as InstrumentVersion[];
    },
  });

  const { data: itemsByVersion } = useQuery({
    queryKey: ["behavioral-instrument-items", expandedVersion],
    enabled: isSuperAdmin && !!expandedVersion,
    queryFn: async () => {
      const { data, error } = await (supabase.from("behavioral_instrument_items" as any) as any)
        .select("*")
        .eq("version_id", expandedVersion)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data || []) as InstrumentItem[];
    },
  });

  const hasPublishedVersion = versions.some((v) => v.status === "published");

  const confirmPublish = async () => {
    if (!versionToPublish) return;
    setPublishing(true);
    try {
      const { error } = await (supabase.from("behavioral_instrument_versions" as any) as any)
        .update({ status: "published" })
        .eq("id", versionToPublish.id);
      if (error) throw error;
      toast.success(`Versão ${versionToPublish.version_number} publicada. Já pode ser habilitada em vagas.`);
      queryClient.invalidateQueries({ queryKey: ["behavioral-instrument-versions"] });
      queryClient.invalidateQueries({ queryKey: ["behavioral-version-published"] });
      setVersionToPublish(null);
    } catch (err: any) {
      toast.error(err.message || "Erro ao publicar versão. Verifique se todas as 4 dimensões têm itens ativos.");
    } finally {
      setPublishing(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">Acesso restrito</h1>
          <p className="mt-2 text-sm text-muted-foreground">Apenas Super Administradores podem acessar esta página.</p>
          <Link to="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Voltar ao início</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8">
          <h1 className="font-heading text-3xl font-bold text-foreground">Avaliação de Perfil Comportamental</h1>
          <p className="text-sm text-muted-foreground">
            Revise e publique versões do instrumento próprio (inspirado em DISC, ainda em desenvolvimento). Uma versão publicada se torna imutável; revisões geram uma nova versão.
          </p>
        </div>

        {!hasPublishedVersion && (
          <div className="mb-6 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Nenhuma versão publicada ainda. Enquanto isso, a opção "Solicitar avaliação comportamental" fica indisponível para todas as vagas.
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-4">
            {versions.map((version) => {
              const badge = STATUS_BADGE[version.status];
              const isExpanded = expandedVersion === version.id;
              return (
                <Card key={version.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-heading text-lg font-bold text-foreground">Versão {version.version_number}</h2>
                        <Badge className={badge.className}>{badge.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Criada em {new Date(version.created_at).toLocaleDateString("pt-BR")}
                        {version.published_at && ` · Publicada em ${new Date(version.published_at).toLocaleDateString("pt-BR")}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setExpandedVersion(isExpanded ? null : version.id)}>
                        <FileText className="mr-1.5 h-3.5 w-3.5" />
                        {isExpanded ? "Ocultar itens" : "Ver itens"}
                      </Button>
                      {version.status === "draft" && (
                        <Button size="sm" onClick={() => setVersionToPublish(version)}>
                          <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                          Publicar versão
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-muted-foreground">{version.methodology_notes}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    <strong className="text-foreground">Cálculo:</strong> {version.calculation_rule}
                  </p>

                  {isExpanded && (
                    <div className="mt-4 space-y-4 border-t border-border pt-4">
                      {(["D", "I", "S", "C"] as const).map((dim) => {
                        const dimItems = (itemsByVersion || []).filter((i) => i.dimension === dim);
                        if (dimItems.length === 0) return null;
                        return (
                          <div key={dim}>
                            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              {DIMENSION_LABEL[dim]} ({dimItems.length} {dimItems.length === 1 ? "item" : "itens"})
                            </p>
                            <ol className="space-y-1">
                              {dimItems.map((item) => (
                                <li key={item.id} className="flex items-start gap-2 rounded-md bg-secondary/40 px-3 py-2 text-sm text-foreground">
                                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{item.item_code}</span>
                                  {item.statement}
                                  {!item.is_active && <Badge variant="outline" className="ml-auto shrink-0 text-[10px]">Inativo</Badge>}
                                </li>
                              ))}
                            </ol>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}

            {versions.length === 0 && (
              <p className="py-12 text-center text-sm text-muted-foreground">Nenhuma versão do instrumento foi criada ainda.</p>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={!!versionToPublish} onOpenChange={(open) => !open && !publishing && setVersionToPublish(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publicar versão {versionToPublish?.version_number}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Após publicada, esta versão (itens, dimensões e regra de cálculo) fica <strong className="text-foreground">imutável</strong>. Qualquer revisão futura precisará ser uma nova versão.
                </p>
                <p>Empresas poderão então habilitar "Solicitar avaliação comportamental" em suas vagas.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publishing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmPublish(); }} disabled={publishing}>
              {publishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Publicar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GestaoAvaliacaoComportamental;
