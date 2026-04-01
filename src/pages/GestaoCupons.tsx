import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Ticket, Plus, Search, Loader2, ToggleLeft, ToggleRight,
  Eye, Calendar, Hash, Percent, DollarSign, Clock, Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface Coupon {
  id: string;
  code: string;
  type: string;
  discount_value: number;
  trial_days: number;
  duration_type: string;
  duration_in_months: number | null;
  applicable_plans: string[];
  max_redemptions: number | null;
  current_redemptions: number;
  expires_at: string | null;
  active: boolean;
  stripe_coupon_id: string | null;
  stripe_promotion_code_id: string | null;
  created_at: string;
}

interface Redemption {
  id: string;
  coupon_id: string;
  company_id: string;
  stripe_customer_id: string | null;
  redeemed_at: string;
  status: string;
}

const PLAN_OPTIONS = [
  { value: "starter", label: "Starter" },
  { value: "growth", label: "Growth" },
  { value: "enterprise", label: "Enterprise" },
];

const GestaoCupons = () => {
  const { isSuperAdmin } = useAuth();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "expired">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [showRedemptions, setShowRedemptions] = useState<string | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [saving, setSaving] = useState(false);

  // Create form state
  const [form, setForm] = useState({
    code: "",
    type: "percentage" as string,
    discount_value: 20,
    trial_days: 14,
    duration_type: "once" as string,
    duration_in_months: 3,
    applicable_plans: ["starter", "growth", "enterprise"] as string[],
    max_redemptions: "",
    expires_at: "",
  });

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("coupons")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) setCoupons(data as unknown as Coupon[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isSuperAdmin) fetchCoupons();
  }, [isSuperAdmin, fetchCoupons]);

  const fetchRedemptions = async (couponId: string) => {
    const { data } = await supabase
      .from("coupon_redemptions")
      .select("*")
      .eq("coupon_id", couponId)
      .order("redeemed_at", { ascending: false });

    setRedemptions((data || []) as unknown as Redemption[]);
    setShowRedemptions(couponId);
  };

  const handleCreate = async () => {
    if (!form.code.trim()) {
      toast.error("Informe o código do cupom");
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-coupon", {
        body: {
          action: "create",
          code: form.code,
          type: form.type,
          discount_value: form.type === "trial" ? 0 : form.discount_value,
          trial_days: form.type === "trial" || form.type === "hybrid" ? form.trial_days : 0,
          duration_type: form.duration_type,
          duration_in_months: form.duration_type === "repeating" ? form.duration_in_months : null,
          applicable_plans: form.applicable_plans,
          max_redemptions: form.max_redemptions ? parseInt(form.max_redemptions) : null,
          expires_at: form.expires_at || null,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Cupom criado com sucesso!");
      setShowCreate(false);
      setForm({
        code: "", type: "percentage", discount_value: 20, trial_days: 14,
        duration_type: "once", duration_in_months: 3,
        applicable_plans: ["starter", "growth", "enterprise"],
        max_redemptions: "", expires_at: "",
      });
      fetchCoupons();
    } catch (err: any) {
      toast.error(err.message || "Erro ao criar cupom");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: Coupon) => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-coupon", {
        body: { action: "update", id: coupon.id, active: !coupon.active },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(coupon.active ? "Cupom desativado" : "Cupom ativado");
      fetchCoupons();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const filtered = coupons.filter((c) => {
    if (search && !c.code.toLowerCase().includes(search.toLowerCase())) return false;
    if (filter === "active" && !c.active) return false;
    if (filter === "expired" && (!c.expires_at || new Date(c.expires_at) > new Date())) return false;
    return true;
  });

  const typeLabel = (t: string) => {
    const map: Record<string, string> = { percentage: "Percentual", fixed: "Fixo", trial: "Trial", hybrid: "Híbrido" };
    return map[t] || t;
  };

  const typeIcon = (t: string) => {
    if (t === "percentage") return <Percent className="h-3.5 w-3.5" />;
    if (t === "fixed") return <DollarSign className="h-3.5 w-3.5" />;
    if (t === "trial") return <Clock className="h-3.5 w-3.5" />;
    return <Ticket className="h-3.5 w-3.5" />;
  };

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-20 text-center text-muted-foreground">
          Acesso restrito a super administradores.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-8">
            <div>
              <h1 className="font-heading text-2xl font-bold text-foreground flex items-center gap-2">
                <Ticket className="h-6 w-6 text-primary" />
                Gestão de Cupons
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Crie e gerencie cupons de desconto e trials para empresas.
              </p>
            </div>
            <Button onClick={() => setShowCreate(true)} className="gap-2">
              <Plus className="h-4 w-4" /> Criar cupom
            </Button>
          </div>

          {/* Stats */}
          <div className="grid gap-4 sm:grid-cols-3 mb-8">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold">{coupons.length}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Ativos</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-green-600">{coupons.filter(c => c.active).length}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Usos totais</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-primary">{coupons.reduce((sum, c) => sum + c.current_redemptions, 0)}</p></CardContent>
            </Card>
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center mb-6">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar por código..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={filter} onValueChange={(v: any) => setFilter(v)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="expired">Expirados</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="rounded-xl border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Duração</TableHead>
                    <TableHead>Planos</TableHead>
                    <TableHead>Uso</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                        Nenhum cupom encontrado.
                      </TableCell>
                    </TableRow>
                  ) : filtered.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <code className="rounded bg-muted px-2 py-0.5 text-xs font-bold">{c.code}</code>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="gap-1 text-xs">
                          {typeIcon(c.type)} {typeLabel(c.type)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.type === "percentage" ? `${c.discount_value}%` :
                         c.type === "fixed" ? `R$ ${c.discount_value}` :
                         c.type === "trial" ? `${c.trial_days}d grátis` :
                         `${c.discount_value}% + ${c.trial_days}d`}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.duration_type === "once" ? "1 mês" :
                         c.duration_type === "repeating" ? `${c.duration_in_months}m` : "∞"}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {c.applicable_plans.map(p => (
                            <Badge key={p} variant="secondary" className="text-[10px] px-1.5">{p}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm font-medium">
                          {c.current_redemptions}
                          {c.max_redemptions ? `/${c.max_redemptions}` : ""}
                        </span>
                      </TableCell>
                      <TableCell>
                        {c.active ? (
                          <Badge className="bg-green-100 text-green-700 text-xs">Ativo</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">Inativo</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => fetchRedemptions(c.id)} title="Ver usos">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => toggleActive(c)} title={c.active ? "Desativar" : "Ativar"}>
                            {c.active ? <ToggleRight className="h-4 w-4 text-green-600" /> : <ToggleLeft className="h-4 w-4" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </motion.div>
      </div>

      {/* Create dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ticket className="h-5 w-5 text-primary" /> Criar cupom
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Código</Label>
              <Input
                placeholder="AMPLIFY50"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                maxLength={30}
              />
            </div>

            <div>
              <Label>Tipo</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Desconto percentual (%)</SelectItem>
                  <SelectItem value="fixed">Desconto fixo (R$)</SelectItem>
                  <SelectItem value="trial">Trial gratuito (dias)</SelectItem>
                  <SelectItem value="hybrid">Híbrido (% + trial)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(form.type === "percentage" || form.type === "fixed" || form.type === "hybrid") && (
              <div>
                <Label>{form.type === "fixed" ? "Valor (R$)" : "Desconto (%)"}</Label>
                <Input
                  type="number"
                  min={1}
                  max={form.type === "fixed" ? 10000 : 100}
                  value={form.discount_value}
                  onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })}
                />
              </div>
            )}

            {(form.type === "trial" || form.type === "hybrid") && (
              <div>
                <Label>Dias grátis</Label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={form.trial_days}
                  onChange={(e) => setForm({ ...form, trial_days: Number(e.target.value) })}
                />
              </div>
            )}

            {form.type !== "trial" && (
              <div>
                <Label>Duração do desconto</Label>
                <Select value={form.duration_type} onValueChange={(v) => setForm({ ...form, duration_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="once">Primeiro mês</SelectItem>
                    <SelectItem value="repeating">Múltiplos meses</SelectItem>
                    <SelectItem value="forever">Para sempre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {form.duration_type === "repeating" && form.type !== "trial" && (
              <div>
                <Label>Quantidade de meses</Label>
                <Input
                  type="number"
                  min={1}
                  max={36}
                  value={form.duration_in_months}
                  onChange={(e) => setForm({ ...form, duration_in_months: Number(e.target.value) })}
                />
              </div>
            )}

            <div>
              <Label>Planos aplicáveis</Label>
              <div className="flex gap-4 mt-2">
                {PLAN_OPTIONS.map((p) => (
                  <label key={p.value} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.applicable_plans.includes(p.value)}
                      onCheckedChange={(checked) => {
                        setForm({
                          ...form,
                          applicable_plans: checked
                            ? [...form.applicable_plans, p.value]
                            : form.applicable_plans.filter(x => x !== p.value),
                        });
                      }}
                    />
                    {p.label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <Label>Limite de uso (vazio = ilimitado)</Label>
              <Input
                type="number"
                min={1}
                placeholder="Ilimitado"
                value={form.max_redemptions}
                onChange={(e) => setForm({ ...form, max_redemptions: e.target.value })}
              />
            </div>

            <div>
              <Label>Validade (vazio = sem expiração)</Label>
              <Input
                type="date"
                value={form.expires_at}
                onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Redemptions dialog */}
      <Dialog open={!!showRedemptions} onOpenChange={() => setShowRedemptions(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" /> Usos do cupom
            </DialogTitle>
          </DialogHeader>

          {redemptions.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum uso registrado.</p>
          ) : (
            <div className="rounded-lg border overflow-hidden max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {redemptions.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs font-mono">{r.company_id.slice(0, 8)}...</TableCell>
                      <TableCell className="text-xs">{new Date(r.redeemed_at).toLocaleDateString("pt-BR")}</TableCell>
                      <TableCell>
                        <Badge variant={r.status === "applied" ? "default" : "secondary"} className="text-xs">
                          {r.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GestaoCupons;
