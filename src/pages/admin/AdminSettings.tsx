import { useState, useEffect } from "react";
import { useSettings } from "@/hooks/useMenu";
import { useLocations } from "@/hooks/useLocations";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Truck, Store, MapPinned, Plus, Trash2, X } from "lucide-react";
import { DeliveryZoneMapEditor } from "@/components/admin/DeliveryZoneMapEditor";

interface DeliveryZone {
  id: string;
  location_id: string;
  zone_name: string;
  keywords: string[];
  is_default: boolean;
  sort_order: number;
  polygon: number[][] | null;
}

export default function AdminSettings() {
  const { data: settings } = useSettings();
  const { data: locations = [] } = useLocations();
  const qc = useQueryClient();

  const [minAmount, setMinAmount] = useState("");
  const [freeThreshold, setFreeThreshold] = useState("");
  const [cityFee, setCityFee] = useState("");
  const [suburbFee, setSuburbFee] = useState("");

  const { data: zones = [] } = useQuery({
    queryKey: ["delivery_zones"],
    queryFn: async (): Promise<DeliveryZone[]> => {
      const { data, error } = await supabase
        .from("delivery_zones")
        .select("*")
        .order("sort_order") as { data: any[]; error: any };
      if (error) throw error;
      return data || [];
    },
  });

  useEffect(() => {
    if (settings) {
      setMinAmount(String(settings.min_order_amount));
      setFreeThreshold(String(settings.free_delivery_threshold ?? 1500));
      setCityFee(String(settings.city_delivery_fee ?? 200));
      setSuburbFee(String(settings.suburb_delivery_fee ?? 500));
    }
  }, [settings]);

  const saveSettings = async () => {
    const { error } = await supabase
      .from("settings")
      .update({
        min_order_amount: Number(minAmount),
        free_delivery_threshold: Number(freeThreshold),
        city_delivery_fee: Number(cityFee),
        suburb_delivery_fee: Number(suburbFee),
      } as any)
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) { toast.error("❌ Не удалось сохранить настройки. Проверьте интернет и попробуйте снова."); return; }
    toast.success("Настройки сохранены");
    qc.invalidateQueries({ queryKey: ["settings"] });
  };

  const toggleLocationOpen = async (locationId: string, currentOpen: boolean) => {
    const { error } = await supabase
      .from("locations")
      .update({ is_open: !currentOpen } as any)
      .eq("id", locationId);
    if (error) { toast.error("❌ Не удалось изменить статус точки. Проверьте интернет и попробуйте снова."); return; }
    toast.success(!currentOpen ? "Точка открыта" : "Точка закрыта");
    qc.invalidateQueries({ queryKey: ["locations"] });
  };

  const updateLocationMinOrder = async (locationId: string, amount: number) => {
    const { error } = await supabase
      .from("locations")
      .update({ min_order_amount: amount } as any)
      .eq("id", locationId);
    if (error) { toast.error("❌ Не удалось сохранить минимальный чек. Проверьте интернет и попробуйте снова."); return; }
    toast.success("Минимальный чек обновлён");
    qc.invalidateQueries({ queryKey: ["locations"] });
  };

  const addZone = async () => {
    if (locations.length === 0) return;
    const { error } = await supabase
      .from("delivery_zones")
      .insert({
        location_id: locations[0].id,
        zone_name: "Новая зона",
        keywords: [],
        is_default: false,
        sort_order: zones.length,
      } as any);
    if (error) { toast.error("❌ Не удалось добавить зону. Проверьте интернет и попробуйте снова."); return; }
    qc.invalidateQueries({ queryKey: ["delivery_zones"] });
  };

  const updateZone = async (id: string, updates: Partial<DeliveryZone>) => {
    const { error } = await supabase
      .from("delivery_zones")
      .update(updates as any)
      .eq("id", id);
    if (error) { toast.error("❌ Не удалось обновить зону. Проверьте интернет и попробуйте снова."); return; }
    qc.invalidateQueries({ queryKey: ["delivery_zones"] });
  };

  const deleteZone = async (id: string) => {
    const { error } = await supabase
      .from("delivery_zones")
      .delete()
      .eq("id", id);
    if (error) { toast.error("❌ Не удалось удалить зону. Проверьте интернет и попробуйте снова."); return; }
    toast.success("Зона удалена");
    qc.invalidateQueries({ queryKey: ["delivery_zones"] });
  };

  const setDefaultZone = async (zoneId: string, locationId: string) => {
    // Remove default from other zones of same location
    const sameLocZones = zones.filter((z) => z.location_id === locationId);
    for (const z of sameLocZones) {
      if (z.id !== zoneId && z.is_default) {
        await supabase.from("delivery_zones").update({ is_default: false } as any).eq("id", z.id);
      }
    }
    await supabase.from("delivery_zones").update({ is_default: true } as any).eq("id", zoneId);
    qc.invalidateQueries({ queryKey: ["delivery_zones"] });
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold">Настройки</h2>

      {/* Kill-switch per location */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Store className="w-4 h-4" />
            Статус заведений
          </CardTitle>
          <CardDescription>Тревожная кнопка — закройте точку при перегрузке кухни</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {locations.map((loc) => (
            <div key={loc.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
              <div className="space-y-0.5">
                <p className="font-medium text-sm">{loc.name}</p>
                <p className="text-xs text-muted-foreground">{loc.address}</p>
              </div>
              <div className="flex items-center gap-3">
                {!loc.is_open && (
                  <span className="flex items-center gap-1 text-xs text-destructive font-medium">
                    <AlertTriangle className="w-3 h-3" />
                    Закрыто
                  </span>
                )}
                <Switch
                  checked={loc.is_open}
                  onCheckedChange={() => toggleLocationOpen(loc.id, loc.is_open)}
                />
                <span className="text-xs text-muted-foreground w-20">
                  {loc.is_open ? "Принимаем" : "Закрыто"}
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Delivery zones — geo-priority */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <MapPinned className="w-4 h-4" />
            Зоны доставки (гео-приоритет)
          </CardTitle>
          <CardDescription>
            Нарисуйте полигоны зон на карте. Система определит район доставки по координатам адреса клиента. Ключевые слова используются как запасной вариант.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {zones.map((zone) => (
            <DeliveryZoneCard
              key={zone.id}
              zone={zone}
              locations={locations}
              onUpdate={updateZone}
              onDelete={deleteZone}
              onSetDefault={setDefaultZone}
            />
          ))}
          <Button variant="outline" size="sm" onClick={addZone} className="w-full">
            <Plus className="w-4 h-4 mr-1" /> Добавить зону
          </Button>
        </CardContent>
      </Card>

      {/* Per-location min order */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Минимальный чек по точкам</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {locations.map((loc) => (
            <LocationMinOrder key={loc.id} location={loc} onSave={updateLocationMinOrder} />
          ))}
        </CardContent>
      </Card>

      {/* Delivery settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Truck className="w-4 h-4" />
            Настройки доставки
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Порог бесплатной доставки (₽)</Label>
            <Input type="number" value={freeThreshold} onChange={(e) => setFreeThreshold(e.target.value)} />
          </div>
          <div>
            <Label>Стоимость по городу (₽)</Label>
            <Input type="number" value={cityFee} onChange={(e) => setCityFee(e.target.value)} />
          </div>
          <div>
            <Label>Стоимость «Пригород» (₽)</Label>
            <Input type="number" value={suburbFee} onChange={(e) => setSuburbFee(e.target.value)} />
          </div>
          <div>
            <Label>Глобальная мин. сумма заказа (₽)</Label>
            <Input type="number" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
          </div>
          <Button onClick={saveSettings}>Сохранить</Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ---- Sub-components ----

interface DeliveryZoneCardProps {
  zone: DeliveryZone;
  locations: any[];
  onUpdate: (id: string, updates: Partial<DeliveryZone>) => void;
  onDelete: (id: string) => void;
  onSetDefault: (zoneId: string, locationId: string) => void;
}

const ZONE_COLORS = ["#FF6600", "#2196F3", "#4CAF50", "#9C27B0", "#F44336", "#FF9800"];

function DeliveryZoneCard({ zone, locations, onUpdate, onDelete, onSetDefault }: DeliveryZoneCardProps) {
  const zoneIndex = locations.findIndex(l => l.id === zone.location_id);
  const zoneColor = ZONE_COLORS[Math.max(0, zoneIndex) % ZONE_COLORS.length];
  const [name, setName] = useState(zone.zone_name);
  const [newKeyword, setNewKeyword] = useState("");

  const addKeyword = () => {
    const kw = newKeyword.trim().toLowerCase();
    if (!kw || zone.keywords.includes(kw)) return;
    onUpdate(zone.id, { keywords: [...zone.keywords, kw] });
    setNewKeyword("");
  };

  const removeKeyword = (kw: string) => {
    onUpdate(zone.id, { keywords: zone.keywords.filter((k) => k !== kw) });
  };

  return (
    <div className="p-3 rounded-lg border border-border bg-card space-y-3">
      <div className="flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== zone.zone_name && onUpdate(zone.id, { zone_name: name })}
          className="flex-1 h-8 text-sm font-medium"
          placeholder="Название зоны"
        />
        <Select
          value={zone.location_id}
          onValueChange={(v) => onUpdate(zone.id, { location_id: v })}
        >
          <SelectTrigger className="w-[160px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {locations.map((loc) => (
              <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive hover:text-destructive"
          onClick={() => onDelete(zone.id)}
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>

      {/* Keywords */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Ключевые слова (улицы, районы)</Label>
        <div className="flex flex-wrap gap-1.5">
          {zone.keywords.map((kw) => (
            <span key={kw} className="inline-flex items-center gap-1 bg-muted px-2 py-1 rounded-md text-xs">
              {kw}
              <button onClick={() => removeKeyword(kw)} className="text-muted-foreground hover:text-destructive">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={newKeyword}
            onChange={(e) => setNewKeyword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addKeyword()}
            placeholder="Добавить улицу/район..."
            className="h-8 text-xs"
          />
          <Button size="sm" variant="outline" onClick={addKeyword} className="h-8">
            <Plus className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* Polygon map editor */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Полигон зоны на карте</Label>
        <DeliveryZoneMapEditor
          polygon={zone.polygon || null}
          zoneName={zone.zone_name}
          color={zoneColor}
          onSave={(polygon) => onUpdate(zone.id, { polygon } as any)}
        />
        {zone.polygon && zone.polygon.length >= 3 && (
          <p className="text-xs text-green-600">✓ Полигон задан ({(zone.polygon as number[][]).length} вершин)</p>
        )}
      </div>

      {/* Default toggle */}
      <div className="flex items-center gap-2">
        <Switch
          checked={zone.is_default}
          onCheckedChange={() => !zone.is_default && onSetDefault(zone.id, zone.location_id)}
        />
        <span className="text-xs text-muted-foreground">Зона по умолчанию (если адрес не распознан)</span>
      </div>
    </div>
  );
}

function LocationMinOrder({ location, onSave }: { location: any; onSave: (id: string, amount: number) => void }) {
  const [val, setVal] = useState(String(location.min_order_amount));

  useEffect(() => {
    setVal(String(location.min_order_amount));
  }, [location.min_order_amount]);

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-medium w-24">{location.name}</span>
      <Input
        type="number"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className="w-32"
      />
      <span className="text-xs text-muted-foreground">₽</span>
      <Button size="sm" variant="outline" onClick={() => onSave(location.id, Number(val))}>
        Сохранить
      </Button>
    </div>
  );
}
