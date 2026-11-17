ALTER FUNCTION public.increment_feature_usage(uuid,text,int4) SET search_path = public;

DROP POLICY IF EXISTS "companies_public_read" ON public.companies;
CREATE POLICY "companies_member_read" ON public.companies FOR SELECT TO authenticated
  USING (id = public.get_user_company_id(auth.uid()));
CREATE POLICY "companies_with_published_jobs_read" ON public.companies FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.jobs j WHERE j.company_id = companies.id AND j.status = 'publicada'));
REVOKE SELECT ON public.companies FROM anon;
GRANT SELECT (id, name, slug, logo_url, website, industry, description, city, state, employee_count, created_at) ON public.companies TO anon;

DROP POLICY IF EXISTS "Anyone can submit a contact message" ON public.contact_messages;
CREATE POLICY "Anyone can submit a contact message" ON public.contact_messages FOR INSERT TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND length(name) BETWEEN 1 AND 200
    AND length(email) BETWEEN 3 AND 255
    AND length(message) BETWEEN 1 AND 5000
  );

DROP POLICY IF EXISTS "Anyone can submit demo requests" ON public.demo_requests;
CREATE POLICY "Anyone can submit demo requests" ON public.demo_requests FOR INSERT TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND length(name) BETWEEN 1 AND 200
    AND length(email) BETWEEN 3 AND 255
    AND (message IS NULL OR length(message) <= 5000)
  );

DROP POLICY IF EXISTS "System can insert chat logs" ON public.support_chat_logs;