-- Insert missing profile and role for test user
INSERT INTO public.profiles (id, email, full_name, whatsapp, instagram)
VALUES ('92cfe1f5-c70f-499d-81ea-203be132139f', 'teste.auto.2026@gmail.com', 'Teste Automatizado', '11999990001', 'testeauto')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
VALUES ('92cfe1f5-c70f-499d-81ea-203be132139f', 'candidato')
ON CONFLICT (user_id, role) DO NOTHING;