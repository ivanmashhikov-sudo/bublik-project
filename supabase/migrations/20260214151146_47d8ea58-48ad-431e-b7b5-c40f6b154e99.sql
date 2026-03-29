
-- Add polygon column to delivery_zones for storing zone boundary coordinates
ALTER TABLE public.delivery_zones
ADD COLUMN polygon jsonb DEFAULT NULL;

-- polygon stores array of [lat, lng] coordinate pairs defining the zone boundary
-- Example: [[50.59, 36.58], [50.60, 36.59], [50.58, 36.60], [50.59, 36.58]]
COMMENT ON COLUMN public.delivery_zones.polygon IS 'Array of [lat, lng] coordinate pairs defining zone boundary polygon';
