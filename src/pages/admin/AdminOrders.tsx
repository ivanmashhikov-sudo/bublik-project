import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocations } from "@/hooks/useLocations";
import { useAdminLocationFilter } from "@/hooks/useAdminLocationFilter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Volume2, VolumeX, Bike, Package, CheckCircle2, Building2 } from "lucide-react";
import { useState } from "react";

const STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  new: { label: "Новый", variant: "default" },
  confirmed: { label: "Принят", variant: "secondary" },
  cooking: { label: "Готовится", variant: "secondary" },
  delivering: { label: "Передан курьеру", variant: "outline" },
  done: { label: "Завершён", variant: "outline" },
  cancelled: { label: "Отменён", variant: "destructive" },
};

const STATUS_FLOW = ["new", "confirmed", "cooking", "delivering", "done"];

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Наличными",
  card_courier: "Картой курьеру",
  card_online: "Онлайн",
};

// Better notification sound (longer beep)
const NOTIFICATION_SOUND = "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbsGczHkqEqNPLpWhALWB9lK+shWY+P2eCnbKviXNIQk5rfpmrn4NcOjdidZSsrZV3T0VLZHuWq6WSdlRFT2J0j6Wjl35dR0xecIqfo5mGalJMXnCJn6SajGxUTl5wh52jnI5xWFBccIacopyQdFtSXW+Dm6KdlHhfVV1vgpmgnJR5YFZeb4CXn5yWe2JXXm+Al5+clntiV15vgJefnJZ7Ylheb4CXn5yWe2JYXm5/lp6blntiWF5uf5aem5Z7Ylheb3+WnpuWe2JYXW5/lp6blntiWF1uf5aem5Z7Ylhdb3+WnpuWfGJYXW5/lp6blnxiWF1uf5aem5Z8Ylhdb3+WnpuWfGJYXW5/lp6blnxi";

function getLocationTag(order: any, locations: any[]) {
  if (order.delivery_type === "delivery") {
    return { label: "ДОСТАВКА", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" };
  }
  const loc = locations.find((l: any) => l.id === order.pickup_location_id);
  if (loc) {
    const isFirst = locations.indexOf(loc) === 0;
    return {
      label: `САМОВЫВОЗ: ${loc.short_name}`,
      className: isFirst
        ? "bg-blue-500/15 text-blue-700 border-blue-500/30"
        : "bg-orange-500/15 text-orange-700 border-orange-500/30",
    };
  }
  if (order.pickup_point) {
    const isFirst = order.pickup_point.includes("Троицк");
    return {
      label: `САМОВЫВОЗ: ${isFirst ? "ТРОИЦКИЙ" : "50-ЛЕТИЯ"}`,
      className: isFirst
        ? "bg-blue-500/15 text-blue-700 border-blue-500/30"
        : "bg-orange-500/15 text-orange-700 border-orange-500/30",
    };
  }
  return { label: "САМОВЫВОЗ", className: "bg-muted text-muted-foreground" };
}

function getAssignedLocationBadge(order: any, locations: any[]) {
  if (!order.assigned_location_id) return null;
  const loc = locations.find((l: any) => l.id === order.assigned_location_id);
  if (!loc) return null;
  return loc.short_name || loc.name;
}

export default function AdminOrders() {
  const qc = useQueryClient();
  const { data: locations = [] } = useLocations();
  const { selectedLocationId } = useAdminLocationFilter();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(NOTIFICATION_SOUND);
    audioRef.current = audio;
    return () => { audio.pause(); };
  }, []);

  const { data: couriers = [] } = useQuery({
    queryKey: ["couriers_active"],
    queryFn: async () => {
      const { data, error } = await supabase.from("couriers").select("*").eq("is_active", true);
      if (error) throw error;
      return data || [];
    },
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ["courier_assignments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courier_assignments").select("*, couriers(name, phone)");
      if (error) throw error;
      return data || [];
    },
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["admin_orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Realtime subscription with sound
  useEffect(() => {
    const channel = supabase
      .channel("admin-orders-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          if (payload.eventType === "INSERT" && soundEnabled && audioRef.current) {
            // Play sound multiple times for attention
            const playSound = () => {
              audioRef.current?.play().catch(() => {});
            };
            playSound();
            setTimeout(playSound, 500);
            setTimeout(playSound, 1000);
            toast.info("🔔 Новый заказ!", { duration: 8000 });
          }
          qc.invalidateQueries({ queryKey: ["admin_orders"] });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [qc, soundEnabled]);

  const updateStatus = async (orderId: string, status: string) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
    if (error) { toast.error("❌ Не удалось обновить статус."); return; }
    toast.success("Статус обновлён");
    qc.invalidateQueries({ queryKey: ["admin_orders"] });
  };

  const assignCourier = async (orderId: string, courierId: string) => {
    const existing = assignments.find((a: any) => a.order_id === orderId);
    if (existing) {
      const { error } = await supabase.from("courier_assignments")
        .update({ courier_id: courierId, status: "assigned", assigned_at: new Date().toISOString() } as any)
        .eq("id", existing.id);
      if (error) { toast.error("❌ Не удалось назначить курьера."); return; }
    } else {
      const { error } = await supabase.from("courier_assignments")
        .insert({ order_id: orderId, courier_id: courierId } as any);
      if (error) { toast.error("❌ Не удалось назначить курьера."); return; }
    }
    toast.success("Курьер назначен");
    qc.invalidateQueries({ queryKey: ["courier_assignments"] });
  };

  const updateAssignmentStatus = async (assignmentId: string, status: string) => {
    const updates: any = { status };
    if (status === "picked_up") updates.picked_up_at = new Date().toISOString();
    if (status === "delivered") updates.delivered_at = new Date().toISOString();
    const { error } = await supabase.from("courier_assignments").update(updates).eq("id", assignmentId);
    if (error) { toast.error("❌ Не удалось обновить статус доставки."); return; }
    toast.success("Статус доставки обновлён");
    qc.invalidateQueries({ queryKey: ["courier_assignments"] });
  };

  // Filter by assigned location
  const filteredOrders = selectedLocationId
    ? orders.filter((o: any) => {
        // Show orders assigned to this location
        if (o.assigned_location_id === selectedLocationId) return true;
        // Legacy: pickup without assigned_location_id
        if (o.delivery_type === "pickup" && o.pickup_location_id === selectedLocationId) return true;
        // Deliveries without assignment show everywhere
        if (o.delivery_type === "delivery" && !o.assigned_location_id) return true;
        return false;
      })
    : orders;

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Заказы</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="gap-1.5"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          {soundEnabled ? "Звук вкл" : "Звук выкл"}
        </Button>
      </div>

      {!filteredOrders.length && (
        <p className="text-muted-foreground text-center py-8">Нет заказов</p>
      )}

      {filteredOrders.map((order: any) => {
        const statusInfo = STATUS_MAP[order.status] || { label: order.status, variant: "outline" as const };
        const currentIdx = STATUS_FLOW.indexOf(order.status);
        const nextStatus = currentIdx >= 0 && currentIdx < STATUS_FLOW.length - 1 ? STATUS_FLOW[currentIdx + 1] : null;
        const tag = getLocationTag(order, locations);
        const assignedLocName = getAssignedLocationBadge(order, locations);

        return (
          <Card key={order.id} className={order.status === "new" ? "ring-2 ring-primary/50 shadow-lg" : ""}>
            <CardHeader className="flex flex-row items-center justify-between pb-2 gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">
                  Заказ #{order.order_number}
                </CardTitle>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${tag.className}`}>
                  {tag.label}
                </span>
                {assignedLocName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-violet-500/15 text-violet-700 border border-violet-500/30">
                    <Building2 className="w-3 h-3" />
                    {assignedLocName}
                  </span>
                )}
              </div>
              <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm space-y-1">
                <p><strong>Клиент:</strong> {order.customer_name} · {order.customer_phone}</p>
                {order.delivery_type === "delivery" && order.address_street && (
                  <p><strong>Адрес:</strong> {order.address_street}, д. {order.address_house}
                    {order.address_apartment && `, кв. ${order.address_apartment}`}
                    {order.address_floor && `, эт. ${order.address_floor}`}
                  </p>
                )}
                {order.delivery_type === "pickup" && order.pickup_point && (
                  <p><strong>Точка:</strong> {order.pickup_point}</p>
                )}
                {order.comment && <p><strong>Комментарий:</strong> {order.comment}</p>}
                <p><strong>Время:</strong> {order.delivery_time === "asap" ? "Как можно скорее" : order.delivery_time}</p>
                <p><strong>Оплата:</strong> {PAYMENT_LABELS[order.payment_method] || order.payment_method}</p>
                {order.delivery_fee > 0 && <p><strong>Доставка:</strong> {order.delivery_fee} ₽</p>}
              </div>

              <div className="border-t border-border pt-2">
                {order.order_items?.map((oi: any) => (
                  <div key={oi.id} className="text-sm py-0.5">
                    <div className="flex justify-between">
                      <span>{oi.item_name} × {oi.quantity}</span>
                      <span className="text-muted-foreground">{oi.item_price * oi.quantity} ₽</span>
                    </div>
                    {oi.modifiers && Array.isArray(oi.modifiers) && oi.modifiers.length > 0 && (
                      <p className="text-xs text-muted-foreground ml-2">
                        {oi.modifiers.map((m: any) => m.name || m.optionName).filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                ))}
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-border mt-1">
                  <span>Итого</span>
                  <span>{order.total_amount} ₽</span>
                </div>
              </div>

              {/* Courier assignment — only for delivery orders */}
              {order.delivery_type === "delivery" && order.status !== "cancelled" && order.status !== "done" && (() => {
                const assignment = assignments.find((a: any) => a.order_id === order.id);
                const courierInfo = assignment?.couriers as any;
                const ASSIGNMENT_STATUS: Record<string, { label: string; next: string | null }> = {
                  assigned: { label: "Назначен", next: "picked_up" },
                  picked_up: { label: "Забрал заказ", next: "delivered" },
                  delivered: { label: "Доставлено ✓", next: null },
                };
                const aStatus = assignment ? ASSIGNMENT_STATUS[assignment.status] : null;

                return (
                  <div className="border-t border-border pt-2 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Bike className="w-3.5 h-3.5" /> Курьер
                    </div>
                    {!assignment ? (
                      <Select onValueChange={(courierId) => assignCourier(order.id, courierId)}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Назначить курьера..." />
                        </SelectTrigger>
                        <SelectContent>
                          {couriers.map((c: any) => (
                            <SelectItem key={c.id} value={c.id}>{c.name} ({c.phone})</SelectItem>
                          ))}
                          {couriers.length === 0 && (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground">Нет активных курьеров</div>
                          )}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="gap-1">
                          <Bike className="w-3 h-3" />
                          {courierInfo?.name || "Курьер"}
                        </Badge>
                        <Badge variant={assignment.status === "delivered" ? "default" : "secondary"}>
                          {aStatus?.label || assignment.status}
                        </Badge>
                        {aStatus?.next && (
                          <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => updateAssignmentStatus(assignment.id, aStatus.next!)}>
                            {aStatus.next === "picked_up" && <><Package className="w-3 h-3" /> Забрал</>}
                            {aStatus.next === "delivered" && <><CheckCircle2 className="w-3 h-3" /> Доставлено</>}
                          </Button>
                        )}
                        {assignment.status !== "delivered" && (
                          <Select onValueChange={(courierId) => assignCourier(order.id, courierId)}>
                            <SelectTrigger className="h-7 w-auto text-xs border-dashed">
                              <SelectValue placeholder="Сменить" />
                            </SelectTrigger>
                            <SelectContent>
                              {couriers.map((c: any) => (
                                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Status action buttons */}
              <div className="flex gap-2 pt-1 flex-wrap">
                {order.status === "new" && (
                  <>
                    <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => updateStatus(order.id, "confirmed")}>
                      ✅ Принять
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => updateStatus(order.id, "cancelled")}>
                      ❌ Отклонить
                    </Button>
                  </>
                )}
                {order.status !== "new" && nextStatus && (
                  <Button size="sm" onClick={() => updateStatus(order.id, nextStatus)}>
                    → {STATUS_MAP[nextStatus]?.label}
                  </Button>
                )}
                {order.status !== "cancelled" && order.status !== "done" && order.status !== "new" && (
                  <Button size="sm" variant="destructive" onClick={() => updateStatus(order.id, "cancelled")}>
                    Отменить
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
