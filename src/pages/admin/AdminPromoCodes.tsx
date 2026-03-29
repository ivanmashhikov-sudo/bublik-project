import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, Tag, Copy } from "lucide-react";

interface PromoCode {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  min_order_amount: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export default function AdminPromoCodes() {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrder, setMinOrder] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const { data: promos = [], isLoading } = useQuery({
    queryKey: ["promo_codes"],
    queryFn: async (): Promise<PromoCode[]> => {
      const { data, error } = await supabase
        .from("promo_codes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as PromoCode[];
    },
  });

  const addPromo = async () => {
    if (!code.trim()) { toast.error("Укажите код"); return; }
    const { error } = await supabase.from("promo_codes").insert({
      code: code.trim().toUpperCase(),
      discount_type: discountType,
      discount_value: Number(discountValue),
      min_order_amount: Number(minOrder),
      max_uses: maxUses ? Number(maxUses) : null,
      expires_at: expiresAt || null,
    } as any);
    if (error) {
      if (error.message.includes("duplicate")) toast.error("Такой код уже существует");
      else toast.error(error.message);
      return;
    }
    toast.success("Промокод создан");
    setCode(""); setDiscountValue("10"); setMinOrder("0"); setMaxUses(""); setExpiresAt("");
    setAdding(false);
    qc.invalidateQueries({ queryKey: ["promo_codes"] });
  };

  const toggleActive = async (id: string, current: boolean) => {
    await supabase.from("promo_codes").update({ is_active: !current } as any).eq("id", id);
    qc.invalidateQueries({ queryKey: ["promo_codes"] });
  };

  const deletePromo = async (id: string) => {
    await supabase.from("promo_codes").delete().eq("id", id);
    toast.success("Промокод удалён");
    qc.invalidateQueries({ queryKey: ["promo_codes"] });
  };

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Tag className="w-5 h-5" /> Промокоды
        </h2>
        <Button size="sm" onClick={() => setAdding(!adding)}>
          <Plus className="w-4 h-4 mr-1" /> Создать
        </Button>
      </div>

      {adding && (
        <Card>
          <CardContent className="pt-4 space-y-3">
            <div>
              <Label>Код</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WELCOME10" />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Тип скидки</Label>
                <Select value={discountType} onValueChange={setDiscountType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Процент (%)</SelectItem>
                    <SelectItem value="fixed">Фиксированная (₽)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <Label>Размер</Label>
                <Input type="number" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} />
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <Label>Мин. сумма заказа (₽)</Label>
                <Input type="number" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
              </div>
              <div className="flex-1">
                <Label>Макс. использований</Label>
                <Input type="number" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="∞" />
              </div>
            </div>
            <div>
              <Label>Действует до</Label>
              <Input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={addPromo}>Сохранить</Button>
              <Button size="sm" variant="outline" onClick={() => setAdding(false)}>Отмена</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {promos.length === 0 && !adding && (
        <p className="text-muted-foreground text-center py-8">Нет промокодов</p>
      )}

      {promos.map((p) => {
        const isExpired = p.expires_at && new Date(p.expires_at) < new Date();
        const isMaxed = p.max_uses !== null && p.used_count >= p.max_uses;
        return (
          <Card key={p.id} className={!p.is_active || isExpired || isMaxed ? "opacity-60" : ""}>
            <CardContent className="py-3 flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <code className="font-bold text-sm bg-muted px-2 py-0.5 rounded">{p.code}</code>
                  <Badge variant="secondary" className="text-xs">
                    {p.discount_type === "percent" ? `${p.discount_value}%` : `${p.discount_value} ₽`}
                  </Badge>
                  {isExpired && <Badge variant="destructive" className="text-xs">Истёк</Badge>}
                  {isMaxed && <Badge variant="outline" className="text-xs">Лимит</Badge>}
                </div>
                <div className="text-xs text-muted-foreground mt-1 space-x-3">
                  <span>Использований: {p.used_count}{p.max_uses ? `/${p.max_uses}` : ""}</span>
                  {p.min_order_amount > 0 && <span>Мин: {p.min_order_amount} ₽</span>}
                  {p.expires_at && <span>До: {new Date(p.expires_at).toLocaleDateString("ru")}</span>}
                </div>
              </div>
              <Switch checked={p.is_active} onCheckedChange={() => toggleActive(p.id, p.is_active)} />
              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deletePromo(p.id)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
