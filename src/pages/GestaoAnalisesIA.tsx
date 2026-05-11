import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Sparkles, RefreshCw, AlertTriangle, CheckCircle2, Clock, PlayCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import { Link } from "react-router-dom";

interface StatsCounts {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  missing: number;
}

interface BatchResult {
  ok: boolean;
  processed: number;
  succeeded: number;
  failed: number;
  results: Array<{ id: string; ok: boolean; status?: number; error?: string }>;
}

const StatCard = ({
  label, value, icon: Icon, tone,
}: { label: string; value: number; icon: any; tone: string }) => (
  <Card className="p-4">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className={`mt-1 font-heading text-3xl font-bold ${tone}`}>{value}</p>
      </div>
      <div className={`flex h-9 w-9 items-center justify-center rounded-lg bg-muted ${tone}`}>
        <Icon className="h-4 w-4" />
      </div>
    </div>
  </Card>
);

const GestaoAnalisesIA = () => {
  const { isSuperAdmin } = useAuth();
  const [running, setRunning] = useState(false);
  const [lastBatch, setLastBatch] = useState<BatchResult | null>(null);
  const [batchSize, setBatchSize] = useState(10);

  const { data: stats, isLoading, refetch } = useQuery({
    queryKey: ["ai-analysis-stats"],
    enabled: isSuperAdmin,
    refetchInterval: 8000,
    queryFn: async (): Promise<StatsCounts> => {
      const { data, error } = await supabase.functions.invoke("reanalyze-pending-applications", {
        body: { action: "stats" },
      });
      if (error) throw error;
      return data?.counts ?? { pending: 0, processing: 0, completed: 0, failed: 0, missing: 0 };
    },
  });

  const runBatch = async () => {
    setRunning(true);
    setLastBatch(null);
    try {
      const { data, error } = await supabase.functions.invoke("reanalyze-pending-applications", {
        body: { action: "process", batch_size: batchSize, delay_ms: 3000, include_failed: true },
      });
      if (error) throw error;
      setLastBatch(data as BatchResult);
      toast.success(`Lote processado: ${data?.succeeded ?? 0}/${data?.processed ?? 0} com sucesso`);
      refetch();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao processar lote");
    } finally {
      setRunning(false);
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

  const totalPending = (stats?.missing ?? 0) + (stats?.pending ?? 0) + (stats?.failed ?? 0);

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h1 className="font-heading text-3xl font-bold text-foreground">Análises IA</h1>
            <p className="text-sm text-muted-foreground">
              Monitoramento e processamento manual de análises de candidatos. O sistema processa automaticamente a cada 5 minutos.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Sem análise" value={stats?.missing ?? 0} icon={Sparkles} tone="text-muted-foreground" />
          <StatCard label="Pendentes" value={stats?.pending ?? 0} icon={Clock} tone="text-amber-600" />
          <StatCard label="Processando" value={stats?.processing ?? 0} icon={Loader2} tone="text-primary" />
          <StatCard label="Concluídas" value={stats?.completed ?? 0} icon={CheckCircle2} tone="text-[hsl(142,71%,45%)]" />
          <StatCard label="Falhas" value={stats?.failed ?? 0} icon={AlertTriangle} tone="text-destructive" />
        </div>

        {/* Batch processor */}
        <Card className="mb-6 p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h2 className="font-heading text-lg font-semibold text-foreground">Processar análises pendentes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Dispara um lote imediato para reprocessar candidaturas com análise faltando, pendente ou falha.
                Total elegível agora: <strong className="text-foreground">{totalPending}</strong>.
              </p>
              <div className="mt-3 flex items-center gap-3">
                <label className="text-xs text-muted-foreground">Tamanho do lote</label>
                <select
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                  disabled={running}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={20}>20</option>
                  <option value={25}>25</option>
                </select>
                <span className="text-xs text-muted-foreground">com 3s de intervalo entre análises</span>
              </div>
            </div>
            <Button onClick={runBatch} disabled={running || totalPending === 0}>
              {running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
              {running ? "Processando..." : "Processar agora"}
            </Button>
          </div>
        </Card>

        {/* Last batch results */}
        {lastBatch && (
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-base font-semibold text-foreground">Resultado do último lote</h3>
              <div className="flex gap-3 text-sm">
                <span className="text-muted-foreground">Total: <strong className="text-foreground">{lastBatch.processed}</strong></span>
                <span className="text-[hsl(142,71%,45%)]">Sucesso: <strong>{lastBatch.succeeded}</strong></span>
                <span className="text-destructive">Falhas: <strong>{lastBatch.failed}</strong></span>
              </div>
            </div>
            {lastBatch.results.length > 0 ? (
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-3">
                {lastBatch.results.map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs">
                    <span className="font-mono text-muted-foreground">{r.id.slice(0, 8)}…</span>
                    <span className={r.ok ? "text-[hsl(142,71%,45%)]" : "text-destructive"}>
                      {r.ok ? "OK" : `Falha (${r.status ?? r.error ?? "?"})`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma candidatura elegível foi encontrada.</p>
            )}
          </Card>
        )}

        <div className="mt-8 rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
          <p><strong className="text-foreground">Como funciona:</strong></p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            <li>Toda candidatura nova dispara automaticamente uma análise IA completa em background.</li>
            <li>Um job automático roda a cada 5 minutos processando candidaturas pendentes em lotes.</li>
            <li>Análises com status <code>processing</code> travadas há mais de 30 minutos são reprocessadas automaticamente.</li>
            <li>O score provisório (baseado em skills/perfil) permanece visível enquanto a análise completa não é concluída.</li>
            <li>Isolamento total por <code>company_id</code> via RLS — empresas não veem dados de outras empresas.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default GestaoAnalisesIA;
