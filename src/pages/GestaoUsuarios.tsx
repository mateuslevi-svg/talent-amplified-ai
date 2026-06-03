import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Users, Shield, Building2, Search, Pencil, Save, X, Plus, Trash2, Loader2, KeyRound, MoreVertical } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, AppRole } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  whatsapp: string | null;
  instagram: string | null;
  company_id: string | null;
  created_at: string;
}

interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
}

interface Company {
  id: string;
  name: string;
  slug: string;
}

const ALL_ROLES: AppRole[] = ["super_admin", "admin", "empresa", "candidato"];

const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  admin: "Administrador",
  empresa: "Empresa",
  candidato: "Candidato",
};

const ROLE_COLORS: Record<AppRole, string> = {
  super_admin: "bg-destructive/10 text-destructive border-destructive/20",
  admin: "bg-primary/10 text-primary border-primary/20",
  empresa: "bg-accent/10 text-accent border-accent/20",
  candidato: "bg-muted text-muted-foreground border-border",
};

const PAGES = [
  { key: "dashboard", label: "Dashboard RH", path: "/dashboard" },
  { key: "gestao-vagas", label: "Gestão de Vagas", path: "/gestao-vagas" },
  { key: "ats", label: "Pipeline ATS", path: "/ats" },
  { key: "gestao-usuarios", label: "Gestão de Usuários", path: "/gestao-usuarios" },
];

const GestaoUsuarios = () => {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const [users, setUsers] = useState<(UserProfile & { roles: UserRole[] })[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editingUser, setEditingUser] = useState<(UserProfile & { roles: UserRole[] }) | null>(null);
  const [editRoles, setEditRoles] = useState<AppRole[]>([]);
  const [editCompanyId, setEditCompanyId] = useState<string | null>(null);
  const [editAllowedPages, setEditAllowedPages] = useState<string[]>([]);
  const [editProfile, setEditProfile] = useState<{ full_name: string; phone: string; city: string; whatsapp: string; instagram: string }>({
    full_name: "", phone: "", city: "", whatsapp: "", instagram: "",
  });
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Password reset state
  const [resetPwdDialog, setResetPwdDialog] = useState<{ open: boolean; user: UserProfile | null }>({ open: false, user: null });
  const [newPwd, setNewPwd] = useState("");
  const [resettingPwd, setResettingPwd] = useState(false);

  // Delete user state
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; user: UserProfile | null }>({ open: false, user: null });
  const [deleting, setDeleting] = useState(false);

  // Create user state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRoles, setNewRoles] = useState<AppRole[]>(["candidato"]);
  const [newCompanyId, setNewCompanyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [profilesRes, rolesRes, companiesRes] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, phone, city, whatsapp, instagram, company_id, created_at"),
        supabase.from("user_roles").select("id, user_id, role"),
        supabase.from("companies").select("id, name, slug"),
      ]);

      const profiles = profilesRes.data || [];
      const roles = rolesRes.data || [];
      const comps = companiesRes.data || [];

      const merged = profiles.map((p) => ({
        ...p,
        roles: roles.filter((r) => r.user_id === p.id) as UserRole[],
      }));

      merged.sort((a, b) => (a.full_name || a.email || "").localeCompare(b.full_name || b.email || ""));

      setUsers(merged);
      setCompanies(comps);
    } catch (err) {
      console.error("Error fetching users:", err);
      toast.error("Erro ao carregar usuários");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openEdit = (user: (typeof users)[0]) => {
    setEditingUser(user);
    setEditRoles(user.roles.map((r) => r.role));
    setEditCompanyId(user.company_id);
    setEditAllowedPages(PAGES.map((p) => p.key));
    setEditProfile({
      full_name: user.full_name || "",
      phone: user.phone || "",
      city: user.city || "",
      whatsapp: user.whatsapp || "",
      instagram: user.instagram || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      // 1. Update roles — remove old, add new
      const currentRoles = editingUser.roles.map((r) => r.role);
      const toRemove = currentRoles.filter((r) => !editRoles.includes(r));
      const toAdd = editRoles.filter((r) => !currentRoles.includes(r));

      for (const role of toRemove) {
        const roleRecord = editingUser.roles.find((r) => r.role === role);
        if (roleRecord) {
          await supabase.from("user_roles").delete().eq("id", roleRecord.id);
        }
      }

      for (const role of toAdd) {
        await supabase.from("user_roles").insert({
          user_id: editingUser.id,
          role: role as any,
        });
      }

      // 2. Update profile data (name, phone, city, whatsapp, instagram) via secure edge function
      const profileChanged =
        editProfile.full_name !== (editingUser.full_name || "") ||
        editProfile.phone !== (editingUser.phone || "") ||
        editProfile.city !== (editingUser.city || "") ||
        editProfile.whatsapp !== (editingUser.whatsapp || "") ||
        editProfile.instagram !== (editingUser.instagram || "");

      if (profileChanged) {
        const { data, error } = await supabase.functions.invoke("manage-user", {
          body: {
            action: "update_profile",
            user_id: editingUser.id,
            profile: {
              full_name: editProfile.full_name.trim() || null,
              phone: editProfile.phone.trim() || null,
              city: editProfile.city.trim() || null,
              whatsapp: editProfile.whatsapp.trim() || null,
              instagram: editProfile.instagram.trim() || null,
            },
          },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }

      // 3. Update company assignment
      if (editCompanyId !== editingUser.company_id) {
        await supabase
          .from("profiles")
          .update({ company_id: editCompanyId, updated_at: new Date().toISOString() })
          .eq("id", editingUser.id);
      }

      toast.success("Usuário atualizado com sucesso!");
      setDialogOpen(false);
      await fetchData();
    } catch (err: any) {
      console.error("Error saving user:", err);
      toast.error(err.message || "Erro ao salvar alterações");
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetPwdDialog.user) return;
    if (newPwd.length < 6) {
      toast.error("Senha deve ter ao menos 6 caracteres");
      return;
    }
    setResettingPwd(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-user", {
        body: { action: "reset_password", user_id: resetPwdDialog.user.id, password: newPwd },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Senha redefinida com sucesso!");
      setResetPwdDialog({ open: false, user: null });
      setNewPwd("");
    } catch (err: any) {
      console.error("Reset password error:", err);
      toast.error(err.message || "Erro ao redefinir senha");
    } finally {
      setResettingPwd(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteDialog.user) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-user", {
        body: { action: "delete_user", user_id: deleteDialog.user.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Usuário excluído com sucesso!");
      setDeleteDialog({ open: false, user: null });
      await fetchData();
    } catch (err: any) {
      console.error("Delete user error:", err);
      toast.error(err.message || "Erro ao excluir usuário");
    } finally {
      setDeleting(false);
    }
  };

  const toggleRole = (role: AppRole) => {
    setEditRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const toggleNewRole = (role: AppRole) => {
    setNewRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleCreateUser = async () => {
    if (!newEmail || !newPassword) {
      toast.error("Email e senha são obrigatórios");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres");
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-user", {
        body: {
          email: newEmail.trim(),
          password: newPassword,
          full_name: newFullName.trim() || undefined,
          phone: newPhone.trim() || undefined,
          roles: newRoles,
          company_id: newCompanyId,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Usuário criado com sucesso!");
      setCreateDialogOpen(false);
      setNewEmail("");
      setNewPassword("");
      setNewFullName("");
      setNewPhone("");
      setNewRoles(["candidato"]);
      setNewCompanyId(null);
      await fetchData();
    } catch (err: any) {
      console.error("Error creating user:", err);
      toast.error(err.message || "Erro ao criar usuário");
    } finally {
      setCreating(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const term = search.toLowerCase();
    return (
      (u.full_name || "").toLowerCase().includes(term) ||
      (u.email || "").toLowerCase().includes(term) ||
      (u.city || "").toLowerCase().includes(term)
    );
  });

  const stats = {
    total: users.length,
    superAdmins: users.filter((u) => u.roles.some((r) => r.role === "super_admin")).length,
    admins: users.filter((u) => u.roles.some((r) => r.role === "admin")).length,
    empresas: users.filter((u) => u.roles.some((r) => r.role === "empresa")).length,
    candidatos: users.filter((u) => u.roles.some((r) => r.role === "candidato")).length,
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Apenas Super Administradores podem acessar esta página.
          </p>
          <a href="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
            ← Voltar ao início
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="h-8 w-8 text-primary" />
              <div>
                <h1 className="font-heading text-3xl font-bold text-foreground">Gestão de Usuários</h1>
                <p className="text-sm text-muted-foreground">Gerencie permissões, papéis e empresas dos usuários</p>
              </div>
            </div>
            <Button onClick={() => setCreateDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Usuário
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
            {[
              { label: "Total", value: stats.total, icon: Users },
              { label: "Super Admin", value: stats.superAdmins, icon: Shield },
              { label: "Admin", value: stats.admins, icon: Shield },
              { label: "Empresa", value: stats.empresas, icon: Building2 },
              { label: "Candidato", value: stats.candidatos, icon: Users },
            ].map((s) => (
              <Card key={s.label}>
                <CardContent className="flex items-center gap-3 p-4">
                  <s.icon className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-2xl font-bold text-foreground">{s.value}</p>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Search */}
          <div className="relative mb-6">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, email ou cidade..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Users Table */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Cidade</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Papéis</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((u) => {
                      const company = companies.find((c) => c.id === u.company_id);
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">{u.full_name || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{u.email || "—"}</TableCell>
                          <TableCell className="text-sm">{u.city || "—"}</TableCell>
                          <TableCell>
                            {company ? (
                              <Badge variant="outline" className="text-xs">
                                <Building2 className="mr-1 h-3 w-3" />
                                {company.name}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">Sem empresa</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {u.roles.map((r) => (
                                <Badge
                                  key={r.id}
                                  variant="outline"
                                  className={`text-[10px] ${ROLE_COLORS[r.role] || ""}`}
                                >
                                  {ROLE_LABELS[r.role] || r.role}
                                </Badge>
                              ))}
                              {u.roles.length === 0 && (
                                <span className="text-xs text-muted-foreground">Nenhum</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button size="sm" variant="outline" onClick={() => openEdit(u)}>
                                <Pencil className="mr-1 h-3 w-3" />
                                Editar
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => { setNewPwd(""); setResetPwdDialog({ open: true, user: u }); }}>
                                    <KeyRound className="mr-2 h-4 w-4" />
                                    Redefinir senha
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    disabled={u.id === currentUser?.id}
                                    onClick={() => setDeleteDialog({ open: true, user: u })}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Excluir usuário
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                          Nenhum usuário encontrado.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Editar Usuário
            </DialogTitle>
          </DialogHeader>

          {editingUser && (
            <Tabs defaultValue="profile" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="profile" className="flex-1">Dados</TabsTrigger>
                <TabsTrigger value="roles" className="flex-1">Papéis</TabsTrigger>
                <TabsTrigger value="company" className="flex-1">Empresa</TabsTrigger>
                <TabsTrigger value="pages" className="flex-1">Telas</TabsTrigger>
              </TabsList>

              <div className="mt-4 space-y-2">
                <p className="text-sm font-medium text-foreground">
                  {editingUser.full_name || "Sem nome"}
                </p>
                <p className="text-xs text-muted-foreground">{editingUser.email}</p>
              </div>

              {/* Profile Tab */}
              <TabsContent value="profile" className="mt-4 space-y-3">
                <div className="space-y-2">
                  <Label>Nome completo (Usuário)</Label>
                  <Input
                    value={editProfile.full_name}
                    onChange={(e) => setEditProfile((p) => ({ ...p, full_name: e.target.value }))}
                    placeholder="Nome do usuário"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cidade</Label>
                  <Input
                    value={editProfile.city}
                    onChange={(e) => setEditProfile((p) => ({ ...p, city: e.target.value }))}
                    placeholder="Cidade"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Telefone</Label>
                  <Input
                    value={editProfile.phone}
                    onChange={(e) => setEditProfile((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="(00) 00000-0000"
                  />
                </div>
                <div className="space-y-2">
                  <Label>WhatsApp</Label>
                  <Input
                    value={editProfile.whatsapp}
                    onChange={(e) => setEditProfile((p) => ({ ...p, whatsapp: e.target.value }))}
                    placeholder="(00) 00000-0000"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Instagram</Label>
                  <Input
                    value={editProfile.instagram}
                    onChange={(e) => setEditProfile((p) => ({ ...p, instagram: e.target.value }))}
                    placeholder="@usuario"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  O e-mail não pode ser alterado por aqui.
                </p>
              </TabsContent>


              {/* Roles Tab */}
              <TabsContent value="roles" className="mt-4 space-y-3">
                <p className="text-sm text-muted-foreground">Selecione os papéis do usuário:</p>
                {ALL_ROLES.map((role) => (
                  <div key={role} className="flex items-center gap-3 rounded-lg border p-3">
                    <Checkbox
                      id={`role-${role}`}
                      checked={editRoles.includes(role)}
                      onCheckedChange={() => toggleRole(role)}
                    />
                    <Label htmlFor={`role-${role}`} className="flex-1 cursor-pointer">
                      <span className="font-medium">{ROLE_LABELS[role]}</span>
                      <p className="text-xs text-muted-foreground">
                        {role === "super_admin" && "Acesso total ao sistema, incluindo gestão de usuários"}
                        {role === "admin" && "Acesso administrativo ao painel e configurações"}
                        {role === "empresa" && "Acesso à gestão de vagas e pipeline ATS"}
                        {role === "candidato" && "Acesso ao portal de vagas e candidaturas"}
                      </p>
                    </Label>
                  </div>
                ))}
              </TabsContent>

              {/* Company Tab */}
              <TabsContent value="company" className="mt-4 space-y-3">
                <p className="text-sm text-muted-foreground">Vincule o usuário a uma empresa:</p>
                <Select
                  value={editCompanyId || "none"}
                  onValueChange={(v) => setEditCompanyId(v === "none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem empresa</SelectItem>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TabsContent>

              {/* Pages Tab */}
              <TabsContent value="pages" className="mt-4 space-y-3">
                <p className="text-sm text-muted-foreground">
                  Telas que este usuário pode acessar (baseado nos papéis):
                </p>
                {PAGES.map((page) => {
                  const canAccess =
                    editRoles.includes("super_admin") ||
                    editRoles.includes("admin") ||
                    (page.key !== "gestao-usuarios" && editRoles.includes("empresa"));
                  return (
                    <div
                      key={page.key}
                      className={`flex items-center gap-3 rounded-lg border p-3 ${
                        canAccess ? "border-primary/30 bg-primary/5" : "opacity-50"
                      }`}
                    >
                      <div
                        className={`h-3 w-3 rounded-full ${
                          canAccess ? "bg-green-500" : "bg-muted-foreground/30"
                        }`}
                      />
                      <div>
                        <p className="text-sm font-medium">{page.label}</p>
                        <p className="text-xs text-muted-foreground">{page.path}</p>
                      </div>
                      <Badge variant="outline" className="ml-auto text-[10px]">
                        {canAccess ? "Permitido" : "Bloqueado"}
                      </Badge>
                    </div>
                  );
                })}
                <p className="text-[11px] text-muted-foreground">
                  O acesso às telas é controlado pelos papéis atribuídos ao usuário.
                </p>
              </TabsContent>
            </Tabs>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Salvar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              Criar Novo Usuário
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label>Nome completo</Label>
              <Input placeholder="Nome do usuário" value={newFullName} onChange={(e) => setNewFullName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input type="email" placeholder="email@exemplo.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Senha *</Label>
              <Input type="password" placeholder="Mínimo 6 caracteres" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input placeholder="(00) 00000-0000" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Empresa</Label>
              <Select value={newCompanyId || "none"} onValueChange={(v) => setNewCompanyId(v === "none" ? null : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma empresa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem empresa</SelectItem>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Papéis</Label>
              <div className="space-y-2">
                {ALL_ROLES.map((role) => (
                  <div key={role} className="flex items-center gap-3 rounded-lg border p-3">
                    <Checkbox id={`new-role-${role}`} checked={newRoles.includes(role)} onCheckedChange={() => toggleNewRole(role)} />
                    <Label htmlFor={`new-role-${role}`} className="flex-1 cursor-pointer">
                      <span className="font-medium">{ROLE_LABELS[role]}</span>
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateUser} disabled={creating}>
              {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Criar Usuário
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={resetPwdDialog.open}
        onOpenChange={(o) => { if (!o) { setResetPwdDialog({ open: false, user: null }); setNewPwd(""); } }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Redefinir senha
            </DialogTitle>
          </DialogHeader>
          {resetPwdDialog.user && (
            <div className="space-y-4 mt-2">
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                <p className="font-medium">{resetPwdDialog.user.full_name || "Sem nome"}</p>
                <p className="text-xs text-muted-foreground">{resetPwdDialog.user.email}</p>
              </div>
              <div className="space-y-2">
                <Label>Nova senha</Label>
                <Input
                  type="password"
                  placeholder="Mínimo 6 caracteres"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                />
              </div>
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setResetPwdDialog({ open: false, user: null }); setNewPwd(""); }}>
              Cancelar
            </Button>
            <Button onClick={handleResetPassword} disabled={resettingPwd}>
              {resettingPwd ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
              Redefinir
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete User Confirmation */}
      <AlertDialog
        open={deleteDialog.open}
        onOpenChange={(o) => { if (!o) setDeleteDialog({ open: false, user: null }); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é permanente. Todos os dados de perfil, candidaturas e avaliações de{" "}
              <span className="font-medium text-foreground">
                {deleteDialog.user?.full_name || deleteDialog.user?.email}
              </span>{" "}
              serão removidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDeleteUser(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Excluir definitivamente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GestaoUsuarios;
