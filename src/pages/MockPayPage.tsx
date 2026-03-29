import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Check, X, Loader2, ShieldCheck, AlertCircle } from "lucide-react";
import { z } from "zod";

const paramsSchema = z.object({
  amount: z.string()
    .refine((val) => {
      const num = Number(val);
      return !isNaN(num) && num >= 0 && num <= 1000000;
    }, "Сумма должна быть от 0 до 1 000 000")
    .transform(Number),
  order: z.string()
    .min(1, "ID заказа обязателен")
    .max(100, "ID заказа слишком длинный")
    .regex(/^[a-zA-Z0-9-]+$/, "Некорректный ID заказа"),
});

export default function MockPayPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<"paid" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState<number>(0);
  const [orderId, setOrderId] = useState<string>("");

  useEffect(() => {
    const rawAmount = params.get("amount") || "";
    const rawOrder = params.get("order") || "";

    const result = paramsSchema.safeParse({
      amount: rawAmount,
      order: rawOrder,
    });

    if (!result.success) {
      setError(result.error.errors[0]?.message || "Некорректные параметры");
      return;
    }

    setAmount(result.data.amount);
    setOrderId(result.data.order);
    setError(null);
  }, [params]);

  const handleAction = async (status: "paid" | "failed") => {
    if (error || !orderId) return;
    
    setLoading(true);
    try {
      const { error: invokeError } = await supabase.functions.invoke("payment-webhook", {
        body: { 
          orderId, 
          status, 
          paymentId: `mock_${orderId}_${Date.now()}` 
        },
      });
      
      if (invokeError) {
        console.error("Payment webhook error:", invokeError);
        setResult("failed");
      } else {
        setResult(status);
      }
    } catch (e) {
      console.error("Payment error:", e);
      setResult("failed");
    } finally {
      setLoading(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 mx-auto rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Ошибка</h1>
          <p className="text-muted-foreground">{error}</p>
          <Button onClick={() => navigate("/")} variant="outline" className="rounded-full">
            Вернуться в меню
          </Button>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center space-y-4 max-w-sm">
          <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
            result === "paid" ? "bg-green-100 text-green-600" : "bg-destructive/10 text-destructive"
          }`}>
            {result === "paid" ? <Check className="w-8 h-8" /> : <X className="w-8 h-8" />}
          </div>
          <h1 className="text-2xl font-bold text-foreground">
            {result === "paid" ? "Оплата прошла!" : "Оплата отменена"}
          </h1>
          <p className="text-muted-foreground text-sm">
            {result === "paid"
              ? "Заказ оплачен. Спасибо!"
              : "Вы отменили оплату. Можете попробовать снова."}
          </p>
          <Button onClick={() => navigate("/")} className="rounded-full">
            Вернуться в меню
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 flex items-center justify-center text-amber-600 text-xl font-bold">
            🧪
          </div>
          <h1 className="text-2xl font-bold text-foreground">Тестовая оплата</h1>
          <p className="text-sm text-muted-foreground">
            Это страница-заглушка для разработки. В продакшне здесь будет форма эквайринга.
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Заказ</span>
            <span className="font-mono text-foreground">{orderId.slice(0, 8)}...</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Сумма</span>
            <span className="text-xl font-bold text-foreground">{amount.toLocaleString("ru-RU")} ₽</span>
          </div>
        </div>

        <div className="flex items-start gap-2 bg-muted/50 rounded-xl px-4 py-3">
          <ShieldCheck className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
          <p className="text-xs text-muted-foreground leading-snug">
            Нажимая «Оплатить», вы подтверждаете согласие с{" "}
            <a
              href="/user-agreement"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Пользовательским соглашением
            </a>{" "}
            и даёте согласие на обработку персональных данных в соответствии с{" "}
            <a
              href="/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Политикой конфиденциальности
            </a>{" "}
            (ФЗ-152). Платёжные данные передаются по защищённому каналу и не хранятся на наших серверах.
          </p>
        </div>

        <div className="space-y-3">
          <Button
            onClick={() => handleAction("paid")}
            disabled={loading}
            className="w-full rounded-full py-6 text-base bg-green-600 hover:bg-green-700"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
            Оплатить {amount.toLocaleString("ru-RU")} ₽
          </Button>
          <Button
            onClick={() => handleAction("failed")}
            disabled={loading}
            variant="outline"
            className="w-full rounded-full py-6 text-base text-destructive border-destructive/30"
          >
            <X className="w-4 h-4 mr-2" />
            Отменить
          </Button>
        </div>
      </div>
    </div>
  );
}
