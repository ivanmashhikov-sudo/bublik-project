import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, Clock, Truck, ChefHat, XCircle, ArrowLeft, Loader2, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

const STATUS_CONFIG: Record<string, { label: string; icon: typeof Clock; color: string; step: number }> = {
  new: { label: "Принят", icon: Clock, color: "text-amber-500", step: 0 },
  confirmed: { label: "Подтверждён", icon: CheckCircle2, color: "text-blue-500", step: 1 },
  cooking: { label: "Готовится", icon: ChefHat, color: "text-orange-500", step: 2 },
  delivering: { label: "В пути", icon: Truck, color: "text-primary", step: 3 },
  done: { label: "Завершён", icon: Package, color: "text-green-600", step: 4 },
  cancelled: { label: "Отменён", icon: XCircle, color: "text-destructive", step: -1 },
};

const STEPS = ["new", "confirmed", "cooking", "delivering", "done"];

export default function OrderStatus() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const accessToken = searchParams.get("token");

  const { data: order, isLoading } = useQuery({
    queryKey: ["order-status", id, accessToken],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .rpc("get_order_status", { p_order_id: id });
        if (error) throw error;
        return data?.[0] || null;
      } catch {
        const { data, error } = await supabase
          .from("order_status_public")
          .select("*")
          .eq("id", id!)
          .maybeSingle();
        if (error) throw error;
        return data;
      }
    },
    enabled: !!id,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "done" || status === "cancelled") return false;
      return 10_000;
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ["order-items", id],
    queryFn: async () => {
      return [];
    },
    enabled: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4 px-6">
        <p className="text-muted-foreground">Заказ не найден</p>
        <Button variant="outline" onClick={() => navigate("/")}>
          <ArrowLeft className="w-4 h-4 mr-2" /> На главную
        </Button>
      </div>
    );
  }

  const config = STATUS_CONFIG[order.status] || STATUS_CONFIG.new;
  const StatusIcon = config.icon;
  const currentStep = config.step;
  const isCancelled = order.status === "cancelled";
  const isDone = order.status === "done";

  return (
    <div className="min-h-screen bg-background px-4 py-8 max-w-lg mx-auto">
      <button
        onClick={() => navigate("/")}
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> На главную
      </button>

      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-center mb-8"
      >
        <div className={`inline-flex items-center justify-center w-20 h-20 rounded-full bg-card border-2 border-border shadow-lg mb-4 ${config.color}`}>
          <StatusIcon className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Заказ #{order.order_number}</h1>
        <p className={`text-lg font-semibold mt-1 ${config.color}`}>{config.label}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {order.delivery_type === "delivery" ? "Доставка" : "Самовывоз"}
        </p>
      </motion.div>

      {!isCancelled && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            {STEPS.map((step, i) => {
              const stepConfig = STATUS_CONFIG[step];
              const StepIcon = stepConfig.icon;
              const isActive = i <= currentStep;
              return (
                <div key={step} className="flex flex-col items-center flex-1">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}>
                    <StepIcon className="w-4 h-4" />
                  </div>
                  <span className={`text-[10px] mt-1 ${isActive ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                    {stepConfig.label}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="relative h-1 bg-muted rounded-full overflow-hidden">
            <motion.div
              className="absolute left-0 top-0 h-full bg-primary rounded-full"
              initial={{ width: "0%" }}
              animate={{ width: `${Math.max(0, currentStep / (STEPS.length - 1)) * 100}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>
      )}

      <div className="bg-card rounded-2xl border border-border p-4 space-y-2">
        <h2 className="font-bold text-sm text-foreground mb-2">Оплата</h2>
        <div className="flex justify-between text-sm">
          <span className="text-foreground">Способ оплаты</span>
          <span className="text-muted-foreground">
            {order.payment_method === "cash" ? "Наличными" : 
             order.payment_method === "card" ? "Картой" : "Онлайн"}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-foreground">Статус оплаты</span>
          <span className="text-muted-foreground">{order.payment_status || "—"}</span>
        </div>
        <div className="border-t border-border pt-2 mt-2 flex justify-between font-bold text-sm">
          <span>Итого</span>
          <span>{Number(order.total_amount)} ₽</span>
        </div>
      </div>

      {!isDone && !isCancelled && (
        <p className="text-center text-xs text-muted-foreground mt-6 animate-pulse">
          Статус обновляется автоматически каждые 10 секунд
        </p>
      )}
    </div>
  );
}
