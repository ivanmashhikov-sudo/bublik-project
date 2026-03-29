
-- 1. Promo codes
CREATE TABLE public.promo_codes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'percent', -- 'percent' or 'fixed'
  discount_value NUMERIC NOT NULL DEFAULT 0,
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_uses INTEGER DEFAULT NULL, -- NULL = unlimited
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "promo_codes_select" ON public.promo_codes FOR SELECT USING (true);
CREATE POLICY "promo_codes_insert" ON public.promo_codes FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "promo_codes_update" ON public.promo_codes FOR UPDATE USING (is_admin());
CREATE POLICY "promo_codes_delete" ON public.promo_codes FOR DELETE USING (is_admin());

-- Add promo_code reference to orders
ALTER TABLE public.orders ADD COLUMN promo_code TEXT DEFAULT NULL;
ALTER TABLE public.orders ADD COLUMN discount_amount NUMERIC NOT NULL DEFAULT 0;

-- Function to validate and apply promo code (callable by anyone)
CREATE OR REPLACE FUNCTION public.validate_promo_code(_code TEXT, _order_amount NUMERIC)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  promo RECORD;
  discount NUMERIC;
BEGIN
  SELECT * INTO promo FROM promo_codes
    WHERE LOWER(code) = LOWER(_code) AND is_active = true;

  IF NOT FOUND THEN
    RETURN json_build_object('valid', false, 'error', 'Промокод не найден');
  END IF;

  IF promo.expires_at IS NOT NULL AND promo.expires_at < now() THEN
    RETURN json_build_object('valid', false, 'error', 'Промокод истёк');
  END IF;

  IF promo.max_uses IS NOT NULL AND promo.used_count >= promo.max_uses THEN
    RETURN json_build_object('valid', false, 'error', 'Промокод использован максимальное число раз');
  END IF;

  IF _order_amount < promo.min_order_amount THEN
    RETURN json_build_object('valid', false, 'error', 'Минимальная сумма заказа для промокода: ' || promo.min_order_amount || ' ₽');
  END IF;

  IF promo.discount_type = 'percent' THEN
    discount := ROUND(_order_amount * promo.discount_value / 100);
  ELSE
    discount := promo.discount_value;
  END IF;

  -- Don't discount more than order amount
  IF discount > _order_amount THEN
    discount := _order_amount;
  END IF;

  RETURN json_build_object(
    'valid', true,
    'discount', discount,
    'discount_type', promo.discount_type,
    'discount_value', promo.discount_value,
    'label', CASE WHEN promo.discount_type = 'percent' THEN promo.discount_value || '%' ELSE promo.discount_value || ' ₽' END
  );
END;
$$;

-- Function to increment used_count (called after order placed)
CREATE OR REPLACE FUNCTION public.use_promo_code(_code TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE promo_codes SET used_count = used_count + 1
    WHERE LOWER(code) = LOWER(_code) AND is_active = true;
END;
$$;

-- 2. Product badges
ALTER TABLE public.menu_items ADD COLUMN badges TEXT[] NOT NULL DEFAULT '{}';

-- 3. Order history lookup function (by phone, no auth needed)
CREATE OR REPLACE FUNCTION public.lookup_orders_by_phone(_phone TEXT)
RETURNS SETOF orders
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT * FROM orders
  WHERE customer_phone = _phone
  ORDER BY created_at DESC
  LIMIT 20;
$$;
