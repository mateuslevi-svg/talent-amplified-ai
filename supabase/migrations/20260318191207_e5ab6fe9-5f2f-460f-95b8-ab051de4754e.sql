CREATE POLICY "profiles_own_insert"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (id = auth.uid());