
-- ============ Super admin bypass on tenant-scoped tables ============

-- jobs
DROP POLICY IF EXISTS "jobs_super_admin_all" ON public.jobs;
CREATE POLICY "jobs_super_admin_all" ON public.jobs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- applications
DROP POLICY IF EXISTS "apps_super_admin_all" ON public.applications;
CREATE POLICY "apps_super_admin_all" ON public.applications
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- application_notes
DROP POLICY IF EXISTS "notes_super_admin_all" ON public.application_notes;
CREATE POLICY "notes_super_admin_all" ON public.application_notes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- favorites
DROP POLICY IF EXISTS "favs_super_admin_all" ON public.favorites;
CREATE POLICY "favs_super_admin_all" ON public.favorites
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- talent_tags
DROP POLICY IF EXISTS "tags_super_admin_all" ON public.talent_tags;
CREATE POLICY "tags_super_admin_all" ON public.talent_tags
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- candidate_assessments (read)
DROP POLICY IF EXISTS "assessment_super_admin_read" ON public.candidate_assessments;
CREATE POLICY "assessment_super_admin_read" ON public.candidate_assessments
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

-- public_job_links
DROP POLICY IF EXISTS "public_job_links_super_admin_all" ON public.public_job_links;
CREATE POLICY "public_job_links_super_admin_all" ON public.public_job_links
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- pipeline_audit_logs already supports super_admin via existing SELECT policy.

-- ============ Impersonation audit log ============
CREATE TABLE IF NOT EXISTS public.impersonation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  super_admin_id uuid NOT NULL,
  company_id uuid NOT NULL,
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.impersonation_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "imp_logs_super_admin_all" ON public.impersonation_logs;
CREATE POLICY "imp_logs_super_admin_all" ON public.impersonation_logs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') AND super_admin_id = auth.uid());
