-- =====================================================
-- INVENTORY MANAGEMENT
-- =====================================================

-- 1. Categories for inventory items
CREATE TABLE IF NOT EXISTS public.inventory_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Inventory items (ingredients/products)
CREATE TABLE IF NOT EXISTS public.inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID REFERENCES public.inventory_categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'шт',  -- шт, кг, л, уп
    current_stock NUMERIC(10,2) DEFAULT 0,
    min_stock NUMERIC(10,2) DEFAULT 0,  -- alert when below this
    cost_per_unit NUMERIC(10,2) DEFAULT 0,
    supplier TEXT,
    is_active BOOLEAN DEFAULT true,
    last_restocked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Stock movements (in/out)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out', 'adjustment')),
    quantity NUMERIC(10,2) NOT NULL,
    reason TEXT,
    reference_order_id UUID,
    admin_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Product ingredients (linking menu items to inventory)
CREATE TABLE IF NOT EXISTS public.product_ingredients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES public.menu_items(id) ON DELETE CASCADE,
    ingredient_id UUID REFERENCES public.inventory_items(id) ON DELETE CASCADE,
    quantity_per_unit NUMERIC(10,3) DEFAULT 1,  -- how much of ingredient per product unit
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(product_id, ingredient_id)
);

-- Insert default category
INSERT INTO public.inventory_categories (name, sort_order) 
VALUES ('Основные продукты', 1), ('Напитки', 2), ('Добавки', 3), ('Упаковка', 4)
ON CONFLICT DO NOTHING;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_inventory_items_category ON public.inventory_items(category_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_active ON public.inventory_items(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_movements_item ON public.inventory_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_movements_date ON public.inventory_movements(created_at);
CREATE INDEX IF NOT EXISTS idx_product_ingredients_product ON public.product_ingredients(product_id);

-- RLS
ALTER TABLE public.inventory_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_ingredients ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "inventory_categories_select" ON public.inventory_categories FOR SELECT USING (true);
CREATE POLICY "inventory_categories_admin" ON public.inventory_categories FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "inventory_items_select" ON public.inventory_items FOR SELECT USING (true);
CREATE POLICY "inventory_items_admin" ON public.inventory_items FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "inventory_movements_select" ON public.inventory_movements FOR SELECT USING (true);
CREATE POLICY "inventory_movements_admin" ON public.inventory_movements FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "product_ingredients_select" ON public.product_ingredients FOR SELECT USING (true);
CREATE POLICY "product_ingredients_admin" ON public.product_ingredients FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Function to check low stock items
CREATE OR REPLACE FUNCTION public.get_low_stock_items()
RETURNS TABLE (
    item_id UUID,
    item_name TEXT,
    current_stock NUMERIC,
    min_stock NUMERIC,
    unit TEXT,
    category_name TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        i.id,
        i.name,
        i.current_stock,
        i.min_stock,
        i.unit,
        COALESCE(c.name, 'Без категории')::TEXT
    FROM public.inventory_items i
    LEFT JOIN public.inventory_categories c ON c.id = i.category_id
    WHERE i.is_active = true 
      AND i.current_stock <= i.min_stock
    ORDER BY (i.current_stock / NULLIF(i.min_stock, 0)) ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update stock
CREATE OR REPLACE FUNCTION public.update_item_stock(
    p_item_id UUID,
    p_quantity NUMERIC,
    p_movement_type TEXT,
    p_reason TEXT DEFAULT NULL,
    p_admin_id UUID DEFAULT NULL
)
RETURNS NUMERIC AS $$
DECLARE
    v_new_stock NUMERIC;
BEGIN
    IF p_movement_type = 'out' THEN
        v_new_stock := (SELECT current_stock - p_quantity FROM public.inventory_items WHERE id = p_item_id);
    ELSE
        v_new_stock := (SELECT current_stock + p_quantity FROM public.inventory_items WHERE id = p_item_id);
    END IF;

    UPDATE public.inventory_items 
    SET 
        current_stock = v_new_stock,
        last_restocked_at = CASE WHEN p_movement_type = 'in' THEN NOW() ELSE last_restocked_at END,
        updated_at = NOW()
    WHERE id = p_item_id;

    INSERT INTO public.inventory_movements (item_id, movement_type, quantity, reason, admin_id)
    VALUES (p_item_id, p_movement_type, p_quantity, p_reason, p_admin_id);

    RETURN v_new_stock;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to auto-deduct ingredients when order is completed
CREATE OR REPLACE FUNCTION public.deduct_ingredients_for_order(p_order_id UUID)
RETURNS VOID AS $$
DECLARE
    v_order_items RECORD;
    v_product_ingredients RECORD;
    v_quantity NUMERIC;
BEGIN
    FOR v_order_items IN
        SELECT oi.product_id, oi.quantity 
        FROM public.order_items oi 
        WHERE oi.order_id = p_order_id 
          AND oi.product_id IS NOT NULL
    LOOP
        FOR v_product_ingredients IN
            SELECT pi.ingredient_id, pi.quantity_per_unit
            FROM public.product_ingredients pi
            WHERE pi.product_id = v_order_items.product_id
        LOOP
            v_quantity := v_product_ingredients.quantity_per_unit * v_order_items.quantity;
            PERFORM public.update_item_stock(
                v_product_ingredients.ingredient_id,
                v_quantity,
                'out',
                'Списание для заказа: ' || p_order_id,
                NULL
            );
        END LOOP;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to deduct ingredients on completed order
CREATE OR REPLACE FUNCTION public.trigger_deduct_ingredients()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        PERFORM public.deduct_ingredients_for_order(NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS orders_deduct_ingredients ON public.orders;
CREATE TRIGGER orders_deduct_ingredients
    AFTER UPDATE ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.trigger_deduct_ingredients();

-- Updated_at trigger for inventory_items
CREATE OR REPLACE FUNCTION public.update_inventory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER inventory_items_updated_at
    BEFORE UPDATE ON public.inventory_items
    FOR EACH ROW
    EXECUTE FUNCTION public.update_inventory_updated_at();
