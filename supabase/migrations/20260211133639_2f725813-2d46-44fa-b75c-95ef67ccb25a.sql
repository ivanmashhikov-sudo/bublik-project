
-- Fix orders insert policy: change from RESTRICTIVE to PERMISSIVE
DROP POLICY IF EXISTS "orders_insert" ON public.orders;
CREATE POLICY "orders_insert" ON public.orders
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Fix order_items insert policy: change from RESTRICTIVE to PERMISSIVE
DROP POLICY IF EXISTS "order_items_insert" ON public.order_items;
CREATE POLICY "order_items_insert" ON public.order_items
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);
