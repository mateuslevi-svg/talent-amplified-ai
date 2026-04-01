import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "./useCompanyId";

export interface CompanyPlan {
  id: string;
  company_id: string;
  plan_name: string;
  max_jobs: number;
  max_candidates_per_job: number;
  max_ai_analyses_per_month: number;
  ai_analyses_used: number;
  is_active: boolean;
}

export const useCompanyPlan = () => {
  const { data: companyId } = useCompanyId();

  return useQuery({
    queryKey: ["company-plan", companyId],
    enabled: !!companyId,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_plans")
        .select("*")
        .eq("company_id", companyId!)
        .single();

      if (error || !data) return null;
      return data as CompanyPlan;
    },
  });
};
