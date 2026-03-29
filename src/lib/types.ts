export interface Category {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  weight: string | null;
  price: number;
  is_stopped: boolean;
  is_visible?: boolean; // true by default; false = hidden from guests
  sort_order: number;
  image_url?: string | null;
  badges?: string[];
  tags?: string[]; // бизнес-теги: 'pizza', 'hot_drink'
}

export interface ModifierGroup {
  id: string;
  menu_item_id: string;
  name: string;
  type: 'radio' | 'checkbox';
  is_required: boolean;
  sort_order: number;
  options: ModifierOption[];
}

export interface ModifierOption {
  id: string;
  group_id: string;
  name: string;
  price_adjustment: number;
  is_default: boolean;
  sort_order: number;
}

export interface CartItem {
  id: string; // unique cart entry id
  menuItem: MenuItem;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  totalPrice: number;
}

export interface SelectedModifier {
  groupName: string;
  optionName: string;
  priceAdjustment: number;
}

export interface Settings {
  min_order_amount: number;
  free_delivery_threshold?: number;
  city_delivery_fee?: number;
  suburb_delivery_fee?: number;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  short_name: string;
  is_open: boolean;
  sort_order: number;
  min_order_amount: number;
  accepts_pizza?: boolean;
}

export interface Order {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_type: string;
  status: string;
  total_amount: number;
  delivery_fee: number;
  discount_amount: number;
  payment_status: 'pending' | 'paid' | 'failed';
  payment_id: string | null;
  created_at: string;
}

export interface MenuItemAvailability {
  id: string;
  menu_item_id: string;
  location_id: string;
  is_available: boolean;
}
