import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/hooks/useCart";
import { useLocations } from "@/hooks/useLocations";
import { useSettings } from "@/hooks/useMenu";
import { useDeliveryMode } from "@/hooks/useDeliveryMode";
import { useCartRestrictions } from "@/hooks/useCartRestrictions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Loader2, MapPin, Truck, Store, Banknote, CreditCard, Smartphone, MapPinned, AlertCircle, Tag, Check } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";

type PaymentMethod = "cash" | "card" | "online";

export interface CheckoutFormProps {
  onBack: () => void;
  onSuccess?: () => void;
  totalAmount?: number; // ignored, computed internally
}

const phoneRegex = /^\+7\s\(\d{3}\)\s\d{3}-\d{2}-\d{2}$/;

const deliverySchema = z.object({
  name: z.string().min(1, "Введите имя").max(100),
  phone: z.string().regex(phoneRegex, "Введите корректный номер"),
  street: z.string().min(1, "Введите улицу").max(200),
  house: z.string().min(1, "Введите номер дома").max(20),
  apartment: z.string().max(20).optional(),
  floor: z.string().max(10).optional(),
  intercom: z.string().max(20).optional(),
  comment: z.string().max(500).optional(),
});

const pickupSchema = z.object({
  name: z.string().min(1, "Введите имя").max(100),
  phone: z.string().regex(phoneRegex, "Введите корректный номер"),
  comment: z.string().max(500).optional(),
});

export function CheckoutForm({ onBack, onSuccess }: CheckoutFormProps) {
  const navigate = useNavigate();
  const items = useCart((s) => s.items);
  const cartTotal = useCart((s) => s.totalAmount());
  const clearCart = useCart((s) => s.clearCart);
  const { data: locations = [] } = useLocations();
  const { data: settings } = useSettings();
  const { mode: globalMode, selectedLocationId: globalPickupId } = useDeliveryMode();
  const { deliveryBlocked } = useCartRestrictions();

  const [loading, setLoading] = useState(false);
  const [orderType, setOrderType] = useState<"delivery" | "pickup">(deliveryBlocked ? "pickup" : globalMode);
  const [pickupLocationId, setPickupLocationId] = useState<string>(globalPickupId || "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [promoCode, setPromoCode] = useState("");
  const [promoResult, setPromoResult] = useState<{ valid: boolean; discount?: number; label?: string; error?: string } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [geocodedZone, setGeocodedZone] = useState<string>("city");
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "+7 ",
    street: "",
    house: "",
    apartment: "",
    floor: "",
    intercom: "",
    comment: "",
    deliveryTime: "asap" as "asap" | "scheduled",
    scheduledTime: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // [152-FZ] Consent state
  const [consentGiven, setConsentGiven] = useState(false);

  const openLocations = useMemo(() => locations.filter((l) => l.is_open), [locations]);
  const allLocationsClosed = openLocations.length === 0;
  const isOpen = true; // controlled by locations

  const deliveryZones = useMemo(() => {
    // Use settings fee values as a single "city" zone
    const cityFee = settings?.city_delivery_fee ?? 200;
    const freeFrom = settings?.free_delivery_threshold ?? 1500;
    return [{ id: "city", label: "Город", fee: cityFee, freeFrom }];
  }, [settings]);

  const currentZone = useMemo(
    () => deliveryZones.find((z) => z.id === geocodedZone) ?? deliveryZones[0],
    [deliveryZones, geocodedZone]
  );

  const deliveryFee = useMemo(() => {
    if (orderType !== "delivery" || !currentZone) return 0;
    if (currentZone.freeFrom && cartTotal >= currentZone.freeFrom) return 0;
    return currentZone.fee ?? 0;
  }, [orderType, currentZone, cartTotal]);

  const discountAmount = useMemo(() => {
    if (!promoResult?.valid || !promoResult.discount) return 0;
    return promoResult.discount;
  }, [promoResult]);

  const grandTotal = cartTotal + deliveryFee - discountAmount;

  const geocodeAddress = useCallback(async (street: string, house: string) => {
    if (!street || !house) return;
    // Geocoding via delivery_zones polygons is handled server-side in create-order
    // For now, keep the default "city" zone for fee calculation
    setGeocodedZone("city");
  }, []);

  useEffect(() => {
    if (orderType === "delivery" && form.street && form.house) {
      const t = setTimeout(() => geocodeAddress(form.street, form.house), 800);
      return () => clearTimeout(t);
    }
  }, [form.street, form.house, orderType, geocodeAddress]);

  const handleField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });
  };

  const formatPhone = (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const d = digits.startsWith("7") ? digits.slice(1) : digits;
    let result = "+7 ";
    if (d.length > 0) result += `(${d.slice(0, 3)}`;
    if (d.length >= 3) result += `) ${d.slice(3, 6)}`;
    if (d.length >= 6) result += `-${d.slice(6, 8)}`;
    if (d.length >= 8) result += `-${d.slice(8, 10)}`;
    return result;
  };

  const validatePromo = async () => {
    if (!promoCode.trim()) return;
    setPromoLoading(true);
    try {
      const { data, error } = await supabase.rpc("validate_promo_code", {
        _code: promoCode.trim(),
        _order_amount: cartTotal,
      });
      if (error) throw error;
      const result = typeof data === "string" ? JSON.parse(data) : data;
      setPromoResult(result);
    } catch {
      setPromoResult({ valid: false, error: "Ошибка проверки промокода" });
    } finally {
      setPromoLoading(false);
    }
  };

  // Generate or retrieve idempotency key from localStorage (valid for 10 minutes)
  const getIdempotencyKey = (): string => {
    const STORAGE_KEY = "checkout_idempotency";
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const { key, expiresAt } = JSON.parse(stored);
        if (Date.now() < expiresAt) {
          return key;
        }
      } catch { /* invalid JSON, generate new */ }
    }
    // Generate new UUID v4
    const newKey = crypto.randomUUID();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: newKey, expiresAt }));
    return newKey;
  };

  const clearIdempotencyKey = () => {
    localStorage.removeItem("checkout_idempotency");
  };

  const handleSubmit = async () => {
    const schema = orderType === "delivery" ? deliverySchema : pickupSchema;
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.errors.forEach((e) => { if (e.path[0]) errs[e.path[0] as string] = e.message; });
      setErrors(errs);
      return;
    }
    if (!consentGiven) {
      toast.error("Необходимо дать согласие на обработку персональных данных");
      return;
    }
    if (orderType === "pickup" && !pickupLocationId) {
      toast.error("Выберите точку самовывоза");
      return;
    }
    setLoading(true);
    try {
      const idempotencyKey = getIdempotencyKey();
      
      const orderData = {
        idempotency_key: idempotencyKey,
        order_type: orderType,
        customer_name: form.name,
        customer_phone: form.phone,
        street: orderType === "delivery" ? form.street : null,
        house: orderType === "delivery" ? form.house : null,
        apartment: form.apartment || null,
        floor: form.floor || null,
        intercom: form.intercom || null,
        comment: form.comment || null,
        payment_method: paymentMethod,
        items: items.map((i) => ({
          id: i.menuItem.id,
          name: i.menuItem.name,
          price: i.totalPrice,
          quantity: i.quantity,
          modifiers: i.selectedModifiers.map((m) => ({ group: m.groupName, option: m.optionName, price: m.priceAdjustment })),
        })),
        total_amount: grandTotal,
        delivery_fee: deliveryFee,
        discount_amount: discountAmount,
        promo_code: promoResult?.valid ? promoCode : null,
        location_id: orderType === "pickup" ? pickupLocationId : null,
        delivery_zone: orderType === "delivery" ? geocodedZone : null,
        scheduled_time: form.deliveryTime === "scheduled" ? form.scheduledTime : null,
      };

      const { data, error } = await supabase.functions.invoke("create-order", { body: orderData });
      
      if (error) throw error;
      
      if (data?.error) {
        if (data.code === "PENDING") {
          toast.error("Заказ уже обрабатывается. Подождите...");
          return;
        }
        throw new Error(data.error);
      }

      // Telegram notification is now sent server-side from create-order

      // Clear idempotency key on success
      clearIdempotencyKey();
      
      clearCart();
      // Navigate to order status page instead of toast
      navigate(`/order/${data.order_id}`);
    } catch (err) {
      console.error(err);
      toast.error("Ошибка при оформлении заказа. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 px-1">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="w-4 h-4" /> Назад к корзине
      </button>

      {/* Order type */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => !deliveryBlocked && setOrderType("delivery")}
          disabled={deliveryBlocked}
          className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-colors ${
            orderType === "delivery"
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/50"
          } ${deliveryBlocked ? "opacity-40 cursor-not-allowed" : ""}`}
        >
          <Truck className="w-4 h-4" /> Доставка
        </button>
        <button
          onClick={() => setOrderType("pickup")}
          className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-colors ${
            orderType === "pickup"
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/50"
          }`}
        >
          <Store className="w-4 h-4" /> Самовывоз
        </button>
      </div>

      {/* Personal data fields */}
      <div className="space-y-3">
        <div>
          <Label htmlFor="name">Имя *</Label>
          <Input
            id="name"
            value={form.name}
            onChange={(e) => handleField("name", e.target.value)}
            placeholder="Ваше имя"
            className={errors.name ? "border-destructive" : ""}
          />
          {errors.name && <p className="text-xs text-destructive mt-1">{errors.name}</p>}
        </div>
        <div>
          <Label htmlFor="phone">Телефон *</Label>
          <Input
            id="phone"
            type="tel"
            value={form.phone}
            onChange={(e) => handleField("phone", formatPhone(e.target.value))}
            placeholder="+7 (___) ___-__-__"
            className={errors.phone ? "border-destructive" : ""}
          />
          {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
        </div>

        {orderType === "delivery" && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <Label htmlFor="street">Улица *</Label>
                <Input
                  id="street"
                  value={form.street}
                  onChange={(e) => handleField("street", e.target.value)}
                  placeholder="Улица"
                  className={errors.street ? "border-destructive" : ""}
                />
                {errors.street && <p className="text-xs text-destructive mt-1">{errors.street}</p>}
              </div>
              <div>
                <Label htmlFor="house">Дом *</Label>
                <Input
                  id="house"
                  value={form.house}
                  onChange={(e) => handleField("house", e.target.value)}
                  placeholder="№"
                  className={errors.house ? "border-destructive" : ""}
                />
                {errors.house && <p className="text-xs text-destructive mt-1">{errors.house}</p>}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label htmlFor="apartment">Кв.</Label>
                <Input id="apartment" value={form.apartment} onChange={(e) => handleField("apartment", e.target.value)} placeholder="—" />
              </div>
              <div>
                <Label htmlFor="floor">Этаж</Label>
                <Input id="floor" value={form.floor} onChange={(e) => handleField("floor", e.target.value)} placeholder="—" />
              </div>
              <div>
                <Label htmlFor="intercom">Домофон</Label>
                <Input id="intercom" value={form.intercom} onChange={(e) => handleField("intercom", e.target.value)} placeholder="—" />
              </div>
            </div>
            {isGeocoding && (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Определяем зону доставки…
              </p>
            )}
            {currentZone && !isGeocoding && (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <MapPinned className="w-3 h-3" /> Зона: {currentZone.label}
              {currentZone.freeFrom && cartTotal < currentZone.freeFrom
                  ? ` · бесплатно от ${currentZone.freeFrom} ₽`
                  : cartTotal >= (currentZone.freeFrom ?? Infinity)
                  ? " · доставка бесплатна"
                  : ""}
              </p>
            )}
          </>
        )}

        {orderType === "pickup" && (
          <div>
            <Label>Точка самовывоза *</Label>
            <div className="space-y-2 mt-1">
              {openLocations.map((loc) => (
                <button
                  key={loc.id}
                  onClick={() => setPickupLocationId(loc.id)}
                  className={`w-full flex items-start gap-2 rounded-xl border p-3 text-left text-sm transition-colors ${
                    pickupLocationId === loc.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">{loc.name}</p>
                    {loc.address && <p className="text-muted-foreground text-xs">{loc.address}</p>}
                  </div>
                  {pickupLocationId === loc.id && <Check className="w-4 h-4 ml-auto text-primary shrink-0" />}
                </button>
              ))}
              {openLocations.length === 0 && (
                <p className="text-sm text-muted-foreground">Нет доступных точек</p>
              )}
            </div>
          </div>
        )}

        <div>
          <Label htmlFor="comment">Комментарий</Label>
          <Textarea
            id="comment"
            value={form.comment}
            onChange={(e) => handleField("comment", e.target.value)}
            placeholder="Пожелания к заказу"
            rows={2}
          />
        </div>
      </div>

      {/* Payment method */}
      <div>
        <Label className="mb-2 block">Способ оплаты</Label>
        <div className="grid grid-cols-3 gap-2">
          {(["cash", "card", "online"] as PaymentMethod[]).map((method) => {
            const icons = { cash: Banknote, card: CreditCard, online: Smartphone };
            const labels = { cash: "Наличные", card: "Картой", online: "Онлайн" };
            const Icon = icons[method];
            return (
              <button
                key={method}
                onClick={() => setPaymentMethod(method)}
                className={`flex flex-col items-center gap-1 rounded-xl border py-3 text-xs font-medium transition-colors ${
                  paymentMethod === method
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50"
                }`}
              >
                <Icon className="w-4 h-4" />
                {labels[method]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Promo code */}
      <div>
        <Label htmlFor="promo">Промокод</Label>
        <div className="flex gap-2 mt-1">
          <Input
            id="promo"
            value={promoCode}
            onChange={(e) => { setPromoCode(e.target.value.toUpperCase()); setPromoResult(null); }}
            placeholder="ВВЕДИТЕ КОД"
            className="uppercase"
          />
          <Button variant="outline" onClick={validatePromo} disabled={promoLoading || !promoCode.trim()}>
            {promoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Tag className="w-4 h-4" />}
          </Button>
        </div>
        {promoResult && (
          <p className={`text-xs mt-1 flex items-center gap-1 ${promoResult.valid ? "text-green-600" : "text-destructive"}`}>
            {promoResult.valid ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            {promoResult.valid ? `Скидка ${promoResult.label} применена (−${promoResult.discount} ₽)` : promoResult.error}
          </p>
        )}
      </div>

      {/* Order summary */}
      <div className="bg-muted/50 rounded-xl p-3 space-y-1.5 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Товары</span>
          <span>{cartTotal} ₽</span>
        </div>
        {orderType === "delivery" && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              Доставка{currentZone?.freeFrom && cartTotal >= currentZone.freeFrom ? "" : ` (${currentZone?.label.toLowerCase()})`}
            </span>
            <span className={deliveryFee === 0 ? "text-green-600 font-medium" : ""}>
              {deliveryFee === 0 ? "Бесплатно" : `${deliveryFee} ₽`}
            </span>
          </div>
        )}
        {discountAmount > 0 && (
          <div className="flex justify-between text-green-600">
            <span>Скидка ({promoResult?.label})</span>
            <span>−{discountAmount} ₽</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-base pt-1 border-t border-border">
          <span>Итого</span>
          <span>{grandTotal} ₽</span>
        </div>
      </div>

      {/* [152-FZ] Согласие на обработку персональных данных */}
      <div className="flex items-start gap-2 py-2">
        <Checkbox
          id="pd-consent"
          checked={consentGiven}
          onCheckedChange={(v) => setConsentGiven(!!v)}
          className="mt-0.5"
        />
        <label htmlFor="pd-consent" className="text-xs text-muted-foreground leading-snug cursor-pointer">
          Я даю{" "}
          <a
            href="/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            согласие на обработку персональных данных
          </a>{" "}
          в соответствии с Федеральным законом № 152-ФЗ
        </label>
      </div>

      <Button
        className="w-full rounded-full text-base py-6"
        onClick={handleSubmit}
        disabled={loading || !isOpen || allLocationsClosed || !consentGiven}
      >
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : allLocationsClosed ? (
          "Приём заказов приостановлен"
        ) : !isOpen ? (
          "Кафе закрыто"
        ) : (
          `Оформить заказ — ${grandTotal} ₽`
        )}
      </Button>
    </div>
  );
}
