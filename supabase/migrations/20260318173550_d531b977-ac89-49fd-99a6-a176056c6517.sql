CREATE OR REPLACE FUNCTION public.notify_new_application()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _job_title text;
  _company_id uuid;
  _candidate_name text;
  _empresa_user record;
BEGIN
  SELECT j.title, j.company_id INTO _job_title, _company_id
  FROM public.jobs j WHERE j.id = NEW.job_id;

  SELECT COALESCE(p.full_name, p.email, 'Candidato') INTO _candidate_name
  FROM public.profiles p WHERE p.id = NEW.candidate_id;

  IF _candidate_name IS NULL THEN
    _candidate_name := 'Candidato';
  END IF;

  IF _job_title IS NULL THEN
    _job_title := 'Vaga';
  END IF;

  FOR _empresa_user IN
    SELECT p.id FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    WHERE p.company_id = _company_id
    AND ur.role = 'empresa'
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      _empresa_user.id,
      'Nova candidatura recebida',
      _candidate_name || ' se candidatou para: ' || _job_title,
      'application',
      '/ats'
    );
  END LOOP;

  RETURN NEW;
END;
$function$;