
-- Delivery zones: map street keywords to locations for geo-routing
CREATE TABLE public.delivery_zones (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  zone_name TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "delivery_zones_select" ON public.delivery_zones FOR SELECT USING (true);
CREATE POLICY "delivery_zones_insert" ON public.delivery_zones FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "delivery_zones_update" ON public.delivery_zones FOR UPDATE USING (is_admin());
CREATE POLICY "delivery_zones_delete" ON public.delivery_zones FOR DELETE USING (is_admin());
