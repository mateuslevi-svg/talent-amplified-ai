DROP POLICY IF EXISTS "Plans are viewable by everyone" ON public.plans;
CREATE POLICY "Active plans are viewable by everyone" ON public.plans FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS "Addons are viewable by everyone" ON public.addons;
CREATE POLICY "Active addons are viewable by everyone" ON public.addons FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS "Plan features are viewable by everyone" ON public.plan_features;
CREATE POLICY "Features of active plans are viewable by everyone" ON public.plan_features FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.plans p WHERE p.id = plan_features.plan_id AND p.is_active = true));
CREATE POLICY "Super admins can view all plans" ON public.plans FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Super admins can view all addons" ON public.addons FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Super admins can view all plan features" ON public.plan_features FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));