import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Save } from "lucide-react";

interface ManagerAssessmentFormProps {
  participationId: string;
  initialData: any | null;
  onSaved: () => void;
}

const field = (label: string, value: string, onChange: (v: string) => void, placeholder?: string, textarea = true) => (
  <div>
    <Label className="text-sm">{label}</Label>
    {textarea ? (
      <Textarea className="mt-1" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    ) : (
      <Input className="mt-1" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    )}
  </div>
);

const ManagerAssessmentForm = ({ participationId, initialData, onSaved }: ManagerAssessmentFormProps) => {
  const { user } = useAuth();
  const [periodObserved, setPeriodObserved] = useState(initialData?.period_observed || "");
  const [expectedResponsibilities, setExpectedResponsibilities] = useState(initialData?.expected_responsibilities || "");
  const [strengths, setStrengths] = useState(initialData?.strengths || "");
  const [difficulties, setDifficulties] = useState(initialData?.difficulties || "");
  const [concreteExamples, setConcreteExamples] = useState(initialData?.concrete_examples || "");
  const [feedbackGiven, setFeedbackGiven] = useState(initialData?.feedback_given || "");
  const [observedEvolution, setObservedEvolution] = useState(initialData?.observed_evolution || "");
  const [overallRating, setOverallRating] = useState(initialData?.overall_rating != null ? String(initialData.overall_rating) : "");
  const [contextNotes, setContextNotes] = useState(initialData?.context?.notes || "");

  const m = initialData?.metrics?.sdr || {};
  const [leadsWorked, setLeadsWorked] = useState(m.leads_worked != null ? String(m.leads_worked) : "");
  const [meetingsScheduled, setMeetingsScheduled] = useState(m.meetings_scheduled != null ? String(m.meetings_scheduled) : "");
  const [meetingsHeld, setMeetingsHeld] = useState(m.meetings_held != null ? String(m.meetings_held) : "");
  const [meetingsQualified, setMeetingsQualified] = useState(m.meetings_qualified != null ? String(m.meetings_qualified) : "");
  const [attendanceRate, setAttendanceRate] = useState(m.attendance_rate_note || "");
  const [conversionNotes, setConversionNotes] = useState(m.conversion_notes || "");
  const [cadenceAdherence, setCadenceAdherence] = useState(m.cadence_adherence || "");
  const [crmQuality, setCrmQuality] = useState(m.crm_quality || "");
  const [qualificationQuality, setQualificationQuality] = useState(m.qualification_quality || "");
  const [pitchSimulationNotes, setPitchSimulationNotes] = useState(m.pitch_simulation_notes || "");

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const rating = overallRating.trim() === "" ? null : Number(overallRating);
      if (rating !== null && (isNaN(rating) || rating < 0 || rating > 100)) {
        toast.error("A nota geral deve ser um número entre 0 e 100.");
        setSaving(false);
        return;
      }
      const payload = {
        period_observed: periodObserved.trim() || null,
        expected_responsibilities: expectedResponsibilities.trim() || null,
        strengths: strengths.trim() || null,
        difficulties: difficulties.trim() || null,
        concrete_examples: concreteExamples.trim() || null,
        feedback_given: feedbackGiven.trim() || null,
        observed_evolution: observedEvolution.trim() || null,
        overall_rating: rating,
        context: { notes: contextNotes.trim() || null },
        metrics: {
          sdr: {
            leads_worked: leadsWorked.trim() || null,
            meetings_scheduled: meetingsScheduled.trim() || null,
            meetings_held: meetingsHeld.trim() || null,
            meetings_qualified: meetingsQualified.trim() || null,
            attendance_rate_note: attendanceRate.trim() || null,
            conversion_notes: conversionNotes.trim() || null,
            cadence_adherence: cadenceAdherence.trim() || null,
            crm_quality: crmQuality.trim() || null,
            qualification_quality: qualificationQuality.trim() || null,
            pitch_simulation_notes: pitchSimulationNotes.trim() || null,
          },
        },
        recorded_by: user?.id || null,
        recorded_by_name: user?.email || null,
        recorded_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from("team_test_participations" as any)
        .update({ manager_assessment: payload } as any)
        .eq("id", participationId);
      if (error) throw error;
      toast.success("Avaliação do gestor salva.");
      onSaved();
    } catch (err) {
      console.error("save manager assessment failed:", err);
      toast.error("Não foi possível salvar a avaliação do gestor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Esta avaliação é uma fonte identificada (fica registrada com seu usuário e a data). Indicadores e metas devem ser definidos pela empresa — os campos de métricas abaixo são opcionais e específicos para cargos de SDR; deixe em branco o que não se aplicar.
      </p>

      {field("Período observado", periodObserved, setPeriodObserved, "Ex: últimos 60 dias", false)}
      {field("Responsabilidades esperadas no cargo", expectedResponsibilities, setExpectedResponsibilities)}
      {field("Pontos fortes observados", strengths, setStrengths)}
      {field("Dificuldades observadas", difficulties, setDifficulties)}
      {field("Exemplos concretos", concreteExamples, setConcreteExamples)}
      {field("Feedbacks/treinamentos já realizados", feedbackGiven, setFeedbackGiven)}
      {field("Evolução observada", observedEvolution, setObservedEvolution)}

      <div className="rounded-lg border border-border p-3">
        <p className="mb-2 text-sm font-semibold text-foreground">Métricas operacionais (opcional — SDR)</p>
        <div className="grid grid-cols-2 gap-3">
          {field("Leads trabalhados", leadsWorked, setLeadsWorked, "Ex: 120", false)}
          {field("Reuniões agendadas", meetingsScheduled, setMeetingsScheduled, "Ex: 30", false)}
          {field("Reuniões realizadas", meetingsHeld, setMeetingsHeld, "Ex: 22", false)}
          {field("Reuniões qualificadas", meetingsQualified, setMeetingsQualified, "Ex: 10", false)}
        </div>
        {field("Taxa de comparecimento (com denominador)", attendanceRate, setAttendanceRate, "Ex: 22 de 30 agendadas (73%)", false)}
        {field("Conversão entre etapas (com denominadores explícitos)", conversionNotes, setConversionNotes, "Ex: 10 qualificadas de 22 realizadas (45%)")}
        {field("Cumprimento de cadência e follow-up", cadenceAdherence, setCadenceAdherence)}
        {field("Qualidade dos registros no CRM", crmQuality, setCrmQuality)}
        {field("Qualidade da qualificação", qualificationQuality, setQualificationQuality)}
        {field("Avaliação de abordagens/simulações (role-play, ligações)", pitchSimulationNotes, setPitchSimulationNotes)}
      </div>

      {field("Contexto (origem/qualidade dos leads, tempo na função, oportunidades disponíveis)", contextNotes, setContextNotes)}

      <div>
        <Label className="text-sm">Nota geral de desempenho no cargo (0-100, opcional)</Label>
        <p className="mb-1 text-xs text-muted-foreground">Esta nota vira o score C (desempenho no cargo) do consolidado — é o seu julgamento com base nos indicadores e exemplos acima.</p>
        <Input className="mt-1 w-32" type="number" min={0} max={100} value={overallRating} onChange={(e) => setOverallRating(e.target.value)} placeholder="Ex: 35" />
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Salvar avaliação do gestor
        </Button>
      </div>
    </div>
  );
};

export default ManagerAssessmentForm;
