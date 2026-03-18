CREATE POLICY "apps_empresa_delete"
ON public.applications
FOR DELETE
TO authenticated
USING (
  job_id IN (
    SELECT jobs.id FROM jobs WHERE jobs.company_id = get_user_company_id(auth.uid())
  )
);