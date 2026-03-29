-- =====================================================
-- ENHANCED DELIVERY ZONES
-- =====================================================

-- Add delivery fee and timing fields
ALTER TABLE public.delivery_zones 
ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS min_order_amount NUMERIC(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS estimated_time INTEGER,  -- minutes
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Update comments
COMMENT ON COLUMN public.delivery_zones.delivery_fee IS 'Delivery fee for this zone in rubles';
COMMENT ON COLUMN public.delivery_zones.min_order_amount IS 'Minimum order amount for this zone';
COMMENT ON COLUMN public.delivery_zones.estimated_time IS 'Estimated delivery time in minutes';

-- Create function to get delivery zone by address
CREATE OR REPLACE FUNCTION public.get_delivery_zone_by_address(p_address TEXT)
RETURNS TABLE (
  zone_id UUID,
  zone_name TEXT,
  location_id UUID,
  location_name TEXT,
  delivery_fee NUMERIC,
  min_order_amount NUMERIC,
  estimated_time INTEGER,
  keywords TEXT[]
) AS $$
DECLARE
  v_result RECORD;
BEGIN
  -- Search for matching zone by keywords
  FOR v_result IN
    SELECT 
      dz.id as zone_id,
      dz.zone_name,
      dz.location_id,
      l.name as location_name,
      dz.delivery_fee,
      dz.min_order_amount,
      dz.estimated_time,
      dz.keywords
    FROM public.delivery_zones dz
    JOIN public.locations l ON l.id = dz.location_id
    WHERE dz.is_active = true AND l.is_active = true
    ORDER BY 
      CASE WHEN dz.is_default THEN 1 ELSE 0 END,
      dz.sort_order
  LOOP
    -- Check if any keyword matches the address
    IF p_address ILIKE '%' || v_result.keywords[1] || '%' THEN
      zone_id := v_result.zone_id;
      zone_name := v_result.zone_name;
      location_id := v_result.location_id;
      location_name := v_result.location_name;
      delivery_fee := v_result.delivery_fee;
      min_order_amount := v_result.min_order_amount;
      estimated_time := v_result.estimated_time;
      keywords := v_result.keywords;
      RETURN NEXT;
      RETURN;
    END IF;
  END LOOP;

  -- If no match, return default zone
  SELECT 
    dz.id as zone_id,
    dz.zone_name,
    dz.location_id,
    l.name as location_name,
    dz.delivery_fee,
    dz.min_order_amount,
    dz.estimated_time,
    dz.keywords
  INTO v_result
  FROM public.delivery_zones dz
  JOIN public.locations l ON l.id = dz.location_id
  WHERE dz.is_default = true AND dz.is_active = true AND l.is_active = true
  LIMIT 1;

  IF FOUND THEN
    zone_id := v_result.zone_id;
    zone_name := v_result.zone_name;
    location_id := v_result.location_id;
    location_name := v_result.location_name;
    delivery_fee := v_result.delivery_fee;
    min_order_amount := v_result.min_order_amount;
    estimated_time := v_result.estimated_time;
    keywords := v_result.keywords;
    RETURN NEXT;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to calculate delivery fee
CREATE OR REPLACE FUNCTION public.calculate_delivery_fee(p_address TEXT)
RETURNS TABLE (
  delivery_fee NUMERIC,
  estimated_time INTEGER,
  location_id UUID,
  zone_name TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(dz.delivery_fee, 0),
    COALESCE(dz.estimated_time, 45),
    dz.location_id,
    dz.zone_name
  FROM public.get_delivery_zone_by_address(p_address) dz;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- AFTER RUNNING:
-- 1. Go to Admin → Delivery Zones
-- 2. Create zones with keywords (e.g., "троицк" matches addresses containing "Троицк")
-- 3. Set different delivery fees per zone
-- =====================================================
