import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Truck, Store, MapPin, AlertCircle } from "lucide-react";
import { useDeliveryMode } from "@/hooks/useDeliveryMode";
import { useCartRestrictions } from "@/hooks/useCartRestrictions";
import type { Location } from "@/lib/types";

interface Props {
  open: boolean;
  onClose?: () => void;
  locations: Location[];
}

export function LocationPickerModal({ open, onClose, locations }: Props) {
  const setMode = useDeliveryMode((s) => s.setMode);
  const { hasPizza, deliveryBlocked } = useCartRestrictions();
  const [tab, setTab] = useState<"delivery" | "pickup">("delivery");
  const [pickupId, setPickupId] = useState<string>("");

  // Auto-switch to pickup when delivery is blocked
  useEffect(() => {
    if (deliveryBlocked && tab === "delivery") {
      setTab("pickup");
    }
  }, [deliveryBlocked, tab]);

  const openLocations = locations.filter((l) => l.is_open);
  const allClosed = locations.length > 0 && openLocations.length === 0;

  const handleConfirm = () => {
    if (tab === "delivery") {
      setMode("delivery", null);
    } else {
      const id = pickupId || openLocations[0]?.id;
      if (id) setMode("pickup", id);
    }
    onClose?.();
  };

  // For pizza: only allow locations that accept pizza
  const isLocationDisabled = (loc: Location) => {
    if (!loc.is_open) return true;
    if (hasPizza && !loc.accepts_pizza) return true;
    return false;
  };

  const availablePickupLocations = locations.filter((l) => !isLocationDisabled(l));

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && onClose) onClose(); }}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-center text-lg">Как хотите получить заказ?</DialogTitle>
        </DialogHeader>

        {allClosed && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">Приём заказов временно приостановлен</span>
          </div>
        )}

        {!allClosed && (
          <div className="space-y-4">
            {/* Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-muted rounded-full">
              <button
                onClick={() => !deliveryBlocked && setTab("delivery")}
                disabled={deliveryBlocked}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-full text-sm font-bold transition-all ${
                  deliveryBlocked
                    ? "text-muted-foreground/40 cursor-not-allowed"
                    : tab === "delivery"
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "text-muted-foreground"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4" />
                  Доставка
                </span>
              </button>
              <button
                onClick={() => setTab("pickup")}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-full text-sm font-bold transition-all ${
                  tab === "pickup"
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground"
                }`}
              >
                <Store className="w-4 h-4" />
                Самовывоз
              </button>
            </div>

            {/* Delivery blocked notice */}
            {deliveryBlocked && (
              <p className="text-xs text-amber-600 text-center font-medium bg-amber-50 rounded-lg p-2 border border-amber-200">
                🍕 Пицца и горячие напитки — только самовывоз
              </p>
            )}

            {tab === "delivery" && !deliveryBlocked && (
              <p className="text-sm text-muted-foreground text-center">
                Покажем все доступные блюда. При оформлении система автоматически определит ближайший филиал.
              </p>
            )}

            {tab === "pickup" && (
              <div className="space-y-2">
                {locations.map((loc) => {
                  const disabled = isLocationDisabled(loc);
                  const isClosed = !loc.is_open;
                  const pizzaBlocked = hasPizza && !loc.accepts_pizza && loc.is_open;
                  const selected = !disabled && (pickupId || availablePickupLocations[0]?.id) === loc.id;

                  return (
                    <button
                      key={loc.id}
                      disabled={disabled}
                      onClick={() => setPickupId(loc.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                        disabled
                          ? "border-border bg-muted/50 opacity-60 cursor-not-allowed"
                          : selected
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border bg-card"
                      }`}
                    >
                      <MapPin className={`w-5 h-5 shrink-0 ${disabled ? "text-destructive" : selected ? "text-primary" : "text-muted-foreground"}`} />
                      <div className="flex-1 min-w-0">
                        <span className={`text-sm font-medium block ${selected && !disabled ? "text-foreground" : "text-muted-foreground"}`}>
                          {loc.address}
                          {hasPizza && loc.accepts_pizza && " 🍕"}
                        </span>
                        {isClosed && (
                          <span className="text-xs text-destructive">Временно закрыта</span>
                        )}
                        {pizzaBlocked && (
                          <span className="text-xs text-amber-600">Пицца здесь недоступна</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <Button
              className="w-full rounded-full text-base py-5"
              onClick={handleConfirm}
              disabled={tab === "pickup" && availablePickupLocations.length === 0}
            >
              Продолжить
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
