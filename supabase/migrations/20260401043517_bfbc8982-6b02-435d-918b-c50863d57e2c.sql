-- Create coupon type enum
CREATE TYPE public.coupon_type AS ENUM ('percentage', 'fixed', 'trial', 'hybrid');

-- Create coupon duration enum
CREATE TYPE public.coupon_duration AS ENUM ('once', 'repeating', 'forever');

-- Create coupons table
CREATE TABLE public.coupons (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code text NOT NULL UNIQUE,
  type coupon_type NOT NULL DEFAULT 'percentage',
  discount_value numeric DEFAULT 0,
  trial_days integer DEFAULT 0,
  duration_type coupon_duration NOT NULL DEFAULT 'once',
  duration_in_months integer DEFAULT NULL,
  applicable_plans text[] NOT NULL DEFAULT '{starter,growth,enterprise}',
  max_redemptions integer DEFAULT NULL,
  current_redemptions integer NOT NULL DEFAULT 0,
  expires_at timestamp with time zone DEFAULT NULL,
  active boolean NOT NULL DEFAULT true,
  stripe_coupon_id text DEFAULT NULL,
  stripe_promotion_code_id text DEFAULT NULL,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

-- Super admins can do everything
CREATE POLICY "coupons_super_admin_all"
ON public.coupons
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'));

-- Authenticated users can read active coupons (for validation at checkout)
CREATE POLICY "coupons_read_active"
ON public.coupons
FOR SELECT
TO authenticated
USING (active = true);

-- Create coupon_redemptions table
CREATE TABLE public.coupon_redemptions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  stripe_customer_id text DEFAULT NULL,
  stripe_subscription_id text DEFAULT NULL,
  redeemed_at timestamp with time zone NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'applied',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Super admins can manage all redemptions
CREATE POLICY "redemptions_super_admin_all"
ON public.coupon_redemptions
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'));

-- Companies can see their own redemptions
CREATE POLICY "redemptions_own_read"
ON public.coupon_redemptions
FOR SELECT
TO authenticated
USING (company_id = get_user_company_id(auth.uid()));

-- Trigger for updated_at on coupons
CREATE TRIGGER update_coupons_updated_at
BEFORE UPDATE ON public.coupons
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();