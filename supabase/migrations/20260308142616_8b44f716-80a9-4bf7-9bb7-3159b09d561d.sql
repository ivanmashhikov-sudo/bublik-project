
-- OTP codes table for phone verification
CREATE TABLE public.otp_codes (
  phone text PRIMARY KEY,
  code text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;

-- No direct client access — only edge functions with service role
-- Add policy for service role operations (edge functions use service role key)

-- Allow order select by order_id for order status page (anon users)
CREATE POLICY "orders_select_by_id" ON public.orders
FOR SELECT USING (true);

-- Drop the old admin-only select policy and replace
DROP POLICY IF EXISTS "orders_select" ON public.orders;

-- Allow order_items select for order status page
CREATE POLICY "order_items_select_by_order" ON public.order_items
FOR SELECT USING (true);

DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
