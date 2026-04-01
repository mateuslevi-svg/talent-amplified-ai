CREATE POLICY "roles_company_read"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  user_id IN (
    SELECT id FROM public.profiles
    WHERE company_id = get_user_company_id(auth.uid())
  )
);