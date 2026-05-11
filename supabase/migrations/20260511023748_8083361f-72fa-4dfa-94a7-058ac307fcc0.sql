-- Create plans table
CREATE TABLE public.plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    price_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0,
    price_yearly NUMERIC(10, 2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create plan_features table
CREATE TABLE public.plan_features (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID REFERENCES public.plans(id) ON DELETE CASCADE,
    feature_key TEXT NOT NULL,
    limit_value JSONB, -- Can store numbers or boolean flags
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(plan_id, feature_key)
);

-- Adjust subscriptions table
ALTER TABLE public.subscriptions 
ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES public.plans(id),
ADD COLUMN IF NOT EXISTS billing_cycle TEXT DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS is_trial BOOLEAN DEFAULT false;

-- Create feature_usage table
CREATE TABLE public.feature_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    feature_key TEXT NOT NULL,
    current_usage INTEGER NOT NULL DEFAULT 0,
    reset_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(company_id, feature_key)
);

-- Create addons table
CREATE TABLE public.addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    price NUMERIC(10, 2) NOT NULL DEFAULT 0,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create company_addons table
CREATE TABLE public.company_addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    addon_id UUID REFERENCES public.addons(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(company_id, addon_id)
);

-- Create billing_events table for audit trail
CREATE TABLE public.billing_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    type TEXT NOT NULL,
    payload JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Plans and Addons are viewable by everyone
CREATE POLICY "Plans are viewable by everyone" ON public.plans FOR SELECT USING (true);
CREATE POLICY "Plan features are viewable by everyone" ON public.plan_features FOR SELECT USING (true);
CREATE POLICY "Addons are viewable by everyone" ON public.addons FOR SELECT USING (true);

-- Company specific tables
CREATE POLICY "Users can view their own company usage" 
ON public.feature_usage FOR SELECT 
USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can view their own company addons" 
ON public.company_addons FOR SELECT 
USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can view their own company billing events" 
ON public.billing_events FOR SELECT 
USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

-- Insert Default Plans
DO $$ 
DECLARE 
    starter_id UUID;
    growth_id UUID;
    enterprise_id UUID;
BEGIN
    -- Starter Plan
    INSERT INTO public.plans (name, slug, price_monthly, description) 
    VALUES ('Starter', 'starter', 197.00, 'Para pequenas empresas e recrutadores solo.')
    RETURNING id INTO starter_id;

    -- Growth Plan
    INSERT INTO public.plans (name, slug, price_monthly, description) 
    VALUES ('Growth', 'growth', 497.00, 'Para empresas em crescimento que precisam de automação.')
    RETURNING id INTO growth_id;

    -- Enterprise Plan
    INSERT INTO public.plans (name, slug, price_monthly, description) 
    VALUES ('Enterprise', 'enterprise', 1497.00, 'Para operações robustas e alta demanda.')
    RETURNING id INTO enterprise_id;

    -- Starter Features
    INSERT INTO public.plan_features (plan_id, feature_key, limit_value) VALUES 
    (starter_id, 'max_jobs', '3'),
    (starter_id, 'max_users', '2'),
    (starter_id, 'max_candidates_month', '100'),
    (starter_id, 'max_ai_analysis', '50'),
    (starter_id, 'max_custom_pipelines', '1'),
    (starter_id, 'ai_analysis', 'true'),
    (starter_id, 'analytics_dashboard', 'true');

    -- Growth Features
    INSERT INTO public.plan_features (plan_id, feature_key, limit_value) VALUES 
    (growth_id, 'max_jobs', '10'),
    (growth_id, 'max_users', '5'),
    (growth_id, 'max_candidates_month', '1000'),
    (growth_id, 'max_ai_analysis', '500'),
    (growth_id, 'max_custom_pipelines', '3'),
    (growth_id, 'ai_analysis', 'true'),
    (growth_id, 'custom_pipeline', 'true'),
    (growth_id, 'whatsapp_ats', 'true'),
    (growth_id, 'analytics_dashboard', 'true'),
    (growth_id, 'advanced_score', 'true');

    -- Enterprise Features
    INSERT INTO public.plan_features (plan_id, feature_key, limit_value) VALUES 
    (enterprise_id, 'max_jobs', '999999'),
    (enterprise_id, 'max_users', '999999'),
    (enterprise_id, 'max_candidates_month', '999999'),
    (enterprise_id, 'max_ai_analysis', '999999'),
    (enterprise_id, 'max_custom_pipelines', '999999'),
    (enterprise_id, 'ai_analysis', 'true'),
    (enterprise_id, 'enterprise_ai', 'true'),
    (enterprise_id, 'custom_pipeline', 'true'),
    (enterprise_id, 'whatsapp_ats', 'true'),
    (enterprise_id, 'analytics_dashboard', 'true'),
    (enterprise_id, 'public_api', 'true'),
    (enterprise_id, 'webhooks', 'true'),
    (enterprise_id, 'advanced_automation', 'true'),
    (enterprise_id, 'advanced_score', 'true'),
    (enterprise_id, 'premium_support', 'true');
END $$;

-- Triggers for updated_at
CREATE TRIGGER update_plans_updated_at BEFORE UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_feature_usage_updated_at BEFORE UPDATE ON public.feature_usage FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Function to increment feature usage
CREATE OR REPLACE FUNCTION public.increment_feature_usage(company_id UUID, feature_key TEXT, increment_val INTEGER DEFAULT 1)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.feature_usage (company_id, feature_key, current_usage, reset_at)
    VALUES (company_id, feature_key, increment_val, (date_trunc('month', now()) + interval '1 month'))
    ON CONFLICT (company_id, feature_key)
    DO UPDATE SET 
        current_usage = public.feature_usage.current_usage + increment_val,
        updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
