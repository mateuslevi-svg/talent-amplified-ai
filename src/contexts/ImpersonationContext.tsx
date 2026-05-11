import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { useAuth } from "./AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

const STORAGE_KEY = "amplify_impersonation_v1";

interface ImpersonationState {
  companyId: string;
  companyName: string;
}

interface ImpersonationContextValue {
  impersonation: ImpersonationState | null;
  isImpersonating: boolean;
  startImpersonation: (companyId: string, companyName: string) => Promise<void>;
  stopImpersonation: () => Promise<void>;
}

const ImpersonationContext = createContext<ImpersonationContextValue>({
  impersonation: null,
  isImpersonating: false,
  startImpersonation: async () => {},
  stopImpersonation: async () => {},
});

export const useImpersonation = () => useContext(ImpersonationContext);

export const ImpersonationProvider = ({ children }: { children: ReactNode }) => {
  const { isSuperAdmin, user } = useAuth();
  const queryClient = useQueryClient();
  const [impersonation, setImpersonation] = useState<ImpersonationState | null>(null);

  // Hydrate from storage (only if super admin)
  useEffect(() => {
    if (!isSuperAdmin) {
      setImpersonation(null);
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setImpersonation(JSON.parse(raw));
    } catch {}
  }, [isSuperAdmin]);

  const startImpersonation = useCallback(async (companyId: string, companyName: string) => {
    if (!isSuperAdmin) return;
    const next = { companyId, companyName };
    setImpersonation(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    // Audit
    try {
      await supabase.from("impersonation_logs").insert({
        super_admin_id: user!.id,
        company_id: companyId,
        action: "enter",
      } as any);
    } catch {}
    // Invalidate cached company-scoped queries
    queryClient.invalidateQueries();
  }, [isSuperAdmin, user, queryClient]);

  const stopImpersonation = useCallback(async () => {
    if (impersonation && user) {
      try {
        await supabase.from("impersonation_logs").insert({
          super_admin_id: user.id,
          company_id: impersonation.companyId,
          action: "exit",
        } as any);
      } catch {}
    }
    setImpersonation(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    queryClient.invalidateQueries();
  }, [impersonation, user, queryClient]);

  return (
    <ImpersonationContext.Provider
      value={{
        impersonation,
        isImpersonating: !!impersonation && isSuperAdmin,
        startImpersonation,
        stopImpersonation,
      }}
    >
      {children}
    </ImpersonationContext.Provider>
  );
};
