import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "./useCompanyId";

export interface PlanFeature {
  feature_key: string;
  limit_value: string | number | boolean;
}

export interface CompanyPlan {
  id: string;
  name: string;
  slug: string;
  features: PlanFeature[];
  subscription: {
    status: string;
    is_trial: boolean;
    trial_ends_at: string | null;
    expires_at: string | null;
  } | null;
  usage: Record<string, number>;
}

export const useCompanyPlan = () => {
  const { data: companyId } = useCompanyId();

  return useQuery({
    queryKey: ["company-plan", companyId],
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      // 1. Get active subscription and plan
      const { data: subscription, error: subError } = await supabase
        .from("subscriptions")
        .select(`
          status,
          is_trial,
          trial_ends_at,
          current_period_end,
          plans (
            id,
            name,
            slug,
            plan_features (
              feature_key,
              limit_value
            )
          )
        `)
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (subError) throw subError;

      // 2. Get feature usage
      const { data: usageData, error: usageError } = await supabase
        .from("feature_usage")
        .select("feature_key, current_usage")
        .eq("company_id", companyId!);

      if (usageError) throw usageError;

      const usage: Record<string, number> = {};
      usageData?.forEach((u) => {
        usage[u.feature_key] = u.current_usage;
      });

      // 3. Fallback to starter plan if no subscription
      if (!subscription || !subscription.plans) {
        const { data: starterPlan } = await supabase
          .from("plans")
          .select(`
            id,
            name,
            slug,
            plan_features (
              feature_key,
              limit_value
            )
          `)
          .eq("slug", "starter")
          .single();

        return {
          id: starterPlan?.id || "",
          name: starterPlan?.name || "Starter",
          slug: starterPlan?.slug || "starter",
          features: (starterPlan?.plan_features || []) as any,
          subscription: null,
          usage,
        } as CompanyPlan;
      }

      const plan = subscription.plans as any;

      return {
        id: plan.id,
        name: plan.name,
        slug: plan.slug,
        features: plan.plan_features as PlanFeature[],
        subscription: {
          status: subscription.status,
          is_trial: subscription.is_trial,
          trial_ends_at: subscription.trial_ends_at,
          expires_at: subscription.current_period_end,
        },
        usage,
      } as CompanyPlan;
    },
  });
};

export const useFeatureFlag = (featureKey: string) => {
  const { data: plan } = useCompanyPlan();
  
  if (!plan) return false;
  
  const feature = plan.features.find(f => f.feature_key === featureKey);
  if (!feature) return false;
  
  return feature.limit_value === "true" || feature.limit_value === true;
};

export const useFeatureLimit = (featureKey: string) => {
  const { data: plan } = useCompanyPlan();
  
  if (!plan) return 0;
  
  const feature = plan.features.find(f => f.feature_key === featureKey);
  if (!feature) return 0;
  
  return parseInt(feature.limit_value as string) || 0;
};
