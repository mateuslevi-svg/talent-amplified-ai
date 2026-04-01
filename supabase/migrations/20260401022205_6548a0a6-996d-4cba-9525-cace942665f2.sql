
CREATE POLICY "companies_own_update" ON public.companies
  FOR UPDATE TO authenticated
  USING (id = get_user_company_id(auth.uid()))
  WITH CHECK (id = get_user_company_id(auth.uid()));
