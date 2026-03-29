import { useCart } from "@/hooks/useCart";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Minus, Plus, Trash2, Clock } from "lucide-react";
import { useState } from "react";
import { CheckoutForm } from "./CheckoutForm";

function useOrderAcceptStatus() {
  const now = new Date();
  const hour = now.getHours();
  return hour >= 8 && hour < 18;
}

interface Props {
  open: boolean;
  onClose: () => void;
  minOrderAmount: number;
}

export function CartDrawer({ open, onClose, minOrderAmount }: Props) {
  const items = useCart((s) => s.items);
  const totalAmount = useCart((s) => s.totalAmount());
  const updateQuantity = useCart((s) => s.updateQuantity);
  const removeItem = useCart((s) => s.removeItem);
  const [showCheckout, setShowCheckout] = useState(false);
  const isAcceptingOrders = useOrderAcceptStatus();

  const belowMin = totalAmount < minOrderAmount;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-2xl flex flex-col">
        <SheetHeader>
          <SheetTitle className="text-left">
            {showCheckout ? "Оформление заказа" : "Корзина"}
          </SheetTitle>
        </SheetHeader>

        {!showCheckout ? (
          <>
            <div className="flex-1 overflow-auto space-y-3 py-3">
              {items.length === 0 && (
                <p className="text-center text-muted-foreground py-8">Корзина пуста</p>
              )}
              {items.map((item) => (
                <div key={item.id} className="bg-muted/50 rounded-xl p-3">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm">{item.menuItem.name}</p>
                      {item.selectedModifiers.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {item.selectedModifiers.map((m) => m.optionName).join(", ")}
                        </p>
                      )}
                    </div>
                    <button onClick={() => removeItem(item.id)} className="text-muted-foreground hover:text-destructive p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-2">
                      <Button
                        size="icon"
                        variant="outline"
                        className="w-7 h-7 rounded-full"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      >
                        <Minus className="w-3 h-3" />
                      </Button>
                      <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="w-7 h-7 rounded-full"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      >
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                    <span className="font-bold text-sm">{item.totalPrice * item.quantity} ₽</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              {belowMin && items.length > 0 && (
                <p className="text-sm text-destructive text-center">
                  Минимальная сумма заказа — {minOrderAmount} ₽
                </p>
              )}
              {!isAcceptingOrders && items.length > 0 && (
                <p className="text-sm text-destructive text-center flex items-center justify-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Приём заказов до 18:00. Ждём вас завтра с 8:00!
                </p>
              )}
              <Button
                className="w-full rounded-full text-base py-6"
                disabled={items.length === 0 || belowMin || !isAcceptingOrders}
                onClick={() => setShowCheckout(true)}
              >
                Оформить заказ — {totalAmount} ₽
              </Button>
            </div>
          </>
        ) : (
          <CheckoutForm
            onBack={() => setShowCheckout(false)}
            onSuccess={() => {
              setShowCheckout(false);
              onClose();
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
