
-- 1. Теги для бизнес-логики (пицца, горячие напитки)
ALTER TABLE menu_items
ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}';

-- 2. Точка принимает пиццу
ALTER TABLE locations
ADD COLUMN IF NOT EXISTS accepts_pizza boolean DEFAULT false;

-- 3. Статус оплаты заказа
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'pending';

-- 4. ID транзакции от эквайринга
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS payment_id text NULL;

-- Валидационный триггер вместо CHECK constraint
CREATE OR REPLACE FUNCTION public.validate_payment_status()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.payment_status NOT IN ('pending', 'paid', 'failed') THEN
    RAISE EXCEPTION 'payment_status must be pending, paid, or failed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_validate_payment_status
BEFORE INSERT OR UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION public.validate_payment_status();

-- Индексы
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_menu_items_tags ON menu_items USING GIN(tags);
