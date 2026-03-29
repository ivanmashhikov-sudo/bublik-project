import { useCategories, useMenuItems } from "@/hooks/useMenu";
import { useLocations } from "@/hooks/useLocations";
import { useAdminLocationFilter } from "@/hooks/useAdminLocationFilter";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BanIcon } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type AvailabilityRecord = Database["public"]["Tables"]["menu_item_availability"]["Row"];

export default function AdminStopList() {
  const { data: categories = [] } = useCategories();
  const { data: items = [], isLoading } = useMenuItems();
  const { data: locations = [] } = useLocations();
  const { selectedLocationId } = useAdminLocationFilter();
  const qc = useQueryClient();

  // Fetch all availability records
  const { data: availability = [] } = useQuery({
    queryKey: ["menu_item_availability"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("menu_item_availability")
        .select("*") as { data: AvailabilityRecord[]; error: { message: string } | null };
      if (error) throw error;
      return data || [];
    },
  });

  const getAvailability = (itemId: string, locationId: string): boolean => {
    const rec = availability.find(
      (a) => a.menu_item_id === itemId && a.location_id === locationId
    );
    return rec ? rec.is_available : true;
  };

  const toggleAvailability = async (itemId: string, locationId: string) => {
    const current = getAvailability(itemId, locationId);
    const existing = availability.find(
      (a) => a.menu_item_id === itemId && a.location_id === locationId
    );

    if (existing) {
      const { error } = await supabase
        .from("menu_item_availability")
        .update({ is_available: !current })
        .eq("id", existing.id);
      if (error) { toast.error(error.message); return; }
    } else {
      const { error } = await supabase
        .from("menu_item_availability")
        .insert({ menu_item_id: itemId, location_id: locationId, is_available: false });
      if (error) { toast.error(error.message); return; }
    }

    toast.success(!current ? "Позиция доступна" : "В стоп-листе");
    qc.invalidateQueries({ queryKey: ["menu_item_availability"] });
  };

  const stopEverywhere = async (itemId: string) => {
    for (const loc of locations) {
      const existing = availability.find(
        (a) => a.menu_item_id === itemId && a.location_id === loc.id
      );
      if (existing) {
        await supabase
          .from("menu_item_availability")
          .update({ is_available: false })
          .eq("id", existing.id);
      } else {
        await supabase
          .from("menu_item_availability")
          .insert({ menu_item_id: itemId, location_id: loc.id, is_available: false });
      }
    }
    toast.success("Позиция отключена на всех точках");
    qc.invalidateQueries({ queryKey: ["menu_item_availability"] });
  };

  const displayLocations = selectedLocationId
    ? locations.filter((l) => l.id === selectedLocationId)
    : locations;

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Стоп-лист</h2>
      <p className="text-sm text-muted-foreground">
        Управляйте доступностью позиций для каждой точки отдельно
      </p>

      {categories.map((cat) => {
        const catItems = items.filter((i) => i.category_id === cat.id);
        if (!catItems.length) return null;
        return (
          <Card key={cat.id}>
            <CardHeader>
              <CardTitle className="text-base">{cat.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {catItems.map((item) => (
                <div key={item.id} className="rounded-lg bg-muted p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium">{item.name}</span>
                      <span className="text-sm text-muted-foreground ml-2">{item.price} ₽</span>
                    </div>
                    {!selectedLocationId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-destructive"
                        onClick={() => stopEverywhere(item.id)}
                      >
                        <BanIcon className="w-3 h-3 mr-1" />
                        Стоп везде
                      </Button>
                    )}
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    {displayLocations.map((loc) => {
                      const isAvailable = getAvailability(item.id, loc.id);
                      return (
                        <div key={loc.id} className="flex items-center gap-2 text-sm">
                          <Switch
                            checked={!isAvailable}
                            onCheckedChange={() => toggleAvailability(item.id, loc.id)}
                          />
                          <span className={!isAvailable ? "line-through text-muted-foreground" : ""}>
                            {loc.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
