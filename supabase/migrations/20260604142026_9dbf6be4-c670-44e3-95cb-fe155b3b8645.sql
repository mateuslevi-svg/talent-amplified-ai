-- Add slug column if it doesn't exist
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;

-- Function to generate slug
CREATE OR REPLACE FUNCTION public.slugify(title TEXT)
RETURNS TEXT AS $$
DECLARE
  slug TEXT;
BEGIN
  -- Lowercase the title
  slug := lower(title);
  -- Replace special characters with their non-accented equivalents
  slug := translate(slug, 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
  -- Remove non-alphanumeric characters except spaces
  slug := regexp_replace(slug, '[^a-z0-9\s]', '', 'g');
  -- Replace spaces with hyphens
  slug := regexp_replace(slug, '\s+', '-', 'g');
  -- Remove trailing/leading hyphens
  slug := trim(both '-' from slug);
  RETURN slug;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Populate existing slugs
UPDATE public.jobs 
SET slug = public.slugify(title) || '-' || substr(id::text, 1, 8)
WHERE slug IS NULL;

-- Make slug NOT NULL after populating
ALTER TABLE public.jobs ALTER COLUMN slug SET NOT NULL;

-- Trigger function to update slug on insert or title change
CREATE OR REPLACE FUNCTION public.handle_job_slug()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') OR (NEW.title IS DISTINCT FROM OLD.title) THEN
    -- If slug is provided and unique, keep it, otherwise generate from title
    IF NEW.slug IS NULL OR NEW.slug = '' THEN
      NEW.slug := public.slugify(NEW.title) || '-' || substr(NEW.id::text, 1, 8);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS tr_job_slug ON public.jobs;
CREATE TRIGGER tr_job_slug
BEFORE INSERT OR UPDATE ON public.jobs
FOR EACH ROW
EXECUTE FUNCTION public.handle_job_slug();

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON public.jobs TO authenticated;
GRANT SELECT ON public.jobs TO anon;
GRANT ALL ON public.jobs TO service_role;
