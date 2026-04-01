
-- Create invitation status type
CREATE TYPE public.invitation_status AS ENUM ('pending', 'accepted', 'expired', 'cancelled');

-- Create company_invitations table
CREATE TABLE public.company_invitations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  role app_role NOT NULL DEFAULT 'empresa',
  status invitation_status NOT NULL DEFAULT 'pending',
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  invited_by uuid NOT NULL,
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(company_id, email, status)
);

-- Create index on token for fast lookups
CREATE INDEX idx_invitations_token ON public.company_invitations(token);
CREATE INDEX idx_invitations_email ON public.company_invitations(email);

-- Enable RLS
ALTER TABLE public.company_invitations ENABLE ROW LEVEL SECURITY;

-- Company members can read their own company invitations
CREATE POLICY "invitations_company_read" ON public.company_invitations
  FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'));

-- Company members can create invitations for their company
CREATE POLICY "invitations_company_insert" ON public.company_invitations
  FOR INSERT TO authenticated
  WITH CHECK (company_id = get_user_company_id(auth.uid()));

-- Company members can update their own company invitations
CREATE POLICY "invitations_company_update" ON public.company_invitations
  FOR UPDATE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()));

-- Super admins full access
CREATE POLICY "invitations_super_admin_all" ON public.company_invitations
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'));

-- Allow public read by token (for accepting invitations without being logged in)
CREATE POLICY "invitations_public_token_read" ON public.company_invitations
  FOR SELECT TO anon
  USING (true);

-- Function to accept an invitation
CREATE OR REPLACE FUNCTION public.accept_invitation(_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _invitation record;
  _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO _invitation
  FROM public.company_invitations
  WHERE token = _token AND status = 'pending' AND expires_at > now();

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Convite inválido ou expirado');
  END IF;

  -- Link user to company
  UPDATE public.profiles SET company_id = _invitation.company_id WHERE id = _user_id;

  -- Set role
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'candidato';
  INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, _invitation.role)
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Mark invitation as accepted
  UPDATE public.company_invitations SET status = 'accepted', updated_at = now() WHERE id = _invitation.id;

  -- Log
  INSERT INTO public.company_audit_logs (company_id, user_id, action, entity_type, entity_id)
  VALUES (_invitation.company_id, _user_id, 'invitation_accepted', 'invitation', _invitation.id);

  RETURN jsonb_build_object('success', true, 'company_id', _invitation.company_id);
END;
$$;
