
ALTER TABLE public.orders 
  ADD COLUMN assigned_location_id uuid REFERENCES public.locations(id);
