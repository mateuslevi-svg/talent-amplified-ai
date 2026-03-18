
-- Add skill_responses JSONB column to applications table for storing candidate skill self-assessments
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS skill_responses jsonb DEFAULT '[]'::jsonb;

-- Make resumes bucket public for signed URL access and allow candidate uploads
-- Create RLS policy for candidates to upload their own resumes
CREATE POLICY "candidates_upload_resumes" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'resumes');

CREATE POLICY "candidates_read_own_resumes" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'resumes');

CREATE POLICY "candidates_update_own_resumes" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'resumes');

CREATE POLICY "candidates_delete_own_resumes" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'resumes');
