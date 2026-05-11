import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useImpersonation } from "@/contexts/ImpersonationContext";

export const useCompanyId = () => {
  const { user } = useAuth();
  const { impersonation, isImpersonating } = useImpersonation();

  const query = useQuery({
    queryKey: ["company-id", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user!.id)
        .single();
      return data?.company_id || null;
    },
  });

  if (isImpersonating && impersonation) {
    return { ...query, data: impersonation.companyId } as typeof query;
  }
  return query;
};
