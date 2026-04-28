CREATE TABLE public.public_job_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    created_by UUID REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.public_job_links ENABLE ROW LEVEL SECURITY;

-- Policies for companies to manage their links
CREATE POLICY "Companies can view their own public job links"
    ON public.public_job_links FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND profiles.company_id = public_job_links.company_id
    ));

CREATE POLICY "Companies can insert their own public job links"
    ON public.public_job_links FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND profiles.company_id = public_job_links.company_id
    ));

CREATE POLICY "Companies can update their own public job links"
    ON public.public_job_links FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND profiles.company_id = public_job_links.company_id
    ));

CREATE POLICY "Companies can delete their own public job links"
    ON public.public_job_links FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND profiles.company_id = public_job_links.company_id
    ));

-- Public access to read active and non-expired links
CREATE POLICY "Allow public read of active job links"
    ON public.public_job_links FOR SELECT
    USING (is_active AND (expires_at IS NULL OR expires_at > now()));

-- Index for token lookups
CREATE INDEX idx_public_job_links_token ON public.public_job_links(token);