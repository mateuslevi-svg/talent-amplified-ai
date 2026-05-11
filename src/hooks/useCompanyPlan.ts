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
    current_period_end: string | null;
    billing_cycle: 'monthly' | 'yearly';
  } | null;
  usage: Record<string, number>;
  // Virtual properties for backward compatibility
  max_jobs: number;
  max_candidates_per_job: number;
  max_ai_analyses_per_month: number;
  ai_analyses_used: number;
  plan_name: string;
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
          billing_cycle,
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

      // 3. Get plan data (either from sub or fallback to starter)
      let plan: any;
      let subInfo: any = null;

      if (subscription && subscription.plans) {
        plan = subscription.plans;
        subInfo = {
          status: subscription.status,
          is_trial: subscription.is_trial,
          trial_ends_at: subscription.trial_ends_at,
          current_period_end: subscription.current_period_end,
          billing_cycle: subscription.billing_cycle || 'monthly',
        };
      } else {
        // Fallback: use plan_code from companies table as source of truth
        const { data: company } = await supabase
          .from("companies")
          .select("plan_code, subscription_status, trial_ends_at, current_period_end")
          .eq("id", companyId!)
          .maybeSingle();

        const fallbackSlug = company?.plan_code || "starter";

        const { data: fallbackPlan } = await supabase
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
          .eq("slug", fallbackSlug)
          .maybeSingle();

        plan = fallbackPlan;

        if (company) {
          subInfo = {
            status: company.subscription_status || 'active',
            is_trial: company.subscription_status === 'trialing',
            trial_ends_at: company.trial_ends_at,
            current_period_end: company.current_period_end,
            billing_cycle: 'monthly',
          };
        }
      }

      if (!plan) return null;

      const features = plan.plan_features as PlanFeature[];
      const getLimit = (key: string) => {
        const f = features.find(feat => feat.feature_key === key);
        return f ? parseInt(f.limit_value as string) : 0;
      };

      return {
        id: plan.id,
        name: plan.name,
        slug: plan.slug,
        features,
        subscription: subInfo,
        usage,
        // Virtuals
        max_jobs: getLimit("max_jobs") || (plan.slug === 'starter' ? 3 : (plan.slug === 'growth' ? 10 : 999999)),
        max_candidates_per_job: 99999, // Generalizing this to candidates/month mostly
        max_ai_analyses_per_month: getLimit("max_ai_analysis") || (plan.slug === 'starter' ? 50 : (plan.slug === 'growth' ? 500 : 999999)),
        ai_analyses_used: usage["max_ai_analysis"] || 0,

        plan_name: plan.name,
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
