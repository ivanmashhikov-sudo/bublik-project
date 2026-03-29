
-- Enum for roles
CREATE TYPE public.app_role AS ENUM ('admin');

-- Categories
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Menu items
CREATE TABLE public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  weight TEXT, -- e.g. "340 гр", "300/80/40 гр"
  price NUMERIC NOT NULL,
  is_stopped BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Modifier groups (e.g. "Объём", "Добавки", "Гарнир")
CREATE TABLE public.modifier_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL, -- e.g. "Объём", "Добавки"
  type TEXT NOT NULL DEFAULT 'radio', -- 'radio' (single choice) or 'checkbox' (multi)
  is_required BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0
);

-- Modifier options (e.g. "200 мл — 220₽", "Альт. молоко — +80₽")
CREATE TABLE public.modifier_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_adjustment NUMERIC NOT NULL DEFAULT 0, -- absolute price for radio, delta for checkbox
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0
);

-- Orders
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number SERIAL,
  status TEXT NOT NULL DEFAULT 'new',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  address_street TEXT,
  address_house TEXT,
  address_apartment TEXT,
  address_floor TEXT,
  address_intercom TEXT,
  comment TEXT,
  delivery_time TEXT DEFAULT 'asap', -- 'asap' or ISO timestamp
  total_amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Order items
CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id),
  item_name TEXT NOT NULL,
  item_price NUMERIC NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  modifiers JSONB DEFAULT '[]' -- [{name, price}]
);

-- Settings (single row)
CREATE TABLE public.settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  min_order_amount NUMERIC NOT NULL DEFAULT 1000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert default settings
INSERT INTO public.settings (min_order_amount) VALUES (1000);

-- User roles
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  UNIQUE(user_id, role)
);

-- Security definer function
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'admin')
$$;

-- Enable RLS on all tables
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Categories: public read, admin write
CREATE POLICY "categories_select" ON public.categories FOR SELECT USING (true);
CREATE POLICY "categories_insert" ON public.categories FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "categories_update" ON public.categories FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "categories_delete" ON public.categories FOR DELETE TO authenticated USING (public.is_admin());

-- Menu items: public read, admin write
CREATE POLICY "menu_items_select" ON public.menu_items FOR SELECT USING (true);
CREATE POLICY "menu_items_insert" ON public.menu_items FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "menu_items_update" ON public.menu_items FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "menu_items_delete" ON public.menu_items FOR DELETE TO authenticated USING (public.is_admin());

-- Modifier groups: public read, admin write
CREATE POLICY "modifier_groups_select" ON public.modifier_groups FOR SELECT USING (true);
CREATE POLICY "modifier_groups_insert" ON public.modifier_groups FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "modifier_groups_update" ON public.modifier_groups FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "modifier_groups_delete" ON public.modifier_groups FOR DELETE TO authenticated USING (public.is_admin());

-- Modifier options: public read, admin write
CREATE POLICY "modifier_options_select" ON public.modifier_options FOR SELECT USING (true);
CREATE POLICY "modifier_options_insert" ON public.modifier_options FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "modifier_options_update" ON public.modifier_options FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "modifier_options_delete" ON public.modifier_options FOR DELETE TO authenticated USING (public.is_admin());

-- Orders: anyone can insert, admin can read/update
CREATE POLICY "orders_insert" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "orders_select" ON public.orders FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "orders_update" ON public.orders FOR UPDATE TO authenticated USING (public.is_admin());

-- Order items: anyone can insert, admin can read
CREATE POLICY "order_items_insert" ON public.order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "order_items_select" ON public.order_items FOR SELECT TO authenticated USING (public.is_admin());

-- Settings: public read, admin write
CREATE POLICY "settings_select" ON public.settings FOR SELECT USING (true);
CREATE POLICY "settings_update" ON public.settings FOR UPDATE TO authenticated USING (public.is_admin());

-- User roles: admin only
CREATE POLICY "user_roles_select" ON public.user_roles FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "user_roles_insert" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "user_roles_delete" ON public.user_roles FOR DELETE TO authenticated USING (public.is_admin());
