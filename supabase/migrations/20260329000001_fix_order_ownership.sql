-- =====================================================
-- SECURITY FIX: Order Ownership & Access Control
-- =====================================================
-- Run this SQL in Supabase Dashboard → SQL Editor
-- =====================================================

-- =====================================================
-- ISSUE 1: Orders are publicly accessible
-- SOLUTION: Add owner_phone column and restrict access
-- =====================================================

-- 1. Add owner_phone column for order ownership verification
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS owner_phone TEXT;

-- 2. Update existing orders with NULL owner_phone (they were created without verification)
UPDATE public.orders SET owner_phone = customer_phone WHERE owner_phone IS NULL;

-- 3. Drop the insecure public access policy
DROP POLICY IF EXISTS "orders_select_by_id" ON public.orders;

-- 4. Create new secure policy: only order owner (by phone) OR admin can view
-- Users can only see their own orders by matching owner_phone with their session
-- For anonymous users, we need to verify via OTP or use a token

-- Create function to get user's verified phone from session
CREATE OR REPLACE FUNCTION public.get_user_phone()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  -- For authenticated users with phone linked to auth.users
  -- This would need additional table linking auth.users to phone numbers
  SELECT NULL::TEXT;
$$;

-- Policy: Anyone can INSERT orders (this is needed for checkout)
-- Policy: Users can SELECT their own orders (by matching phone in cookie/localStorage)
-- Policy: Admins can SELECT all orders

-- For the current implementation where orders are accessed via URL /order/:id
-- we need a different approach: use a secure token/verification

-- 5. Create a verification tokens table
CREATE TABLE IF NOT EXISTS public.order_access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.order_access_tokens ENABLE ROW LEVEL SECURITY;

-- Only service role can manage tokens
CREATE POLICY "order_tokens_service_role" ON public.order_access_tokens
FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6. Function to generate access token for order
CREATE OR REPLACE FUNCTION public.generate_order_access_token(p_order_id UUID, p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT;
BEGIN
  -- Generate random token
  v_token := encode(gen_random_bytes(32), 'hex');
  
  -- Insert token
  INSERT INTO public.order_access_tokens (order_id, token, phone)
  VALUES (p_order_id, v_token, p_phone)
  ON CONFLICT (order_id) DO UPDATE 
    SET token = EXCLUDED.token, 
        phone = EXCLUDED.phone, 
        expires_at = now() + interval '7 days';
  
  RETURN v_token;
END;
$$;

-- 7. Function to verify order access
CREATE OR REPLACE FUNCTION public.verify_order_access(p_order_id UUID, p_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.order_access_tokens
    WHERE order_id = p_order_id 
      AND token = p_token 
      AND phone = (
        SELECT customer_phone FROM public.orders WHERE id = p_order_id
      )
      AND expires_at > NOW()
  ) INTO v_valid;
  
  RETURN COALESCE(v_valid, FALSE);
END;
$$;

-- 8. Clean up expired tokens (run periodically)
CREATE OR REPLACE FUNCTION public.cleanup_expired_tokens()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.order_access_tokens WHERE expires_at < NOW();
END;
$$;

-- =====================================================
-- ISSUE 2: order_items also publicly accessible
-- =====================================================

DROP POLICY IF EXISTS "order_items_select_by_order" ON public.order_items;
DROP POLICY IF EXISTS "order_items_select" ON public.order_items;

-- Policy: Only admins can select order_items directly
CREATE POLICY "order_items_admin_only" ON public.order_items
FOR SELECT TO authenticated USING (public.is_admin());

-- =====================================================
-- RECOMMENDATIONS AFTER RUNNING THIS SCRIPT:
-- =====================================================

-- 1. Update frontend OrderStatus page to use access token
-- Instead of /order/{id}, use /order/{id}?token={access_token}
-- The token should be stored in localStorage after order creation

-- 2. Modify create-order edge function to:
--    - Generate access token after order creation
--    - Return token along with order_id to frontend
--    - Frontend stores token in localStorage

-- 3. Modify OrderStatus page query:
--    - Read token from localStorage
--    - Pass token as query param or header
--    - Edge function verifies token before returning order

-- =====================================================
-- SIMPLE ALTERNATIVE (if you don't want to change frontend):
-- =====================================================

-- Keep orders public but REMOVE sensitive fields:
-- 1. Don't show customer_name, customer_phone, address in order status page
-- 2. Only show: order_number, status, items, total

-- To implement this, create a view:
CREATE OR REPLACE VIEW public.order_status_public AS
SELECT 
  id,
  order_number,
  status,
  total_amount,
  delivery_type,
  delivery_fee,
  created_at
FROM public.orders;

-- Grant public read access to the view
DROP POLICY IF EXISTS "order_status_public" ON public.order_status_public;
CREATE POLICY "order_status_public" ON public.order_status_public
FOR SELECT USING (true);

-- =====================================================
-- QUICK FIX: Remove sensitive data from public view
-- Run this to implement the simple fix:
-- =====================================================

-- Step 1: Create the view
CREATE OR REPLACE VIEW public.order_status_view AS
SELECT 
  o.id,
  o.order_number,
  o.status,
  o.total_amount,
  o.delivery_type,
  o.delivery_fee,
  o.created_at,
  o.delivery_time,
  o.payment_method,
  o.payment_status,
  CASE WHEN o.delivery_type = 'pickup' THEN l.name ELSE NULL END as pickup_location
FROM public.orders o
LEFT JOIN public.locations l ON o.pickup_location_id = l.id;

-- Step 2: Grant access
DROP POLICY IF EXISTS "order_status_view_all" ON public.order_status_view;
CREATE POLICY "order_status_view_all" ON public.order_status_view
FOR SELECT USING (true);

-- Step 3: Update frontend to use this view (via supabase.rpc or direct query)
