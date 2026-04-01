import { ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { AlertTriangle, CreditCard } from "lucide-react";

interface SubscriptionGuardProps {
  children: ReactNode;
  /** If true, shows a banner but still renders children */
  softBlock?: boolean;
}

/**
 * Wraps empresa features. When subscription is delinquent:
 * - softBlock=true: shows warning banner + children
 * - softBlock=false: blocks content entirely
 */
const SubscriptionGuard = ({ children, softBlock = false }: SubscriptionGuardProps) => {
  const { subscription, isEmpresa } = useAuth();

  // Only apply to empresa users
  if (!isEmpresa) return <>{children}</>;

  // Starter (free) always has access
  if (subscription.plan === 'starter') return <>{children}</>;

  // If can_access, allow
  if (subscription.can_access) return <>{children}</>;

  // Delinquent state
  if (softBlock) {
    return (
      <>
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="text-sm font-semibold text-destructive">Assinatura com pendência</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Seu plano está com pagamento pendente. Regularize a assinatura para continuar utilizando os recursos da plataforma.
              </p>
              <Link
                to="/minha-assinatura"
                className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md bg-destructive px-3 text-[11px] font-semibold text-destructive-foreground hover:bg-destructive/90"
              >
                <CreditCard className="h-3 w-3" />
                Regularizar
              </Link>
            </div>
          </div>
        </div>
        {children}
      </>
    );
  }

  // Hard block
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <h2 className="font-heading text-xl font-bold text-foreground">Acesso restrito</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Seu plano está com pendência. Regularize a assinatura para continuar utilizando os recursos da plataforma.
        </p>
        <Link
          to="/minha-assinatura"
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <CreditCard className="h-4 w-4" />
          Gerenciar assinatura
        </Link>
      </div>
    </div>
  );
};

export default SubscriptionGuard;
