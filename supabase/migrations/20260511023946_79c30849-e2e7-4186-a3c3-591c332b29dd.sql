CREATE OR REPLACE FUNCTION public.get_company_feature_limit(p_company_id UUID, p_feature_key TEXT)
RETURNS TEXT AS $$
DECLARE
    v_limit TEXT;
BEGIN
    SELECT pf.limit_value::TEXT INTO v_limit
    FROM public.plan_features pf
    JOIN public.subscriptions s ON s.plan_id = pf.plan_id
    WHERE s.company_id = p_company_id 
      AND s.status IN ('active', 'trialing')
      AND pf.feature_key = p_feature_key
    ORDER BY s.created_at DESC
    LIMIT 1;

    -- If no subscription found, fallback to Starter plan features
    IF v_limit IS NULL THEN
        SELECT pf.limit_value::TEXT INTO v_limit
        FROM public.plan_features pf
        JOIN public.plans p ON p.id = pf.plan_id
        WHERE p.slug = 'starter'
          AND pf.feature_key = p_feature_key;
    END IF;

    RETURN v_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
