import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocations } from "@/hooks/useLocations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, Phone, User, MapPin } from "lucide-react";

interface Courier {
  id: string;
  name: string;
  phone: string;
  is_active: boolean;
  location_id: string | null;
  created_at: string;
}

export default function AdminCouriers() {
  const { data: locations = [] } = useLocations();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("+7 ");
  const [newLocationId, setNewLocationId] = useState<string>("none");

  const { data: couriers = [], isLoading } = useQuery({
    queryKey: ["couriers"],
    queryFn: async (): Promise<Courier[]> => {
      const { data, error } = await supabase
        .from("couriers")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Courier[];
    },
  });

  // Active assignments count per courier
  const { data: assignments = [] } = useQuery({
    queryKey: ["courier_assignments_active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courier_assignments")
        .select("*")
        .in("status", ["assigned", "picked_up"]);
      if (error) throw error;
      return data || [];
    },
  });

  const addCourier = async () => {
    if (!newName.trim()) { toast.error("Укажите имя"); return; }
    const { error } = await supabase.from("couriers").insert({
      name: newName.trim(),
      phone: newPhone.trim(),
      location_id: newLocationId === "none" ? null : newLocationId,
    } as any);
    if (error) { toast.error(error.message); return; }
    toast.success("Курьер добавлен");
    setNewName(""); setNewPhone("+7 "); setNewLocationId("none"); setAdding(false);
    qc.invalidateQueries({ queryKey: ["couriers"] });
  };

  const toggleActive = async (id: string, current: boolean) => {
    const { error } = await supabase.from("couriers").update({ is_active: !current } as any).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["couriers"] });
  };

  const deleteCourier = async (id: string) => {
    const { error } = await supabase.from("couriers").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Курьер удалён");
    qc.invalidateQueries({ queryKey: ["couriers"] });
  };

  const getActiveOrders = (courierId: string) =>
    assignments.filter((a: any) => a.courier_id === courierId).length;

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Курьеры</h2>
        <Button size="sm" onClick={() => setAdding(!adding)}>
          <Plus className="w-4 h-4 mr-1" /> Добавить
        </Button>
      </div>

      {adding && (
        <Card>
          <CardContent className="pt-4 space-y-3">
            <div>
              <Label>Имя</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Имя курьера" />
            </div>
            <div>
              <Label>Телефон</Label>
              <Input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+7 (999) 123-45-67" />
            </div>
            <div>
              <Label>Привязка к точке</Label>
              <Select value={newLocationId} onValueChange={setNewLocationId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Без привязки</SelectItem>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={addCourier}>Сохранить</Button>
              <Button size="sm" variant="outline" onClick={() => setAdding(false)}>Отмена</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {couriers.length === 0 && !adding && (
        <p className="text-muted-foreground text-center py-8">Нет курьеров. Добавьте первого!</p>
      )}

      {couriers.map((c) => {
        const loc = locations.find((l) => l.id === c.location_id);
        const activeOrders = getActiveOrders(c.id);
        return (
          <Card key={c.id}>
            <CardContent className="py-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${c.is_active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{c.name}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Phone className="w-3 h-3" /> {c.phone}
                    {loc && (
                      <span className="flex items-center gap-0.5">
                        <MapPin className="w-3 h-3" /> {loc.short_name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {activeOrders > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {activeOrders} {activeOrders === 1 ? "заказ" : "заказа"}
                  </Badge>
                )}
                <Switch checked={c.is_active} onCheckedChange={() => toggleActive(c.id, c.is_active)} />
                <span className="text-xs text-muted-foreground w-16">
                  {c.is_active ? "Активен" : "Выходной"}
                </span>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteCourier(c.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
