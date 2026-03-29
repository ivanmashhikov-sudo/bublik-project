
-- Remove trigger and functions
DROP TRIGGER IF EXISTS trg_deduct_stock_on_confirm ON public.orders;
DROP FUNCTION IF EXISTS public.trigger_deduct_stock();
DROP FUNCTION IF EXISTS public.deduct_stock_for_order(UUID, UUID);

-- Remove tables
DROP TABLE IF EXISTS public.stock_deductions;
DROP TABLE IF EXISTS public.stock_levels;
DROP TABLE IF EXISTS public.recipes;
DROP TABLE IF EXISTS public.ingredients;
