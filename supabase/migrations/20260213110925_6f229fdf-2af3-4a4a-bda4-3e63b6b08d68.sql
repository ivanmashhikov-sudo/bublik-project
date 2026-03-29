
-- Couriers table
CREATE TABLE public.couriers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  location_id UUID REFERENCES public.locations(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "couriers_select" ON public.couriers FOR SELECT USING (true);
CREATE POLICY "couriers_insert" ON public.couriers FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "couriers_update" ON public.couriers FOR UPDATE USING (is_admin());
CREATE POLICY "couriers_delete" ON public.couriers FOR DELETE USING (is_admin());

-- Courier assignments table
CREATE TABLE public.courier_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_id UUID NOT NULL REFERENCES public.couriers(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'assigned',
  UNIQUE(order_id)
);

ALTER TABLE public.courier_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ca_select" ON public.courier_assignments FOR SELECT USING (true);
CREATE POLICY "ca_insert" ON public.courier_assignments FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "ca_update" ON public.courier_assignments FOR UPDATE USING (is_admin());
CREATE POLICY "ca_delete" ON public.courier_assignments FOR DELETE USING (is_admin());

-- Enable realtime for assignments
ALTER PUBLICATION supabase_realtime ADD TABLE public.courier_assignments;
