
-- 1. Locations table
CREATE TABLE public.locations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  short_name TEXT NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  min_order_amount NUMERIC NOT NULL DEFAULT 1000,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "locations_select" ON public.locations FOR SELECT USING (true);
CREATE POLICY "locations_update" ON public.locations FOR UPDATE USING (is_admin());
CREATE POLICY "locations_insert" ON public.locations FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "locations_delete" ON public.locations FOR DELETE USING (is_admin());

-- Seed two locations
INSERT INTO public.locations (name, address, short_name, sort_order) VALUES
  ('Троицкий', 'Свято-Троицкий бульвар', 'ТРОИЦКИЙ', 0),
  ('50-летия', 'ул. 50-летия Белгородской обл.', '50-ЛЕТИЯ', 1);

-- 2. Menu item availability per location
CREATE TABLE public.menu_item_availability (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  is_available BOOLEAN NOT NULL DEFAULT true,
  UNIQUE(menu_item_id, location_id)
);

ALTER TABLE public.menu_item_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mia_select" ON public.menu_item_availability FOR SELECT USING (true);
CREATE POLICY "mia_update" ON public.menu_item_availability FOR UPDATE USING (is_admin());
CREATE POLICY "mia_insert" ON public.menu_item_availability FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "mia_delete" ON public.menu_item_availability FOR DELETE USING (is_admin());

-- 3. Add pickup_location_id to orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS pickup_location_id UUID REFERENCES public.locations(id);

-- 4. Add delivery settings columns to settings table
ALTER TABLE public.settings 
  ADD COLUMN IF NOT EXISTS free_delivery_threshold NUMERIC NOT NULL DEFAULT 1500,
  ADD COLUMN IF NOT EXISTS city_delivery_fee NUMERIC NOT NULL DEFAULT 200,
  ADD COLUMN IF NOT EXISTS suburb_delivery_fee NUMERIC NOT NULL DEFAULT 500;

-- 5. Enable realtime for orders
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
