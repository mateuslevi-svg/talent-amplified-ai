-- Drop the existing restrictive read policy
DROP POLICY IF EXISTS resume_read_own ON storage.objects;

-- Create a new, more inclusive read policy for resumes
CREATE POLICY resume_read_policy ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (
      -- 1. Is the owner of the resume (the folder name matches the user ID)
      (storage.foldername(name))[1] = auth.uid()::text
      OR
      -- 2. Is a super admin
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR
      -- 3. Is an admin or empresa role in a company where the candidate has applied
      EXISTS (
        SELECT 1 FROM public.applications a
        JOIN public.jobs j ON a.job_id = j.id
        WHERE a.candidate_id::text = (storage.foldername(name))[1]
          AND j.company_id = public.get_user_company_id(auth.uid())
          AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'empresa'::app_role))
      )
    )
  );

-- Also update delete policy to allow super admins to manage resumes if needed
DROP POLICY IF EXISTS resume_delete_own ON storage.objects;
CREATE POLICY resume_delete_policy ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR
      public.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );
