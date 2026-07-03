
CREATE POLICY "profiles_super_admin_read" ON public.profiles FOR SELECT USING (has_role(auth.uid(),'super_admin'));
CREATE POLICY "edu_super_admin_read" ON public.candidate_education FOR SELECT USING (has_role(auth.uid(),'super_admin'));
CREATE POLICY "exp_super_admin_read" ON public.candidate_experience FOR SELECT USING (has_role(auth.uid(),'super_admin'));
CREATE POLICY "skills_super_admin_read" ON public.candidate_skills FOR SELECT USING (has_role(auth.uid(),'super_admin'));
CREATE POLICY "langs_super_admin_read" ON public.candidate_languages FOR SELECT USING (has_role(auth.uid(),'super_admin'));
CREATE POLICY "certs_super_admin_read" ON public.candidate_certifications FOR SELECT USING (has_role(auth.uid(),'super_admin'));

-- HR (empresa/admin) also needs to read candidate detail records for applicants to their company's jobs
CREATE POLICY "edu_hr_read" ON public.candidate_education FOR SELECT USING (
  EXISTS (SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
    WHERE a.candidate_id = candidate_education.user_id
    AND j.company_id = (SELECT company_id FROM profiles WHERE id=auth.uid()))
);
CREATE POLICY "exp_hr_read" ON public.candidate_experience FOR SELECT USING (
  EXISTS (SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
    WHERE a.candidate_id = candidate_experience.user_id
    AND j.company_id = (SELECT company_id FROM profiles WHERE id=auth.uid()))
);
CREATE POLICY "skills_hr_read" ON public.candidate_skills FOR SELECT USING (
  EXISTS (SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
    WHERE a.candidate_id = candidate_skills.user_id
    AND j.company_id = (SELECT company_id FROM profiles WHERE id=auth.uid()))
);
CREATE POLICY "langs_hr_read" ON public.candidate_languages FOR SELECT USING (
  EXISTS (SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
    WHERE a.candidate_id = candidate_languages.user_id
    AND j.company_id = (SELECT company_id FROM profiles WHERE id=auth.uid()))
);
CREATE POLICY "certs_hr_read" ON public.candidate_certifications FOR SELECT USING (
  EXISTS (SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
    WHERE a.candidate_id = candidate_certifications.user_id
    AND j.company_id = (SELECT company_id FROM profiles WHERE id=auth.uid()))
);
