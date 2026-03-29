import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { CartItem, MenuItem, SelectedModifier } from "@/lib/types";

interface CartStore {
  items: CartItem[];
  addItem: (menuItem: MenuItem, modifiers: SelectedModifier[], basePrice: number) => void;
  removeItem: (cartItemId: string) => void;
  updateQuantity: (cartItemId: string, qty: number) => void;
  clearCart: () => void;
  totalAmount: () => number;
  totalCount: () => number;
}

let counter = 0;

export const useCart = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      addItem: (menuItem, modifiers, basePrice) => {
        const modPrice = modifiers.reduce((s, m) => s + m.priceAdjustment, 0);
        const totalPrice = basePrice + modPrice;
        const modKey = modifiers.map((m) => `${m.groupName}:${m.optionName}`).sort().join("|");
        const existing = get().items.find(
          (i) =>
            i.menuItem.id === menuItem.id &&
            i.selectedModifiers.map((m) => `${m.groupName}:${m.optionName}`).sort().join("|") === modKey
        );
        if (existing) {
          set((s) => ({
            items: s.items.map((i) =>
              i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i
            ),
          }));
        } else {
          const cartItem: CartItem = {
            id: `cart-${++counter}`,
            menuItem,
            quantity: 1,
            selectedModifiers: modifiers,
            totalPrice,
          };
          set((s) => ({ items: [...s.items, cartItem] }));
        }
      },
      removeItem: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      updateQuantity: (id, qty) =>
        set((s) => ({
          items: qty <= 0
            ? s.items.filter((i) => i.id !== id)
            : s.items.map((i) => (i.id === id ? { ...i, quantity: qty } : i)),
        })),
      clearCart: () => set({ items: [] }),
      totalAmount: () => get().items.reduce((s, i) => s + i.totalPrice * i.quantity, 0),
      totalCount: () => get().items.reduce((s, i) => s + i.quantity, 0),
    }),
    {
      name: "bublik-cart",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
