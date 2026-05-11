import { useImpersonation } from "@/contexts/ImpersonationContext";
import { Button } from "@/components/ui/button";
import { LogOut, Eye } from "lucide-react";

const ImpersonationBanner = () => {
  const { impersonation, isImpersonating, stopImpersonation } = useImpersonation();
  if (!isImpersonating || !impersonation) return null;
  return (
    <div className="sticky top-0 z-[60] w-full bg-orange-500 text-white shadow-md">
      <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-2 text-sm">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4" />
          <span>
            Modo Super Admin — Visualizando como{" "}
            <strong className="font-semibold">{impersonation.companyName}</strong>
          </span>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="h-7 bg-white text-orange-700 hover:bg-white/90"
          onClick={stopImpersonation}
        >
          <LogOut className="mr-1 h-3.5 w-3.5" />
          Sair da empresa
        </Button>
      </div>
    </div>
  );
};

export default ImpersonationBanner;
