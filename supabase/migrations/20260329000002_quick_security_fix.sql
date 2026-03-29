-- =====================================================
-- QUICK SECURITY FIX: Remove sensitive order data from public access
-- =====================================================
-- Run this for a quick fix without changing frontend logic
-- =====================================================

-- 1. Create public view without sensitive data
CREATE OR REPLACE VIEW public.order_status_public AS
SELECT 
  id,
  order_number,
  status,
  total_amount,
  delivery_type,
  delivery_fee,
  created_at,
  delivery_time,
  payment_method,
  payment_status
FROM public.orders;

-- 2. Policy for public view
DROP POLICY IF EXISTS "order_status_public" ON public.order_status_public;
CREATE POLICY "order_status_public" ON public.order_status_public
FOR SELECT USING (true);

-- 3. Remove the insecure policy
DROP POLICY IF EXISTS "orders_select_by_id" ON public.orders;

-- 4. Restrict direct order access - only admin can see full orders
DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_admin_only" ON public.orders
FOR SELECT TO authenticated USING (public.is_admin());

-- 5. For OrderStatus page - create a function that returns limited data
CREATE OR REPLACE FUNCTION public.get_order_status(p_order_id UUID)
RETURNS TABLE (
  id UUID,
  order_number INTEGER,
  status TEXT,
  total_amount NUMERIC,
  delivery_type TEXT,
  delivery_fee NUMERIC,
  created_at TIMESTAMPTZ,
  delivery_time TEXT,
  payment_method TEXT,
  payment_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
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
    o.payment_status
  FROM public.orders o
  WHERE o.id = p_order_id;
END;
$$;

-- =====================================================
-- AFTER RUNNING THIS:
-- 1. Update OrderStatus.tsx to use the view or RPC function
-- 2. Order items should also be restricted (see below)
-- =====================================================

-- Order items: restrict to admin only
DROP POLICY IF EXISTS "order_items_select_by_order" ON public.order_items;
DROP POLICY IF EXISTS "order_items_select" ON public.order_items;

CREATE POLICY "order_items_admin_only_select" ON public.order_items
FOR SELECT TO authenticated USING (public.is_admin());

-- =====================================================
-- FRONTEND CHANGES NEEDED:
-- =====================================================

-- In OrderStatus.tsx, change the query to use the public view:

-- OLD (insecure):
-- supabase.from("orders").select("*").eq("id", id)

-- NEW (secure):
-- supabase.rpc("get_order_status", { p_order_id: id })

-- For order items, don't show them on the public status page,
-- or create a similar RPC function
