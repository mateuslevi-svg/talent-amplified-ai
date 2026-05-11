-- Add stripe columns to plans
ALTER TABLE public.plans 
ADD COLUMN stripe_price_id TEXT,
ADD COLUMN stripe_product_id TEXT;

-- Update existing plans with stripe IDs from code
UPDATE public.plans SET 
    stripe_price_id = 'price_1THGSRCXR5sNBWQDgEZLjwSw',
    stripe_product_id = 'prod_UFm0X9tBgCZSx6'
WHERE slug = 'starter';

UPDATE public.plans SET 
    stripe_price_id = 'price_1THGSnCXR5sNBWQDczSp2EWJ',
    stripe_product_id = 'prod_UFm0kHXxcxZOtD'
WHERE slug = 'growth';

-- Enterprise usually has no public price_id as it is custom
