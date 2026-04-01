import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/hooks/useCompanyId";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Loader2, Send, UserPlus, Copy, X, Clock, CheckCircle2, XCircle, Users, UserMinus, Shield } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { motion } from "framer-motion";

interface Invitation {
  id: string;
  email: string;
  role: string;
  status: string;
  token: string;
  expires_at: string;
  created_at: string;
}

interface TeamMember {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  roles: string[];
}

const statusLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Pendente", variant: "outline" },
  accepted: { label: "Aceito", variant: "default" },
  expired: { label: "Expirado", variant: "secondary" },
  cancelled: { label: "Cancelado", variant: "destructive" },
};

const roleLabels: Record<string, string> = {
  empresa: "Membro",
  admin: "Administrador",
};

const ConvidarMembros = () => {
  const { user } = useAuth();
  const { data: companyId } = useCompanyId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("empresa");
  const [sending, setSending] = useState(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loadingInvitations, setLoadingInvitations] = useState(true);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);

  const fetchInvitations = async () => {
    if (!companyId) return;
    setLoadingInvitations(true);
    const { data, error } = await supabase
      .from("company_invitations")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      setInvitations(data as unknown as Invitation[]);
    }
    setLoadingInvitations(false);
  };

  const fetchMembers = async () => {
    if (!companyId) return;
    setLoadingMembers(true);
    const { data: profilesData } = await supabase
      .from("profiles")
      .select("id, full_name, email, avatar_url")
      .eq("company_id", companyId);

    if (profilesData && profilesData.length > 0) {
      const userIds = profilesData.map((p) => p.id);
      const { data: rolesData } = await supabase
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", userIds);

      const rolesMap: Record<string, string[]> = {};
      rolesData?.forEach((r) => {
        if (!rolesMap[r.user_id]) rolesMap[r.user_id] = [];
        rolesMap[r.user_id].push(r.role);
      });

      setMembers(
        profilesData.map((p) => ({
          ...p,
          roles: rolesMap[p.id] || [],
        }))
      );
    } else {
      setMembers([]);
    }
    setLoadingMembers(false);
  };

  useEffect(() => {
    if (companyId) {
      fetchInvitations();
      fetchMembers();
    }
  }, [companyId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("invite-member", {
        body: { email: email.trim(), role },
      });

      if (error) {
        toast.error(error.message || "Erro ao enviar convite");
      } else if (data?.error) {
        toast.error(data.error);
      } else {
        toast.success(`Convite enviado para ${email}`);
        setEmail("");
        fetchInvitations();
      }
    } catch {
      toast.error("Erro ao enviar convite");
    } finally {
      setSending(false);
    }
  };

  const handleCopyLink = (token: string) => {
    const link = `${window.location.origin}/aceitar-convite?token=${token}`;
    navigator.clipboard.writeText(link);
    toast.success("Link copiado!");
  };

  const handleCancel = async (id: string) => {
    const { error } = await supabase
      .from("company_invitations")
      .update({ status: "cancelled" as any, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      toast.error("Erro ao cancelar convite");
    } else {
      toast.success("Convite cancelado");
      fetchInvitations();
    }
  };

  const handleChangeRole = async (memberId: string, newRole: string) => {
    const { data, error } = await supabase.rpc("manage_team_member", {
      _target_user_id: memberId,
      _action: "change_role",
      _new_role: newRole as any,
    });

    if (error) {
      toast.error(error.message || "Erro ao alterar função");
    } else if (data && !(data as any).success) {
      toast.error((data as any).error || "Erro ao alterar função");
    } else {
      toast.success("Função alterada com sucesso");
      fetchMembers();
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    const { data, error } = await supabase.rpc("manage_team_member", {
      _target_user_id: memberId,
      _action: "remove",
    });

    if (error) {
      toast.error(error.message || "Erro ao remover membro");
    } else if (data && !(data as any).success) {
      toast.error((data as any).error || "Erro ao remover membro");
    } else {
      toast.success("Membro removido da empresa");
      fetchMembers();
    }
  };

  const StatusIcon = ({ status }: { status: string }) => {
    switch (status) {
      case "pending": return <Clock className="h-4 w-4 text-amber-500" />;
      case "accepted": return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      case "expired":
      case "cancelled": return <XCircle className="h-4 w-4 text-muted-foreground" />;
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container max-w-4xl py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8">
            <h1 className="font-heading text-2xl font-bold text-foreground flex items-center gap-2">
              <UserPlus className="h-6 w-6 text-primary" />
              Convidar Membros
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Convide membros da sua equipe para gerenciar vagas e candidatos
            </p>
          </div>

          {/* Invite Form */}
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="text-lg">Novo Convite</CardTitle>
              <CardDescription>
                O convidado receberá um email para criar sua conta ou acessar a plataforma
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="colaborador@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="w-full sm:w-48 space-y-2">
                  <Label>Função</Label>
                  <Select value={role} onValueChange={setRole}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="empresa">Membro (RH)</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" disabled={sending} className="sm:w-auto">
                  {sending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  Enviar Convite
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Team Members */}
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Membros da Equipe
              </CardTitle>
              <CardDescription>
                Usuários vinculados à sua empresa
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingMembers ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : members.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum membro encontrado
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Função</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {members.map((member) => {
                        const isSelf = member.id === user?.id;
                        const currentRole = member.roles.includes("admin") ? "admin" : "empresa";
                        return (
                          <TableRow key={member.id}>
                            <TableCell className="font-medium">
                              {member.full_name || "—"}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {member.email || "—"}
                            </TableCell>
                            <TableCell>
                              {isSelf ? (
                                <Badge variant={currentRole === "admin" ? "default" : "secondary"}>
                                  {roleLabels[currentRole] || currentRole}
                                </Badge>
                              ) : (
                                <Select
                                  value={currentRole}
                                  onValueChange={(val) => handleChangeRole(member.id, val)}
                                >
                                  <SelectTrigger className="w-40 h-8">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="empresa">Membro (RH)</SelectItem>
                                    <SelectItem value="admin">Administrador</SelectItem>
                                  </SelectContent>
                                </Select>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {!isSelf && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="sm" title="Remover membro">
                                      <UserMinus className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Remover membro</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Tem certeza que deseja remover <strong>{member.full_name || member.email}</strong> da empresa? O usuário será desvinculado e voltará ao papel de candidato.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => handleRemoveMember(member.id)}
                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                      >
                                        Remover
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Invitations List */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Convites Enviados</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingInvitations ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : invitations.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum convite enviado ainda
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Função</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invitations.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-medium">{inv.email}</TableCell>
                          <TableCell>{roleLabels[inv.role] || inv.role}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <StatusIcon status={inv.status} />
                              <Badge variant={statusLabels[inv.status]?.variant || "outline"}>
                                {statusLabels[inv.status]?.label || inv.status}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {new Date(inv.created_at).toLocaleDateString("pt-BR")}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {inv.status === "pending" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleCopyLink(inv.token)}
                                    title="Copiar link do convite"
                                  >
                                    <Copy className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleCancel(inv.id)}
                                    title="Cancelar convite"
                                  >
                                    <X className="h-4 w-4 text-destructive" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default ConvidarMembros;
