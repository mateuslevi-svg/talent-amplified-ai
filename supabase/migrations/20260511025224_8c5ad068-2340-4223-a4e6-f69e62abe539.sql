-- Update base prices
UPDATE public.plans SET price_monthly = 147.00, price_yearly = 1411.20 WHERE slug = 'starter';
UPDATE public.plans SET price_monthly = 497.00, price_yearly = 4771.20 WHERE slug = 'growth';
UPDATE public.plans SET price_monthly = 1497.00, price_yearly = 14371.20 WHERE slug = 'enterprise';

-- Starter features
DELETE FROM public.plan_features WHERE plan_id IN (SELECT id FROM public.plans WHERE slug = 'starter');
INSERT INTO public.plan_features (plan_id, feature_key, limit_value) 
SELECT id, 'max_jobs', '"3"'::jsonb FROM public.plans WHERE slug = 'starter' UNION ALL
SELECT id, 'max_users', '"2"'::jsonb FROM public.plans WHERE slug = 'starter' UNION ALL
SELECT id, 'max_ai_analysis', '"50"'::jsonb FROM public.plans WHERE slug = 'starter' UNION ALL
SELECT id, 'ai_analysis', '"true"'::jsonb FROM public.plans WHERE slug = 'starter' UNION ALL
SELECT id, 'analytics_dashboard', '"true"'::jsonb FROM public.plans WHERE slug = 'starter';

-- Growth features
DELETE FROM public.plan_features WHERE plan_id IN (SELECT id FROM public.plans WHERE slug = 'growth');
INSERT INTO public.plan_features (plan_id, feature_key, limit_value) 
SELECT id, 'max_jobs', '"10"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'max_users', '"5"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'max_ai_analysis', '"500"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'ai_analysis', '"true"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'custom_pipeline', '"true"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'whatsapp_ats', '"true"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'analytics_dashboard', '"true"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'advanced_score', '"true"'::jsonb FROM public.plans WHERE slug = 'growth' UNION ALL
SELECT id, 'advanced_automation', '"true"'::jsonb FROM public.plans WHERE slug = 'growth';

-- Enterprise features
DELETE FROM public.plan_features WHERE plan_id IN (SELECT id FROM public.plans WHERE slug = 'enterprise');
INSERT INTO public.plan_features (plan_id, feature_key, limit_value) 
SELECT id, 'max_jobs', '"999999"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'max_users', '"999999"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'max_ai_analysis', '"999999"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'ai_analysis', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'enterprise_ai', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'custom_pipeline', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'whatsapp_ats', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'analytics_dashboard', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'public_api', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'webhooks', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'advanced_automation', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'advanced_score', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise' UNION ALL
SELECT id, 'premium_support', '"true"'::jsonb FROM public.plans WHERE slug = 'enterprise';
