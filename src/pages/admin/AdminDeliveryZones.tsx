import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { MapPin, Plus, Pencil, Trash2, Star, Truck } from "lucide-react";

interface Zone {
  id: string;
  location_id: string;
  zone_name: string;
  keywords: string[];
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  delivery_fee: number;
  min_order_amount: number;
  estimated_time: number | null;
  locations?: { id: string; name: string; short_name: string };
}

interface Location {
  id: string;
  name: string;
  short_name: string;
}

export default function AdminDeliveryZones() {
  const qc = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("all");

  const [form, setForm] = useState({
    location_id: "",
    zone_name: "",
    keywords: "",
    is_default: false,
    sort_order: 0,
    delivery_fee: 0,
    min_order_amount: 0,
    estimated_time: "",
    is_active: true,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["delivery_zones"],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("delivery-zones", {
        query: { action: "list" },
      });
      return data as { zones: Zone[]; locations: Location[] };
    },
  });

  const zones = data?.zones || [];
  const locations = data?.locations || [];

  const filteredZones = selectedLocationId === "all"
    ? zones
    : zones.filter(z => z.location_id === selectedLocationId);

  const createMutation = useMutation({
    mutationFn: async () => {
      const keywords = form.keywords.split(",").map(k => k.trim()).filter(Boolean);
      const { data } = await supabase.functions.invoke("delivery-zones", {
        method: "POST",
        body: {
          ...form,
          keywords,
          estimated_time: form.estimated_time ? parseInt(form.estimated_time) : null,
        },
      });
      return data;
    },
    onSuccess: () => {
      toast.success("Зона создана");
      qc.invalidateQueries({ queryKey: ["delivery_zones"] });
      closeModal();
    },
    onError: () => toast.error("Ошибка создания"),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingZone) return;
      const keywords = form.keywords.split(",").map(k => k.trim()).filter(Boolean);
      const { data } = await supabase.functions.invoke(`delivery-zones?id=${editingZone.id}`, {
        method: "PUT",
        body: {
          ...form,
          keywords,
          estimated_time: form.estimated_time ? parseInt(form.estimated_time) : null,
        },
      });
      return data;
    },
    onSuccess: () => {
      toast.success("Зона обновлена");
      qc.invalidateQueries({ queryKey: ["delivery_zones"] });
      closeModal();
    },
    onError: () => toast.error("Ошибка обновления"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await supabase.functions.invoke(`delivery-zones?id=${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      toast.success("Зона удалена");
      qc.invalidateQueries({ queryKey: ["delivery_zones"] });
    },
    onError: () => toast.error("Ошибка удаления"),
  });

  const openCreate = () => {
    setEditingZone(null);
    setForm({
      location_id: selectedLocationId !== "all" ? selectedLocationId : "",
      zone_name: "",
      keywords: "",
      is_default: false,
      sort_order: zones.length,
      delivery_fee: 0,
      min_order_amount: 0,
      estimated_time: "",
      is_active: true,
    });
    setIsOpen(true);
  };

  const openEdit = (zone: Zone) => {
    setEditingZone(zone);
    setForm({
      location_id: zone.location_id,
      zone_name: zone.zone_name,
      keywords: zone.keywords?.join(", ") || "",
      is_default: zone.is_default,
      sort_order: zone.sort_order,
      delivery_fee: zone.delivery_fee || 0,
      min_order_amount: zone.min_order_amount || 0,
      estimated_time: zone.estimated_time?.toString() || "",
      is_active: zone.is_active !== false,
    });
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
    setEditingZone(null);
  };

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Зоны доставки</h2>
        <div className="flex items-center gap-2">
          <Select value={selectedLocationId} onValueChange={setSelectedLocationId}>
            <SelectTrigger className="w-[160px] h-9 text-sm">
              <SelectValue placeholder="Все точки" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все точки</SelectItem>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={openCreate} size="sm" className="gap-1">
            <Plus className="w-4 h-4" /> Добавить
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Truck className="w-4 h-4" />
            Зоны доставки ({filteredZones.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!filteredZones.length ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Нет зон доставки. Нажмите "Добавить" для создания.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredZones.map((zone) => (
                <div
                  key={zone.id}
                  className={`flex items-start justify-between p-3 rounded-lg border ${
                    zone.is_active === false ? "bg-muted/50 opacity-60" : "bg-card"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold">{zone.zone_name}</h3>
                      {zone.is_default && (
                        <Badge variant="default" className="gap-1 text-xs">
                          <Star className="w-3 h-3" /> По умолчанию
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-xs">
                        <MapPin className="w-3 h-3 mr-1" />
                        {zone.locations?.name || "Точка"}
                      </Badge>
                      {!zone.is_active && (
                        <Badge variant="secondary" className="text-xs">
                          Отключена
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground flex-wrap">
                      <span className="font-medium">
                        {zone.delivery_fee > 0 ? `${zone.delivery_fee} ₽` : "Бесплатно"}
                      </span>
                      {zone.min_order_amount > 0 && (
                        <span>Мин. {zone.min_order_amount} ₽</span>
                      )}
                      {zone.estimated_time && (
                        <span>~{zone.estimated_time} мин</span>
                      )}
                    </div>
                    {zone.keywords && zone.keywords.length > 0 && (
                      <div className="flex gap-1 mt-2 flex-wrap">
                        {zone.keywords.map((kw, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">
                            {kw}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1 ml-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openEdit(zone)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      onClick={() => deleteMutation.mutate(zone.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-muted/30">
        <CardHeader>
          <CardTitle className="text-sm">Подсказка</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1">
          <p>• <strong>Ключевые слова</strong> — слова для поиска в адресе (например: "троицк", "центр", "новый")</p>
          <p>• <strong>Зона по умолчанию</strong> — применяется если адрес не найден в других зонах</p>
          <p>• <strong>Стоимость доставки</strong> — разная для разных зон (например: центр = 0₽, окраина = 100₽)</p>
        </CardContent>
      </Card>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingZone ? "Редактировать зону" : "Новая зона доставки"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Точка</Label>
              <Select
                value={form.location_id}
                onValueChange={(v) => setForm({ ...form, location_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Выберите точку" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Название зоны</Label>
              <Input
                value={form.zone_name}
                onChange={(e) => setForm({ ...form, zone_name: e.target.value })}
                placeholder="Например: Центр, Троицкий, Новый район"
              />
            </div>

            <div className="space-y-2">
              <Label>Ключевые слова (через запятую)</Label>
              <Input
                value={form.keywords}
                onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                placeholder="троицк, центр, новый"
              />
              <p className="text-xs text-muted-foreground">
                Эти слова будут искаться в адресе клиента
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Стоимость доставки (₽)</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.delivery_fee}
                  onChange={(e) => setForm({ ...form, delivery_fee: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2">
                <Label>Мин. заказ (₽)</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.min_order_amount}
                  onChange={(e) => setForm({ ...form, min_order_amount: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Время доставки (минуты)</Label>
              <Input
                type="number"
                min="0"
                value={form.estimated_time}
                onChange={(e) => setForm({ ...form, estimated_time: e.target.value })}
                placeholder="45"
              />
            </div>

            <div className="space-y-2">
              <Label>Порядок сортировки</Label>
              <Input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: parseInt(e.target.value) || 0 })}
              />
            </div>

            <div className="flex items-center gap-3">
              <Switch
                id="is_default"
                checked={form.is_default}
                onCheckedChange={(v) => setForm({ ...form, is_default: v })}
              />
              <Label htmlFor="is_default">Зона по умолчанию</Label>
            </div>

            <div className="flex items-center gap-3">
              <Switch
                id="is_active"
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
              <Label htmlFor="is_active">Активна</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeModal}>Отмена</Button>
            <Button
              onClick={() => editingZone ? updateMutation.mutate() : createMutation.mutate()}
              disabled={!form.location_id || !form.zone_name}
            >
              {editingZone ? "Сохранить" : "Создать"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
