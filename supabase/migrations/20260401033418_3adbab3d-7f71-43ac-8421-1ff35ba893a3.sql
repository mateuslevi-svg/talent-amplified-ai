
CREATE OR REPLACE FUNCTION public.manage_team_member(
  _target_user_id uuid,
  _action text, -- 'change_role' or 'remove'
  _new_role app_role DEFAULT 'empresa'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _caller_id uuid := auth.uid();
  _caller_company uuid;
  _target_company uuid;
BEGIN
  IF _caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Cannot modify yourself
  IF _caller_id = _target_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Você não pode modificar a si mesmo');
  END IF;

  -- Caller must be admin or super_admin
  IF NOT (has_role(_caller_id, 'admin') OR has_role(_caller_id, 'super_admin')) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permissão negada');
  END IF;

  -- Get companies
  SELECT company_id INTO _caller_company FROM public.profiles WHERE id = _caller_id;
  SELECT company_id INTO _target_company FROM public.profiles WHERE id = _target_user_id;

  IF _caller_company IS NULL OR _target_company IS NULL OR _caller_company != _target_company THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não pertence à sua empresa');
  END IF;

  IF _action = 'change_role' THEN
    -- Only allow empresa or admin roles
    IF _new_role NOT IN ('empresa', 'admin') THEN
      RETURN jsonb_build_object('success', false, 'error', 'Função inválida');
    END IF;

    -- Remove old empresa/admin roles, add new one
    DELETE FROM public.user_roles WHERE user_id = _target_user_id AND role IN ('empresa', 'admin');
    INSERT INTO public.user_roles (user_id, role) VALUES (_target_user_id, _new_role);

    -- Log
    INSERT INTO public.company_audit_logs (company_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (_caller_company, _caller_id, 'member_role_changed', 'user', _target_user_id,
      jsonb_build_object('new_role', _new_role::text));

    RETURN jsonb_build_object('success', true);

  ELSIF _action = 'remove' THEN
    -- Unlink from company
    UPDATE public.profiles SET company_id = NULL WHERE id = _target_user_id;

    -- Remove empresa/admin roles, restore candidato
    DELETE FROM public.user_roles WHERE user_id = _target_user_id AND role IN ('empresa', 'admin');
    INSERT INTO public.user_roles (user_id, role) VALUES (_target_user_id, 'candidato')
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Log
    INSERT INTO public.company_audit_logs (company_id, user_id, action, entity_type, entity_id)
    VALUES (_caller_company, _caller_id, 'member_removed', 'user', _target_user_id);

    RETURN jsonb_build_object('success', true);
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Ação inválida');
  END IF;
END;
$$;
