import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Plus, Trash2, GripVertical } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

interface Props {
  menuItemId: string;
}

interface ModGroup {
  id: string;
  name: string;
  type: string;
  is_required: boolean;
  sort_order: number;
  menu_item_id: string;
}

interface ModOption {
  id: string;
  group_id: string;
  name: string;
  price_adjustment: number;
  is_default: boolean;
  sort_order: number;
}

export function ModifierGroupsEditor({ menuItemId }: Props) {
  const qc = useQueryClient();

  const { data: groups = [], isLoading: gLoading } = useQuery({
    queryKey: ["admin_modifier_groups", menuItemId],
    queryFn: async (): Promise<ModGroup[]> => {
      const { data, error } = await supabase
        .from("modifier_groups")
        .select("*")
        .eq("menu_item_id", menuItemId)
        .order("sort_order");
      if (error) throw error;
      return data as ModGroup[];
    },
  });

  const groupIds = groups.map((g) => g.id);
  const { data: options = [], isLoading: oLoading } = useQuery({
    queryKey: ["admin_modifier_options", groupIds],
    queryFn: async (): Promise<ModOption[]> => {
      if (!groupIds.length) return [];
      const { data, error } = await supabase
        .from("modifier_options")
        .select("*")
        .in("group_id", groupIds)
        .order("sort_order");
      if (error) throw error;
      return data as ModOption[];
    },
    enabled: groupIds.length > 0,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin_modifier_groups", menuItemId] });
    qc.invalidateQueries({ queryKey: ["admin_modifier_options"] });
    qc.invalidateQueries({ queryKey: ["modifier_groups"] });
  };

  // Add group
  const addGroup = async () => {
    const { error } = await supabase.from("modifier_groups").insert({
      menu_item_id: menuItemId,
      name: "Новая группа",
      type: "radio",
      is_required: false,
      sort_order: groups.length,
    } as any);
    if (error) { toast.error(error.message); return; }
    toast.success("Группа добавлена");
    refresh();
  };

  const updateGroup = async (id: string, updates: Partial<ModGroup>) => {
    const { error } = await supabase.from("modifier_groups").update(updates as any).eq("id", id);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  const deleteGroup = async (id: string) => {
    // Delete options first
    await supabase.from("modifier_options").delete().eq("group_id", id);
    const { error } = await supabase.from("modifier_groups").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Группа удалена");
    refresh();
  };

  // Options
  const addOption = async (groupId: string) => {
    const groupOpts = options.filter((o) => o.group_id === groupId);
    const { error } = await supabase.from("modifier_options").insert({
      group_id: groupId,
      name: "Новая опция",
      price_adjustment: 0,
      is_default: false,
      sort_order: groupOpts.length,
    } as any);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  const updateOption = async (id: string, updates: Partial<ModOption>) => {
    const { error } = await supabase.from("modifier_options").update(updates as any).eq("id", id);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  const deleteOption = async (id: string) => {
    const { error } = await supabase.from("modifier_options").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  if (gLoading || oLoading) return <p className="text-sm text-muted-foreground">Загрузка модификаторов...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold">Модификаторы</Label>
        <Button variant="outline" size="sm" onClick={addGroup}>
          <Plus className="w-3 h-3 mr-1" /> Группа
        </Button>
      </div>

      {groups.length === 0 && (
        <p className="text-xs text-muted-foreground">Нет модификаторов. Добавьте группу (напр. «Объём», «Добавки»).</p>
      )}

      {groups.map((group) => {
        const groupOpts = options.filter((o) => o.group_id === group.id);
        return (
          <div key={group.id} className="rounded-lg border border-border p-3 space-y-3">
            {/* Group header */}
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 font-medium text-sm h-8"
                defaultValue={group.name}
                onBlur={(e) => {
                  if (e.target.value !== group.name) updateGroup(group.id, { name: e.target.value });
                }}
              />
              <Select
                defaultValue={group.type}
                onValueChange={(v) => updateGroup(group.id, { type: v })}
              >
                <SelectTrigger className="w-28 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="radio">Один выбор</SelectItem>
                  <SelectItem value="checkbox">Несколько</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => deleteGroup(group.id)}>
                <Trash2 className="w-3.5 h-3.5 text-destructive" />
              </Button>
            </div>

            {/* Required toggle */}
            <div className="flex items-center gap-2">
              <Switch
                checked={group.is_required}
                onCheckedChange={(v) => updateGroup(group.id, { is_required: v })}
              />
              <span className="text-xs text-muted-foreground">Обязательный выбор</span>
            </div>

            <Separator />

            {/* Options */}
            <div className="space-y-2">
              {groupOpts.map((opt) => (
                <div key={opt.id} className="flex items-center gap-2">
                  <GripVertical className="w-3 h-3 text-muted-foreground shrink-0" />
                  <Input
                    className="flex-1 h-7 text-xs"
                    defaultValue={opt.name}
                    onBlur={(e) => {
                      if (e.target.value !== opt.name) updateOption(opt.id, { name: e.target.value });
                    }}
                  />
                  <Input
                    className="w-20 h-7 text-xs"
                    type="number"
                    defaultValue={String(opt.price_adjustment)}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v !== opt.price_adjustment) updateOption(opt.id, { price_adjustment: v });
                    }}
                    placeholder="Цена ₽"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <Switch
                      checked={opt.is_default}
                      onCheckedChange={(v) => updateOption(opt.id, { is_default: v })}
                    />
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">По ум.</span>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => deleteOption(opt.id)}>
                    <Trash2 className="w-3 h-3 text-destructive" />
                  </Button>
                </div>
              ))}
              <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => addOption(group.id)}>
                <Plus className="w-3 h-3 mr-1" /> Опция
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
