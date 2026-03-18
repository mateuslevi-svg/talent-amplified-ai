import { AlertCircle, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

interface ProfileIncompleteAlertProps {
  missingFields: string[];
  percentage: number;
  onClose: () => void;
  jobId?: string;
}

const ProfileIncompleteAlert = ({ missingFields, percentage, onClose, jobId }: ProfileIncompleteAlertProps) => {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div className="flex-1">
          <p className="font-heading text-sm font-semibold text-foreground">
            Complete seu perfil antes de se candidatar
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Antes de se candidatar, complete seu perfil para que possamos avaliar melhor sua compatibilidade com a vaga.
          </p>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Completude do perfil</span>
          <span className="text-xs font-bold text-foreground">{percentage}%</span>
        </div>
        <Progress value={percentage} className="h-2" />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold text-foreground">Campos pendentes:</p>
        <ul className="space-y-1">
          {missingFields.map((field) => (
            <li key={field} className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" />
              {field}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex gap-2 pt-2">
        <Button variant="outline" size="sm" onClick={onClose}>
          Fechar
        </Button>
        <Link
          to="/meu-perfil"
          state={{
            redirectAfterComplete: jobId ? `/vaga/${jobId}?autoApply=true` : "/",
            fromProfileBlock: true,
          }}
        >
          <Button size="sm" className="gap-1.5">
            Completar perfil
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default ProfileIncompleteAlert;
