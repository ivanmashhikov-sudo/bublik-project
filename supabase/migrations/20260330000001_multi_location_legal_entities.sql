-- =====================================================
-- MULTI-LOCATION WITH LEGAL ENTITIES
-- =====================================================
-- Каждая точка = отдельное юрлицо с VTB ЮKassa
-- =====================================================

-- 1. Таблица юрлиц с реквизитами для ВТБ
CREATE TABLE IF NOT EXISTS public.legal_entities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,                    -- "ИП Сидоров" / "ООО Ромашка"
    inn TEXT,                              -- ИНН
    kpp TEXT,                              -- КПП
    address TEXT,                          -- Юр. адрес
    phone TEXT,                            -- Телефон
    email TEXT,
    bank_name TEXT DEFAULT 'ВТБ',
    bank_account TEXT,                     -- Расчётный счёт
    bank_bik TEXT DEFAULT '044030707',     -- БИК ВТБ
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Добавить юрлицо к точкам
ALTER TABLE public.locations 
ADD COLUMN IF NOT EXISTS legal_entity_id UUID REFERENCES public.legal_entities(id);

-- 3. Типы товаров для маршрутизации
CREATE TABLE IF NOT EXISTS public.product_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,             -- "пицца", "шаурма", "бургеры"
    slug TEXT NOT NULL UNIQUE,             -- "pizza", "shawarma", "burgers"
    priority INTEGER DEFAULT 0,            -- Приоритет при выборе точки
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Вставить типы
INSERT INTO public.product_types (name, slug, priority) VALUES
    ('пицца', 'pizza', 10),
    ('шаурма', 'shawarma', 5),
    ('бургеры', 'burgers', 5),
    ('роллы', 'rolls', 5),
    ('салаты', 'salads', 1),
    ('напитки', 'drinks', 0),
    ('выпечка', 'bakery', 0)
ON CONFLICT (name) DO NOTHING;

-- 4. Связь товаров с типами (по названию)
CREATE TABLE IF NOT EXISTS public.menu_item_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE CASCADE,
    product_type_id UUID REFERENCES public.product_types(id) ON DELETE CASCADE,
    UNIQUE(menu_item_id, product_type_id)
);

-- 5. Заполнить связи автоматически (на основе названия)
INSERT INTO public.menu_item_types (menu_item_id, product_type_id)
SELECT 
    mi.id,
    pt.id
FROM public.menu_items mi
CROSS JOIN public.product_types pt
WHERE LOWER(mi.name) LIKE '%' || LOWER(pt.name) || '%'
ON CONFLICT DO NOTHING;

-- 6. Какие типы товаров доступны в каких точках
CREATE TABLE IF NOT EXISTS public.location_product_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID REFERENCES public.locations(id) ON DELETE CASCADE,
    product_type_id UUID REFERENCES public.product_types(id) ON DELETE CASCADE,
    UNIQUE(location_id, product_type_id)
);

-- 7. Добавить поле для VTB ЮKassa к точкам (дополнительно к юрлицу)
ALTER TABLE public.locations 
ADD COLUMN IF NOT EXISTS vtb_shop_id TEXT,
ADD COLUMN IF NOT EXISTS vtb_secret_key TEXT;

-- 8. Добавить связь заказа с юрлицом
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS legal_entity_id UUID REFERENCES public.legal_entities(id),
ADD COLUMN IF NOT EXISTS payment_shop_id TEXT;  -- VTB Shop ID для этой точки

-- 9. RLS policies
ALTER TABLE public.legal_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_product_types ENABLE ROW LEVEL SECURITY;

-- Public read
CREATE POLICY "legal_entities_select" ON public.legal_entities FOR SELECT USING (true);
CREATE POLICY "product_types_select" ON public.product_types FOR SELECT USING (true);
CREATE POLICY "menu_item_types_select" ON public.menu_item_types FOR SELECT USING (true);
CREATE POLICY "location_product_types_select" ON public.location_product_types FOR SELECT USING (true);

-- Admin write
CREATE POLICY "legal_entities_admin" ON public.legal_entities FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "product_types_admin" ON public.product_types FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "location_product_types_admin" ON public.location_product_types FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 10. Пример данных: два юрлица
INSERT INTO public.legal_entities (name, inn, phone, bank_account) VALUES
    ('ИП Петров А.С. (Пиццерия)', '312345678901', '+79001234567', '40802810000000000001'),
    ('ИП Сидоров Б.В. (Шаурма)', '312345678902', '+79001234568', '40802810000000000002')
ON CONFLICT DO NOTHING;

-- 11. Пример: какие типы в каких точках (заполни по своим точкам)
-- Сначала узнай ID точек:
-- SELECT id, name FROM public.locations;

-- INSERT INTO public.location_product_types (location_id, product_type_id)
-- SELECT 'ТВОЙ_ID_ТОЧКИ_1', id FROM public.product_types WHERE slug = 'pizza';

-- INSERT INTO public.location_product_types (location_id, product_type_id)
-- SELECT 'ТВОЙ_ID_ТОЧКИ_2', id FROM public.product_types WHERE slug IN ('shawarma', 'burgers');

-- =====================================================
-- ПОСЛЕ ВЫПОЛНЕНИЯ:
-- 1. Заполни menu_item_types (товары → типы)
-- 2. Заполни location_product_types (точки → типы)
-- 3. Привяжи точки к юрлицам (UPDATE locations SET legal_entity_id = '...')
-- 4. Добавь VTB реквизиты в точки
-- =====================================================
