import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, FilterX } from "lucide-react";
import { Button } from "@/components/ui/button";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const AuditTrail = () => {
  const [jobId, setJobId] = useState<string>("");
  const [candidateId, setCandidateId] = useState<string>("");
  const [step, setStep] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");

  const { data: logs, isLoading, refetch } = useQuery({
    queryKey: ["application-audit-logs", jobId, candidateId, step, status],
    queryFn: async () => {
      let query = supabase
        .from("application_audit_logs" as any)
        .select("*")
        .order("created_at", { ascending: false });

      if (jobId) query = query.eq("job_id", jobId);
      if (candidateId) query = query.eq("candidate_id", candidateId);
      if (step !== "all") query = query.eq("step", step);
      if (status !== "all") query = query.eq("status", status);

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const clearFilters = () => {
    setJobId("");
    setCandidateId("");
    setStep("all");
    setStatus("all");
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "success":
        return <Badge className="bg-green-500/10 text-green-500 hover:bg-green-500/20 border-green-500/20">Sucesso</Badge>;
      case "failed":
        return <Badge variant="destructive">Falha</Badge>;
      case "started":
        return <Badge variant="outline">Iniciado</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container py-8">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Trilha de Auditoria</h1>
            <p className="text-muted-foreground">Monitore as tentativas e falhas de candidaturas em tempo real.</p>
          </div>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="text-sm font-medium">Filtros de Busca</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="ID da Vaga (job_id)"
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                  className="pl-8"
                />
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="ID do Candidato"
                  value={candidateId}
                  onChange={(e) => setCandidateId(e.target.value)}
                  className="pl-8"
                />
              </div>
              <Select value={step} onValueChange={setStep}>
                <SelectTrigger>
                  <SelectValue placeholder="Etapa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  <SelectItem value="resume_skills_completed">Currículo & Skills</SelectItem>
                  <SelectItem value="assessment_completed">Avaliação</SelectItem>
                  <SelectItem value="final_submission">Envio Final</SelectItem>
                  <SelectItem value="submission_process">Processo de Envio</SelectItem>
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  <SelectItem value="success">Sucesso</SelectItem>
                  <SelectItem value="failed">Falha</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={clearFilters} className="flex gap-2">
                <FilterX className="h-4 w-4" />
                Limpar
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Candidato</TableHead>
                <TableHead>Vaga</TableHead>
                <TableHead>Etapa</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Erro / Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Carregando logs...
                    </div>
                  </TableCell>
                </TableRow>
              ) : logs?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
                    Nenhum registro encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                logs?.map((log: any) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {format(new Date(log.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="font-mono text-[10px]">{log.candidate_id}</TableCell>
                    <TableCell className="font-mono text-[10px]">{log.job_id}</TableCell>
                    <TableCell className="text-xs">{log.step}</TableCell>
                    <TableCell>{getStatusBadge(log.status)}</TableCell>
                    <TableCell className="max-w-xs text-xs text-destructive">
                      {log.error_message || "-"}
                      {log.metadata && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {JSON.stringify(log.metadata)}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </main>
      <PortalFooter />
    </div>
  );
};

export default AuditTrail;