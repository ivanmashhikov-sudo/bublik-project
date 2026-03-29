import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/useCart";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { History, Loader2, RotateCcw, Search, ShieldCheck } from "lucide-react";

interface OrderHistoryItem {
  id: string;
  order_number: number;
  total_amount: number;
  created_at: string;
  delivery_type: string;
  status: string;
}

export function OrderHistoryDialog() {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("+7 ");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderHistoryItem[]>([]);
  const [orderItems, setOrderItems] = useState<Record<string, any[]>>({});
  const [searched, setSearched] = useState(false);
  const addItem = useCart((s) => s.addItem);

  // OTP verification state
  const [otpStep, setOtpStep] = useState<"phone" | "code" | "verified">("phone");
  const [otpCode, setOtpCode] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);

  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 1) return "+7 ";
    let formatted = "+7 ";
    if (digits.length > 1) formatted += `(${digits.slice(1, 4)}`;
    if (digits.length > 4) formatted += `) ${digits.slice(4, 7)}`;
    if (digits.length > 7) formatted += `-${digits.slice(7, 9)}`;
    if (digits.length > 9) formatted += `-${digits.slice(9, 11)}`;
    return formatted;
  };

  const sendOtp = async () => {
    if (phone.replace(/\D/g, "").length < 11) {
      toast.error("Введите полный номер телефона");
      return;
    }
    setOtpLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-otp", {
        body: { phone },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setOtpStep("code");
      toast.success("Код отправлен");
    } catch (err: any) {
      toast.error(err.message || "Ошибка отправки кода");
    } finally {
      setOtpLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (otpCode.length !== 4) {
      toast.error("Введите 4-значный код");
      return;
    }
    setOtpLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-otp", {
        body: { phone, code: otpCode },
      });
      if (error) throw error;
      if (!data?.valid) {
        toast.error(data?.error || "Неверный код");
        return;
      }
      setOtpStep("verified");
      // Auto-lookup after verification
      await lookup();
    } catch {
      toast.error("Ошибка проверки кода");
    } finally {
      setOtpLoading(false);
    }
  };

  const lookup = async () => {
    setLoading(true);
    setSearched(true);
    try {
      const { data, error } = await supabase.rpc("lookup_orders_by_phone", { _phone: phone });
      if (error) throw error;
      const list = (data || []) as OrderHistoryItem[];
      setOrders(list);

      if (list.length > 0) {
        const ids = list.map((o) => o.id);
        const { data: items } = await supabase
          .from("order_items")
          .select("*")
          .in("order_id", ids);
        const grouped: Record<string, any[]> = {};
        (items || []).forEach((item: any) => {
          if (!grouped[item.order_id]) grouped[item.order_id] = [];
          grouped[item.order_id].push(item);
        });
        setOrderItems(grouped);
      }
    } catch {
      toast.error("Ошибка поиска");
    } finally {
      setLoading(false);
    }
  };

  const reorder = async (orderId: string) => {
    const items = orderItems[orderId] || [];
    if (items.length === 0) return;

    const menuItemIds = items.map((i: any) => i.menu_item_id);
    const { data: currentMenuItems } = await supabase
      .from("menu_items")
      .select("*")
      .in("id", menuItemIds);

    let added = 0;
    for (const oi of items) {
      const mi = currentMenuItems?.find((m: any) => m.id === oi.menu_item_id);
      if (!mi || mi.is_stopped) continue;
      const mods = (oi.modifiers || []).map((m: any) => ({
        groupName: "",
        optionName: m.name || m.optionName || "",
        priceAdjustment: m.price || 0,
      }));
      addItem(mi as any, mods, mi.price);
      added++;
    }

    if (added > 0) {
      toast.success(`${added} позиций добавлено в корзину`);
      setOpen(false);
    } else {
      toast.error("Все позиции из этого заказа сейчас недоступны");
    }
  };

  const handleOpenChange = (v: boolean) => {
    setOpen(v);
    if (!v) {
      // Reset state on close
      setOtpStep("phone");
      setOtpCode("");
      setOrders([]);
      setOrderItems({});
      setSearched(false);
    }
  };

  const STATUS_LABELS: Record<string, string> = {
    new: "Новый", confirmed: "Принят", cooking: "Готовится",
    delivering: "В пути", done: "Завершён", cancelled: "Отменён",
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <History className="w-3.5 h-3.5" /> Мои заказы
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="w-5 h-5" /> История заказов
          </DialogTitle>
        </DialogHeader>

        {/* Step 1: Enter phone */}
        {otpStep === "phone" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Введите номер телефона для подтверждения</p>
            <div className="flex gap-2">
              <Input
                value={phone}
                onChange={(e) => setPhone(formatPhone(e.target.value))}
                placeholder="+7 (999) 123-45-67"
                className="flex-1"
              />
              <Button onClick={sendOtp} disabled={otpLoading}>
                {otpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Получить код"}
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Enter OTP code */}
        {otpStep === "code" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-primary" />
              Код отправлен на {phone}
            </div>
            <div className="flex gap-2">
              <Input
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Введите 4-значный код"
                className="flex-1 text-center text-lg tracking-widest"
                maxLength={4}
                autoFocus
              />
              <Button onClick={verifyOtp} disabled={otpLoading}>
                {otpLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Проверить"}
              </Button>
            </div>
            <button
              onClick={() => { setOtpStep("phone"); setOtpCode(""); }}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              ← Изменить номер
            </button>
          </div>
        )}

        {/* Step 3: Show orders */}
        {otpStep === "verified" && (
          <>
            {loading && (
              <div className="flex justify-center py-6">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            )}

            {searched && orders.length === 0 && !loading && (
              <p className="text-muted-foreground text-center py-6 text-sm">Заказы не найдены</p>
            )}

            <div className="space-y-3">
              {orders.map((order) => (
                <div key={order.id} className="p-3 rounded-lg border border-border bg-card space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">Заказ #{order.order_number}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(order.created_at).toLocaleDateString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {order.delivery_type === "delivery" ? "Доставка" : "Самовывоз"} · {STATUS_LABELS[order.status] || order.status} · {order.total_amount} ₽
                  </div>
                  {orderItems[order.id] && (
                    <div className="text-xs space-y-0.5">
                      {orderItems[order.id].map((oi: any) => (
                        <div key={oi.id} className="flex justify-between">
                          <span>{oi.item_name} ×{oi.quantity}</span>
                          <span className="text-muted-foreground">{oi.item_price * oi.quantity} ₽</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" onClick={() => reorder(order.id)}>
                    <RotateCcw className="w-3.5 h-3.5" /> Повторить заказ
                  </Button>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
