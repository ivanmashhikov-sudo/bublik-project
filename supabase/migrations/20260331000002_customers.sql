-- =====================================================
-- CUSTOMERS TABLE
-- =====================================================

-- Create customers table
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone TEXT NOT NULL UNIQUE,
    name TEXT,
    total_orders INTEGER DEFAULT 0,
    total_spent NUMERIC(10,2) DEFAULT 0,
    last_order_at TIMESTAMPTZ,
    is_blocked BOOLEAN DEFAULT false,
    block_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index on phone for fast lookup
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_total_spent ON public.customers(total_spent DESC);

-- RLS policies
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "customers_select" ON public.customers FOR SELECT USING (true);
CREATE POLICY "customers_admin_all" ON public.customers FOR ALL 
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Function to sync customer from order
CREATE OR REPLACE FUNCTION public.sync_customer_from_order(p_phone TEXT, p_name TEXT)
RETURNS UUID AS $$
DECLARE
    v_customer_id UUID;
    v_existing RECORD;
BEGIN
    -- Check if customer exists
    SELECT id INTO v_existing FROM public.customers WHERE phone = p_phone;
    
    IF v_existing.id IS NOT NULL THEN
        -- Update existing customer
        UPDATE public.customers 
        SET 
            name = COALESCE(name, p_name),
            total_orders = total_orders + 1,
            last_order_at = NOW(),
            updated_at = NOW()
        WHERE id = v_existing.id;
        RETURN v_existing.id;
    ELSE
        -- Create new customer
        INSERT INTO public.customers (phone, name, total_orders, last_order_at)
        VALUES (p_phone, p_name, 1, NOW())
        RETURNING id INTO v_customer_id;
        RETURN v_customer_id;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update customer total spent
CREATE OR REPLACE FUNCTION public.update_customer_total_spent(p_phone TEXT, p_amount NUMERIC)
RETURNS VOID AS $$
BEGIN
    UPDATE public.customers 
    SET total_spent = total_spent + p_amount,
        updated_at = NOW()
    WHERE phone = p_phone;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to update total_spent on completed orders
CREATE OR REPLACE FUNCTION public.update_customer_stats()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        UPDATE public.customers 
        SET total_orders = total_orders + 1,
            total_spent = total_spent + NEW.total_amount,
            last_order_at = NOW(),
            updated_at = NOW()
        WHERE phone = NEW.customer_phone;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS orders_customer_stats ON public.orders;
CREATE TRIGGER orders_customer_stats
    AFTER UPDATE ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.update_customer_stats();

-- Function to get customer by phone
CREATE OR REPLACE FUNCTION public.get_customer_by_phone(p_phone TEXT)
RETURNS TABLE (
    id UUID,
    phone TEXT,
    name TEXT,
    total_orders INTEGER,
    total_spent NUMERIC,
    last_order_at TIMESTAMPTZ,
    is_blocked BOOLEAN,
    block_reason TEXT,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.phone,
        c.name,
        c.total_orders,
        c.total_spent,
        c.last_order_at,
        c.is_blocked,
        c.block_reason,
        c.created_at
    FROM public.customers c
    WHERE c.phone = p_phone;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get top customers
CREATE OR REPLACE FUNCTION public.get_top_customers(p_limit INTEGER DEFAULT 20)
RETURNS TABLE (
    id UUID,
    phone TEXT,
    name TEXT,
    total_orders INTEGER,
    total_spent NUMERIC,
    last_order_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.phone,
        c.name,
        c.total_orders,
        c.total_spent,
        c.last_order_at
    FROM public.customers c
    WHERE c.is_blocked = false
    ORDER BY c.total_spent DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- AFTER RUNNING:
-- 1. Run sync to create customer records from existing orders:
--    INSERT INTO public.customers (phone, name, total_orders, total_spent, last_order_at)
--    SELECT 
--        customer_phone,
--        MAX(customer_name),
--        COUNT(*),
--        SUM(total_amount),
--        MAX(created_at)
--    FROM public.orders
--    WHERE status != 'cancelled'
--    GROUP BY customer_phone
--    ON CONFLICT (phone) DO NOTHING;
-- =====================================================
