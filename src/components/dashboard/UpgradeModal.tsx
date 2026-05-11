import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { ArrowUpCircle, CheckCircle2, Sparkles } from "lucide-react";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  featureName?: string;
}

export const UpgradeModal = ({
  isOpen,
  onClose,
  title = "Limite atingido",
  description = "Você atingiu o limite do seu plano atual. Faça upgrade para continuar escalando seu recrutamento.",
  featureName,
}: UpgradeModalProps) => {
  const navigate = useNavigate();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <ArrowUpCircle className="h-8 w-8 text-primary" />
          </div>
          <DialogTitle className="text-2xl font-bold">{title}</DialogTitle>
          <DialogDescription className="mt-2 text-base">
            {featureName ? (
              <>
                Seu limite de <strong>{featureName}</strong> foi atingido. 
                Libere mais recursos e leve seu RH para o próximo nível.
              </>
            ) : (
              description
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="my-6 space-y-3 rounded-2xl bg-slate-50 p-6 dark:bg-slate-900/50">
          <div className="flex items-center gap-3 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span>Vagas e candidatos ilimitados</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span>Inteligência Artificial avançada</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span>Automações e pipelines personalizados</span>
          </div>
          <div className="flex items-center gap-3 text-sm text-primary font-medium">
            <Sparkles className="h-4 w-4" />
            <span>E muito mais recursos Enterprise</span>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1"
          >
            Agora não
          </Button>
          <Button
            onClick={() => {
              onClose();
              navigate("/planos");
            }}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Ver Planos e Upgrade
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
