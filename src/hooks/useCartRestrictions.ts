import { useCart } from "./useCart";

export function useCartRestrictions() {
  const items = useCart((s) => s.items);

  const hasPizza = items.some((i) => i.menuItem.tags?.includes("pizza"));
  const hasHotDrink = items.some((i) => i.menuItem.tags?.includes("hot_drink"));
  const deliveryBlocked = hasPizza || hasHotDrink;

  return { hasPizza, hasHotDrink, deliveryBlocked };
}
