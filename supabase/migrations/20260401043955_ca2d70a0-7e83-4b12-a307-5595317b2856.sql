CREATE OR REPLACE FUNCTION public.increment_coupon_redemptions(_coupon_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.coupons
  SET current_redemptions = current_redemptions + 1
  WHERE id = _coupon_id;
END;
$$;