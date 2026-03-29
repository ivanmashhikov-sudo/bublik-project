
-- Ingredients catalog
CREATE TABLE public.ingredients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'г', -- г, мл, шт
  low_stock_threshold NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ingredients_select" ON public.ingredients FOR SELECT USING (true);
CREATE POLICY "ingredients_insert" ON public.ingredients FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "ingredients_update" ON public.ingredients FOR UPDATE USING (is_admin());
CREATE POLICY "ingredients_delete" ON public.ingredients FOR DELETE USING (is_admin());

-- Recipes: how much of each ingredient a menu item uses
CREATE TABLE public.recipes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL DEFAULT 1,
  UNIQUE(menu_item_id, ingredient_id)
);

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "recipes_select" ON public.recipes FOR SELECT USING (true);
CREATE POLICY "recipes_insert" ON public.recipes FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "recipes_update" ON public.recipes FOR UPDATE USING (is_admin());
CREATE POLICY "recipes_delete" ON public.recipes FOR DELETE USING (is_admin());

-- Stock levels per location per ingredient
CREATE TABLE public.stock_levels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  ingredient_id UUID NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(location_id, ingredient_id)
);

ALTER TABLE public.stock_levels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stock_levels_select" ON public.stock_levels FOR SELECT USING (true);
CREATE POLICY "stock_levels_insert" ON public.stock_levels FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "stock_levels_update" ON public.stock_levels FOR UPDATE USING (is_admin());
CREATE POLICY "stock_levels_delete" ON public.stock_levels FOR DELETE USING (is_admin());

-- Stock deduction log for audit
CREATE TABLE public.stock_deductions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.locations(id),
  ingredient_id UUID NOT NULL REFERENCES public.ingredients(id),
  quantity_deducted NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.stock_deductions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stock_deductions_select" ON public.stock_deductions FOR SELECT USING (is_admin());
CREATE POLICY "stock_deductions_insert" ON public.stock_deductions FOR INSERT WITH CHECK (true);

-- Function to deduct stock when order is confirmed
CREATE OR REPLACE FUNCTION public.deduct_stock_for_order(
  _order_id UUID,
  _location_id UUID
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  item RECORD;
  recipe RECORD;
BEGIN
  -- Loop through order items
  FOR item IN
    SELECT menu_item_id, quantity FROM order_items WHERE order_id = _order_id
  LOOP
    -- Loop through recipes for this menu item
    FOR recipe IN
      SELECT ingredient_id, quantity AS recipe_qty FROM recipes WHERE menu_item_id = item.menu_item_id
    LOOP
      -- Deduct from stock
      UPDATE stock_levels
      SET quantity = quantity - (recipe.recipe_qty * item.quantity),
          updated_at = now()
      WHERE location_id = _location_id AND ingredient_id = recipe.ingredient_id;

      -- Log deduction
      INSERT INTO stock_deductions (order_id, location_id, ingredient_id, quantity_deducted)
      VALUES (_order_id, _location_id, recipe.ingredient_id, recipe.recipe_qty * item.quantity);
    END LOOP;
  END LOOP;
END;
$$;

-- Trigger: auto-deduct when order status changes to 'confirmed'
CREATE OR REPLACE FUNCTION public.trigger_deduct_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only deduct when status changes to 'confirmed'
  IF NEW.status = 'confirmed' AND (OLD.status IS NULL OR OLD.status <> 'confirmed') THEN
    -- Use pickup_location_id as the fulfilling location
    IF NEW.pickup_location_id IS NOT NULL THEN
      PERFORM deduct_stock_for_order(NEW.id, NEW.pickup_location_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_deduct_stock_on_confirm
  AFTER UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_deduct_stock();
