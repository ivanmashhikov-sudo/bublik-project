import { useEffect, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocations } from "@/hooks/useLocations";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Check, Clock, ChefHat, Package, Volume2, VolumeX } from "lucide-react";

const KDS_STATUSES = ["new", "confirmed", "cooking"];
const KDS_LABELS: Record<string, { label: string; next: string | null; action: string }> = {
  new: { label: "НОВЫЙ", next: "cooking", action: "Начать готовить" },
  cooking: { label: "ГОТОВИТСЯ", next: "done", action: "Готово" },
};

const NOTIFICATION_SOUND = "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbr2czHkqEqNPLpWhALWB9lK+shWY+P2eCnbKviXNIQk5rfpmrn4NcOjdidZSsrZV3T0VLZHuWq6WSdlRFT2J0j6Wjl35dR0xecIqfo5mGalJMXnCJn6SajGxUTl5wh52jnI5xWFBccIacopyQdFtSXW+Dm6KdlHhfVV1vgpmgnJR5YFZeb4CXn5yWe2JXXm+Al5+clntiV15vgJefnJZ7Ylheb4CXn5yWe2JYXW5/lp6blntiWF5uf5aem5Z7Ylheb3+WnpuWe2JYXW5/lp6blntiWF1uf5aem5Z7Ylhdb3+WnpuWfGJYXW5/lp6blnxiWF1uf5aem5Z8Ylhdb3+WnpuWfGJYXW5/lp6blnxi";

function formatTimeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `${diff}с`;
  if (diff < 3600) return `${Math.floor(diff / 60)}м ${diff % 60}с`;
  return `${Math.floor(diff / 3600)}ч ${Math.floor((diff % 3600) / 60)}м`;
}

function getTimerColor(seconds: number): string {
  if (seconds < 300) return "text-green-600";
  if (seconds < 600) return "text-yellow-600";
  if (seconds < 900) return "text-orange-600";
  return "text-red-600 font-bold";
}

export default function AdminKDS() {
  const qc = useQueryClient();
  const { data: locations = [] } = useLocations();
  const [selectedLocationId, setSelectedLocationId] = useState<string>("all");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevOrderCountRef = useRef(0);

  useEffect(() => {
    const audio = new Audio(NOTIFICATION_SOUND);
    audioRef.current = audio;
    return () => { audio.pause(); };
  }, []);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["kds_orders", selectedLocationId],
    queryFn: async () => {
      let q = supabase
        .from("orders")
        .select("*, order_items(*)")
        .in("status", KDS_STATUSES)
        .order("created_at", { ascending: true });

      if (selectedLocationId !== "all") {
        q = q.eq("assigned_location_id", selectedLocationId);
      }

      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 10000,
  });

  useEffect(() => {
    const channel = supabase
      .channel("kds-orders-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          if (payload.eventType === "INSERT" && soundEnabled && audioRef.current) {
            const playSound = () => { audioRef.current?.play().catch(() => {}); };
            playSound();
            setTimeout(playSound, 800);
            setTimeout(playSound, 1600);
            toast.info("🔔 Новый заказ!");
          }
          qc.invalidateQueries({ queryKey: ["kds_orders"] });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [qc, soundEnabled]);

  useEffect(() => {
    if (orders.length > prevOrderCountRef.current) {
      if (soundEnabled && audioRef.current) {
        audioRef.current.play().catch(() => {});
      }
    }
    prevOrderCountRef.current = orders.length;
  }, [orders.length, soundEnabled]);

  const updateStatus = async (orderId: string, status: string) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
    if (error) { toast.error("Не удалось обновить статус"); return; }
    toast.success("Статус обновлён");
    qc.invalidateQueries({ queryKey: ["kds_orders"] });
  };

  const locationName = selectedLocationId === "all" 
    ? "Все точки" 
    : locations.find(l => l.id === selectedLocationId)?.name || selectedLocationId;

  return (
    <div className="min-h-screen bg-slate-100 p-2 sm:p-4">
      <header className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <ChefHat className="w-8 h-8 text-orange-600" />
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800">КУХНЯ</h1>
        </div>
        <div className="flex items-center gap-2">
          <Select value={selectedLocationId} onValueChange={setSelectedLocationId}>
            <SelectTrigger className="w-[140px] h-10 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все точки</SelectItem>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10"
            onClick={() => setSoundEnabled(!soundEnabled)}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </Button>
        </div>
      </header>

      <div className="text-sm text-slate-500 mb-3 flex items-center gap-4">
        <span>Точка: <strong>{locationName}</strong></span>
        <span>Активных заказов: <strong className="text-lg text-slate-800">{orders.length}</strong></span>
        <span>Обновлено: {new Date().toLocaleTimeString("ru-RU")}</span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <p className="text-slate-500">Загрузка...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl shadow-sm">
          <Check className="w-16 h-16 text-green-500 mb-4" />
          <p className="text-xl text-slate-600 font-medium">Все заказы выполнены!</p>
          <p className="text-slate-400 mt-1">Новых заказов нет</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {orders.map((order: any) => {
            const statusInfo = KDS_LABELS[order.status] || { label: order.status.toUpperCase(), next: null };
            const seconds = Math.floor((Date.now() - new Date(order.created_at).getTime()) / 1000);
            const timerClass = getTimerColor(seconds);

            return (
              <Card 
                key={order.id} 
                className={`overflow-hidden ${order.status === "new" ? "ring-4 ring-orange-400" : ""}`}
              >
                <div className={`px-4 py-2 text-white font-bold text-sm flex items-center justify-between ${
                  order.status === "new" ? "bg-orange-500" : 
                  order.status === "cooking" ? "bg-blue-500" : "bg-slate-500"
                }`}>
                  <span>#{order.order_number}</span>
                  <div className={`flex items-center gap-1 ${timerClass.replace("text-", "") === order.status ? "text-white" : ""}`}
                       style={{ color: order.status !== "new" && order.status !== "cooking" ? "inherit" : undefined }}>
                    <Clock className="w-4 h-4" />
                    <span className={timerClass}>{formatTimeAgo(order.created_at)}</span>
                  </div>
                </div>

                <CardContent className="p-3 space-y-2">
                  {order.delivery_type === "delivery" ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2 mb-2">
                      <p className="font-bold text-emerald-800 text-sm">
                        📦 ДОСТАВКА
                      </p>
                      <p className="text-emerald-700 text-xs mt-1">
                        {order.address_street}, д. {order.address_house}
                        {order.address_apartment && `, кв. ${order.address_apartment}`}
                      </p>
                      <p className="text-emerald-600 text-xs">{order.customer_name} · {order.customer_phone}</p>
                    </div>
                  ) : (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-2 mb-2">
                      <p className="font-bold text-blue-800 text-sm">
                        🏃 САМОВЫВОЗ
                      </p>
                      <p className="text-blue-700 text-xs">{order.customer_name} · {order.customer_phone}</p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {order.order_items?.map((item: any) => (
                      <div key={item.id} className="flex items-start gap-2">
                        <span className="bg-primary text-primary-foreground font-bold rounded w-7 h-7 flex items-center justify-center text-sm shrink-0">
                          {item.quantity}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm leading-tight">{item.item_name}</p>
                          {item.modifiers && Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.modifiers.map((m: any) => m.name || m.optionName).filter(Boolean).join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {order.comment && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded p-2 mt-2">
                      <p className="text-yellow-800 text-xs font-medium">💬 {order.comment}</p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 mt-2">
                    {order.status !== "done" && statusInfo.next && (
                      <Button
                        className="w-full h-12 text-base font-bold"
                        variant={order.status === "cooking" ? "default" : "default"}
                        onClick={() => updateStatus(order.id, statusInfo.next!)}
                      >
                        <Check className="w-5 h-5 mr-2" />
                        {statusInfo.action}
                      </Button>
                    )}
                    {order.status === "done" && (
                      <div className="text-center text-green-600 font-bold py-2">
                        ✓ ГОТОВО
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
