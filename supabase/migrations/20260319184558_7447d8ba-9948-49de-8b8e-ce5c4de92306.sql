-- Allow super_admin to read all profiles (already covered by existing empresa/admin policy)
-- Allow super_admin to manage user_roles
CREATE POLICY "roles_super_admin_all"
ON public.user_roles
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow super_admin to update any profile (company assignment)
CREATE POLICY "profiles_super_admin_update"
ON public.profiles
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow super_admin to manage companies
CREATE POLICY "companies_super_admin_all"
ON public.companies
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Update has_role function to handle super_admin
-- (already works since it checks user_roles table directly)
