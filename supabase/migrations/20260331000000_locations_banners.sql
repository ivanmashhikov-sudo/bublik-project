-- =====================================================
-- ENHANCED LOCATIONS WITH SCHEDULE
-- =====================================================

-- 1. Add schedule columns to locations
ALTER TABLE public.locations 
ADD COLUMN IF NOT EXISTS phone_2 TEXT,
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS map_coords TEXT,  -- "50.5878,36.5774"
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Create schedule table for working hours
CREATE TABLE IF NOT EXISTS public.location_schedule (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0 = Sunday, 6 = Saturday
    open_time TIME NOT NULL,
    close_time TIME NOT NULL,
    is_working BOOLEAN DEFAULT true,  -- false = day off
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(location_id, day_of_week)
);

-- 3. Insert default schedule for all locations (08:00-18:00, 7 days)
INSERT INTO public.location_schedule (location_id, day_of_week, open_time, close_time, is_working)
SELECT 
    id,
    day,
    '08:00'::TIME,
    '18:00'::TIME,
    true
FROM public.locations
CROSS JOIN generate_series(0, 6) AS day
ON CONFLICT (location_id, day_of_week) DO NOTHING;

-- 4. Create banners/sliders table
CREATE TABLE IF NOT EXISTS public.banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    subtitle TEXT,
    image_url TEXT NOT NULL,
    link TEXT,
    button_text TEXT,
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    start_date TIMESTAMPTZ,
    end_date TIMESTAMPTZ,
    location_id UUID REFERENCES public.locations(id), -- null = show on all
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Default banner
INSERT INTO public.banners (title, subtitle, image_url, button_text, is_active, sort_order)
SELECT 
    'Добро пожаловать!',
    'Свежая выпечка каждый день',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=1200',
    'Заказать',
    true,
    0
WHERE NOT EXISTS (SELECT 1 FROM public.banners);

-- 5. Create announcements/notifications for customers
CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
    is_active BOOLEAN DEFAULT true,
    show_on_homepage BOOLEAN DEFAULT false,
    start_date TIMESTAMPTZ,
    end_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. RLS policies
ALTER TABLE public.location_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Schedule policies
CREATE POLICY "schedule_select" ON public.location_schedule FOR SELECT USING (true);
CREATE POLICY "schedule_admin_all" ON public.location_schedule FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Banners policies
CREATE POLICY "banners_select" ON public.banners FOR SELECT USING (true);
CREATE POLICY "banners_admin_all" ON public.banners FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Announcements policies
CREATE POLICY "announcements_select" ON public.announcements FOR SELECT USING (true);
CREATE POLICY "announcements_admin_all" ON public.announcements FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 7. Function to check if location is open now
CREATE OR REPLACE FUNCTION public.is_location_open(p_location_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_result BOOLEAN;
BEGIN
    SELECT 
        CASE 
            WHEN NOT s.is_working THEN false
            WHEN CURRENT_TIME < s.open_time THEN false
            WHEN CURRENT_TIME > s.close_time THEN false
            ELSE true
        END
    INTO v_result
    FROM public.location_schedule s
    WHERE s.location_id = p_location_id
      AND s.day_of_week = EXTRACT(DOW FROM NOW())::INTEGER;

    RETURN COALESCE(v_result, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Function to get location schedule
CREATE OR REPLACE FUNCTION public.get_location_schedule(p_location_id UUID)
RETURNS TABLE (
    day_of_week INTEGER,
    day_name TEXT,
    open_time TIME,
    close_time TIME,
    is_working BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.day_of_week,
        CASE s.day_of_week
            WHEN 0 THEN 'Воскресенье'
            WHEN 1 THEN 'Понедельник'
            WHEN 2 THEN 'Вторник'
            WHEN 3 THEN 'Среда'
            WHEN 4 THEN 'Четверг'
            WHEN 5 THEN 'Пятница'
            WHEN 6 THEN 'Суббота'
        END::TEXT,
        s.open_time,
        s.close_time,
        s.is_working
    FROM public.location_schedule s
    WHERE s.location_id = p_location_id
    ORDER BY s.day_of_week;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 9. Function to get active banners
CREATE OR REPLACE FUNCTION public.get_active_banners()
RETURNS TABLE (
    id UUID,
    title TEXT,
    subtitle TEXT,
    image_url TEXT,
    link TEXT,
    button_text TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        b.id,
        b.title,
        b.subtitle,
        b.image_url,
        b.link,
        b.button_text
    FROM public.banners b
    WHERE b.is_active = true
      AND (b.start_date IS NULL OR b.start_date <= NOW())
      AND (b.end_date IS NULL OR b.end_date >= NOW())
    ORDER BY b.sort_order;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Function to get active announcements
CREATE OR REPLACE FUNCTION public.get_active_announcements()
RETURNS TABLE (
    id UUID,
    title TEXT,
    message TEXT,
    type TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        a.id,
        a.title,
        a.message,
        a.type
    FROM public.announcements a
    WHERE a.is_active = true
      AND (a.start_date IS NULL OR a.start_date <= NOW())
      AND (a.end_date IS NULL OR a.end_date >= NOW())
    ORDER BY a.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Update locations trigger for updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER locations_updated_at
    BEFORE UPDATE ON public.locations
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at();

CREATE OR REPLACE TRIGGER schedule_updated_at
    BEFORE UPDATE ON public.location_schedule
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at();

CREATE OR REPLACE TRIGGER banners_updated_at
    BEFORE UPDATE ON public.banners
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at();

-- =====================================================
-- AFTER RUNNING:
-- 1. Go to Admin → Locations to manage points
-- 2. Set working hours for each day
-- 3. Add banners for homepage
-- =====================================================
