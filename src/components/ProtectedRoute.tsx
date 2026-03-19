import { Navigate, useLocation } from "react-router-dom";
import { useAuth, AppRole } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Roles allowed to access this route. If empty, any authenticated user can access. */
  allowedRoles?: AppRole[];
}

const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { user, roles, loading, initialized } = useAuth();
  const location = useLocation();

  // Show loading spinner until auth is fully initialized
  if (loading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  // Not authenticated → redirect to login
  if (!user) {
    console.log("[ProtectedRoute] Not authenticated, redirecting to /login from", location.pathname);
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // Check role-based access
  if (allowedRoles && allowedRoles.length > 0) {
    const hasAccess = roles.includes("super_admin") || allowedRoles.some((r) => roles.includes(r));
    if (!hasAccess) {
      console.log("[ProtectedRoute] Access denied for roles", roles, "required", allowedRoles);
      return (
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="text-center">
            <h1 className="font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Você não tem permissão para acessar esta página.
            </p>
            <a href="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              ← Voltar ao início
            </a>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;
