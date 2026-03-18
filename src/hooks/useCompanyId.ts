import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export const useCompanyId = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["company-id", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000, // 5 min
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user!.id)
        .single();
      return data?.company_id || null;
    },
  });
};
