import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Category, MenuItem, ModifierGroup, ModifierOption, Settings } from "@/lib/types";

const FIVE_MIN = 5 * 60 * 1000;
const ONE_MIN = 60 * 1000;

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return data;
    },
    staleTime: FIVE_MIN,
    gcTime: 10 * 60 * 1000,
  });
}

export function useMenuItems(visibleOnly = false) {
  return useQuery({
    queryKey: ["menu_items", visibleOnly],
    queryFn: async (): Promise<MenuItem[]> => {
      let query = supabase.from("menu_items").select("*").order("sort_order");
      if (visibleOnly) query = query.eq("is_visible", true);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    staleTime: ONE_MIN,
    gcTime: FIVE_MIN,
  });
}

export function useModifierGroups(itemIds: string[]) {
  return useQuery({
    queryKey: ["modifier_groups", itemIds],
    queryFn: async (): Promise<ModifierGroup[]> => {
      if (!itemIds.length) return [];
      const { data: groups, error: gErr } = await supabase
        .from("modifier_groups")
        .select("*")
        .in("menu_item_id", itemIds)
        .order("sort_order");
      if (gErr) throw gErr;
      if (!groups?.length) return [];

      const groupIds = groups.map((g) => g.id);
      const { data: options, error: oErr } = await supabase
        .from("modifier_options")
        .select("*")
        .in("group_id", groupIds)
        .order("sort_order");
      if (oErr) throw oErr;

      return groups.map((g) => ({
        ...g,
        type: g.type as 'radio' | 'checkbox',
        options: (options || []).filter((o) => o.group_id === g.id) as ModifierOption[],
      }));
    },
    enabled: itemIds.length > 0,
    staleTime: FIVE_MIN,
    gcTime: 10 * 60 * 1000,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await supabase
        .from("settings")
        .select("*")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      const d = data as any;
      return {
        min_order_amount: Number(d?.min_order_amount ?? 1000),
        free_delivery_threshold: Number(d?.free_delivery_threshold ?? 1500),
        city_delivery_fee: Number(d?.city_delivery_fee ?? 200),
        suburb_delivery_fee: Number(d?.suburb_delivery_fee ?? 500),
      };
    },
    staleTime: FIVE_MIN,
    gcTime: 10 * 60 * 1000,
  });
}
