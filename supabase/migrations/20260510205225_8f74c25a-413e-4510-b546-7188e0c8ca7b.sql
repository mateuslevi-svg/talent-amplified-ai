-- Create recruitment pipeline stages table if not exists
CREATE TABLE IF NOT EXISTS public.pipeline_stages (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'bg-muted-foreground',
    order_index INTEGER NOT NULL DEFAULT 0,
    is_default_initial BOOLEAN NOT NULL DEFAULT false,
    is_final_positive BOOLEAN NOT NULL DEFAULT false,
    is_final_negative BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to avoid errors on retry
DO $$
BEGIN
    DROP POLICY IF EXISTS "Companies can view their own stages" ON public.pipeline_stages;
    DROP POLICY IF EXISTS "Companies can insert their own stages" ON public.pipeline_stages;
    DROP POLICY IF EXISTS "Companies can update their own stages" ON public.pipeline_stages;
    DROP POLICY IF EXISTS "Companies can delete their own stages" ON public.pipeline_stages;
END $$;

-- Create policies for pipeline_stages
CREATE POLICY "Companies can view their own stages"
ON public.pipeline_stages
FOR SELECT
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
    )
);

CREATE POLICY "Companies can insert their own stages"
ON public.pipeline_stages
FOR INSERT
WITH CHECK (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
    )
);

CREATE POLICY "Companies can update their own stages"
ON public.pipeline_stages
FOR UPDATE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
    )
);

CREATE POLICY "Companies can delete their own stages"
ON public.pipeline_stages
FOR DELETE
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
    )
);

-- Add stage_id to applications if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'applications' AND column_name = 'stage_id') THEN
        ALTER TABLE public.applications ADD COLUMN stage_id UUID REFERENCES public.pipeline_stages(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_pipeline_stages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create trigger for timestamp
DROP TRIGGER IF EXISTS update_pipeline_stages_updated_at ON public.pipeline_stages;
CREATE TRIGGER update_pipeline_stages_updated_at
BEFORE UPDATE ON public.pipeline_stages
FOR EACH ROW
EXECUTE FUNCTION public.update_pipeline_stages_updated_at();

-- Function to create default stages for a company
CREATE OR REPLACE FUNCTION public.create_default_pipeline_stages(p_company_id UUID)
RETURNS void AS $$
BEGIN
    INSERT INTO public.pipeline_stages (company_id, name, color, order_index, is_default_initial, is_final_positive, is_final_negative)
    VALUES 
        (p_company_id, 'Candidatura', 'bg-muted-foreground', 0, true, false, false),
        (p_company_id, 'Triagem IA', 'bg-primary', 1, false, false, false),
        (p_company_id, 'Análise RH', 'bg-[hsl(38,92%,50%)]', 2, false, false, false),
        (p_company_id, 'Teste Técnico', 'bg-accent', 3, false, false, false),
        (p_company_id, 'Entrevista', 'bg-[hsl(280,60%,50%)]', 4, false, false, false),
        (p_company_id, 'Proposta', 'bg-[hsl(142,71%,45%)]', 5, false, false, false),
        (p_company_id, 'Contratado', 'bg-[hsl(142,71%,45%)]', 6, false, true, false),
        (p_company_id, 'Reprovado', 'bg-destructive', 7, false, false, true);
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Trigger to create default stages when a company is created
CREATE OR REPLACE FUNCTION public.on_company_created_create_stages()
RETURNS TRIGGER AS $$
BEGIN
    PERFORM public.create_default_pipeline_stages(NEW.id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS on_company_created_create_stages_trigger ON public.companies;
CREATE TRIGGER on_company_created_create_stages_trigger
AFTER INSERT ON public.companies
FOR EACH ROW
EXECUTE FUNCTION public.on_company_created_create_stages();

-- Create audit log table for pipeline changes
CREATE TABLE IF NOT EXISTS public.pipeline_audit_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id),
    company_id UUID NOT NULL REFERENCES public.companies(id),
    action TEXT NOT NULL,
    stage_id UUID,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.pipeline_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their company audit logs"
ON public.pipeline_audit_logs
FOR SELECT
USING (
    company_id IN (
        SELECT company_id FROM public.profiles WHERE id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
    )
);

-- Migration of existing companies: create default stages for them
DO $$
DECLARE
    company_record RECORD;
BEGIN
    FOR company_record IN SELECT id FROM public.companies LOOP
        -- Check if company already has stages to avoid duplicates
        IF NOT EXISTS (SELECT 1 FROM public.pipeline_stages WHERE company_id = company_record.id) THEN
            PERFORM public.create_default_pipeline_stages(company_record.id);
        END IF;
    END LOOP;
END $$;

-- Migration of existing applications: map old text status to new stage_id
DO $$
DECLARE
    company_record RECORD;
    stage_record RECORD;
    status_mapping_candidatura TEXT;
    status_mapping_triagem TEXT;
    status_mapping_analise TEXT;
    status_mapping_teste TEXT;
    status_mapping_entrevista TEXT;
    status_mapping_proposta TEXT;
    status_mapping_contratado TEXT;
    status_mapping_reprovado TEXT;
BEGIN
    status_mapping_candidatura := 'Candidatura';
    status_mapping_triagem := 'Triagem IA';
    status_mapping_analise := 'Análise RH';
    status_mapping_teste := 'Teste Técnico';
    status_mapping_entrevista := 'Entrevista';
    status_mapping_proposta := 'Proposta';
    status_mapping_contratado := 'Contratado';
    status_mapping_reprovado := 'Reprovado';

    FOR company_record IN SELECT id FROM public.companies LOOP
        FOR stage_record IN SELECT id, name FROM public.pipeline_stages WHERE company_id = company_record.id LOOP
            -- Update applications for this company
            UPDATE public.applications a
            SET stage_id = stage_record.id
            FROM public.jobs j
            WHERE a.job_id = j.id 
            AND j.company_id = company_record.id
            AND (
                (a.stage::text = 'candidatura_recebida' AND stage_record.name = status_mapping_candidatura) OR
                (a.stage::text = 'triagem_automatica' AND stage_record.name = status_mapping_triagem) OR
                (a.stage::text = 'analise_rh' AND stage_record.name = status_mapping_analise) OR
                (a.stage::text = 'teste_tecnico' AND stage_record.name = status_mapping_teste) OR
                (a.stage::text = 'entrevista' AND stage_record.name = status_mapping_entrevista) OR
                (a.stage::text = 'proposta' AND stage_record.name = status_mapping_proposta) OR
                (a.stage::text = 'contratado' AND stage_record.name = status_mapping_contratado) OR
                (a.stage::text = 'reprovado' AND stage_record.name = status_mapping_reprovado)
            );
        END LOOP;
    END LOOP;
END $$;
