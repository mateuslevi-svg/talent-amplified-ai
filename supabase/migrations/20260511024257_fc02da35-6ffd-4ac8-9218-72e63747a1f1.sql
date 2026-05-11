-- Update prices and descriptions for Starter
UPDATE public.plans SET 
    price_monthly = 147.00,
    price_yearly = 1411.20, -- 20% discount (147 * 12 * 0.8)
    description = 'Para empresas começando a organizar seu recrutamento.'
WHERE slug = 'starter';

-- Update prices and descriptions for Growth
UPDATE public.plans SET 
    price_monthly = 497.00,
    price_yearly = 4771.20, -- 20% discount (497 * 12 * 0.8)
    description = 'O ATS inteligente para RHs modernos que buscam automação.'
WHERE slug = 'growth';

-- Update prices and descriptions for Enterprise
UPDATE public.plans SET 
    price_monthly = 1497.00,
    price_yearly = 14371.20, -- 20% discount (1497 * 12 * 0.8)
    description = 'IA enterprise para operações de recrutamento escaláveis.'
WHERE slug = 'enterprise';

-- Update limits in plan_features
-- Starter
UPDATE public.plan_features SET limit_value = '3' WHERE feature_key = 'max_jobs' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'starter');
UPDATE public.plan_features SET limit_value = '2' WHERE feature_key = 'max_users' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'starter');
UPDATE public.plan_features SET limit_value = '50' WHERE feature_key = 'max_ai_analysis' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'starter');

-- Growth
UPDATE public.plan_features SET limit_value = '10' WHERE feature_key = 'max_jobs' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'growth');
UPDATE public.plan_features SET limit_value = '5' WHERE feature_key = 'max_users' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'growth');
UPDATE public.plan_features SET limit_value = '500' WHERE feature_key = 'max_ai_analysis' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'growth');

-- Enterprise (Unlimited)
UPDATE public.plan_features SET limit_value = '999999' WHERE feature_key = 'max_jobs' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'enterprise');
UPDATE public.plan_features SET limit_value = '999999' WHERE feature_key = 'max_users' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'enterprise');
UPDATE public.plan_features SET limit_value = '999999' WHERE feature_key = 'max_ai_analysis' AND plan_id IN (SELECT id FROM public.plans WHERE slug = 'enterprise');
