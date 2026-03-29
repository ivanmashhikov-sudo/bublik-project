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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  TrendingDown,
  DollarSign,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  History,
  Search,
} from "lucide-react";

interface InventoryItem {
  id: string;
  name: string;
  unit: string;
  current_stock: number;
  min_stock: number;
  cost_per_unit: number;
  supplier: string | null;
  category_id: string | null;
  is_active: boolean;
  last_restocked_at: string | null;
  inventory_categories?: { id: string; name: string };
  is_low_stock?: boolean;
}

interface Category {
  id: string;
  name: string;
  sort_order: number;
}

interface Movement {
  id: string;
  item_id: string;
  movement_type: string;
  quantity: number;
  reason: string | null;
  created_at: string;
}

interface Stats {
  total_items: number;
  low_stock_count: number;
  total_value: number;
}

export default function AdminInventory() {
  const qc = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showLowStock, setShowLowStock] = useState(false);
  const [isItemOpen, setIsItemOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [itemHistory, setItemHistory] = useState<Movement[]>([]);

  const [form, setForm] = useState({
    name: "",
    category_id: "",
    unit: "шт",
    min_stock: 0,
    cost_per_unit: 0,
    supplier: "",
  });

  const [adjustForm, setAdjustForm] = useState({
    quantity: "",
    movement_type: "in" as "in" | "out" | "adjustment",
    reason: "",
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["inventory", selectedCategory, showLowStock],
    queryFn: async () => {
      const params = new URLSearchParams({ action: "list" });
      if (selectedCategory !== "all") params.set("category", selectedCategory);
      if (showLowStock) params.set("low_stock", "true");
      const { data } = await supabase.functions.invoke(`inventory?${params}`);
      return data as { items: InventoryItem[]; categories: Category[]; low_stock_count: number };
    },
  });

  const { data: statsData } = useQuery({
    queryKey: ["inventory_stats"],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("inventory?action=stats");
      return data as { stats: Stats };
    },
  });

  const items = data?.items || [];
  const categories = data?.categories || [];
  const stats = statsData?.stats;

  const filteredItems = search
    ? items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
    : items;

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.functions.invoke("inventory", {
        method: "POST",
        body: { ...form, category_id: form.category_id || null },
      });
      return data;
    },
    onSuccess: () => {
      toast.success("Товар добавлен");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["inventory_stats"] });
      closeItemModal();
    },
    onError: () => toast.error("Ошибка"),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingItem) return;
      const { data } = await supabase.functions.invoke(`inventory?id=${editingItem.id}`, {
        method: "PUT",
        body: { ...form, category_id: form.category_id || null },
      });
      return data;
    },
    onSuccess: () => {
      toast.success("Товар обновлён");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      closeItemModal();
    },
    onError: () => toast.error("Ошибка"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await supabase.functions.invoke(`inventory?id=${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      toast.success("Товар удалён");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["inventory_stats"] });
    },
  });

  const adjustMutation = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.functions.invoke("inventory?action=adjust", {
        method: "POST",
        body: {
          item_id: selectedItem?.id,
          quantity: parseFloat(adjustForm.quantity) || 0,
          movement_type: adjustForm.movement_type,
          reason: adjustForm.reason || null,
        },
      });
      return data;
    },
    onSuccess: () => {
      toast.success("Остаток обновлён");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["inventory_stats"] });
      setIsAdjustOpen(false);
      setAdjustForm({ quantity: "", movement_type: "in", reason: "" });
    },
    onError: () => toast.error("Ошибка"),
  });

  const openEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      name: item.name,
      category_id: item.category_id || "",
      unit: item.unit,
      min_stock: item.min_stock,
      cost_per_unit: item.cost_per_unit,
      supplier: item.supplier || "",
    });
    setIsItemOpen(true);
  };

  const openAdjust = async (item: InventoryItem) => {
    setSelectedItem(item);
    setAdjustForm({ quantity: "", movement_type: "in", reason: "" });
    setIsAdjustOpen(true);

    const { data } = await supabase.functions.invoke(`inventory?id=${item.id}`);
    if (data?.movements) {
      setItemHistory(data.movements);
    }
  };

  const openHistory = async (item: InventoryItem) => {
    setSelectedItem(item);
    const { data } = await supabase.functions.invoke(`inventory?id=${item.id}`);
    setItemHistory(data?.movements || []);
    setIsHistoryOpen(true);
  };

  const closeItemModal = () => {
    setIsItemOpen(false);
    setEditingItem(null);
    setForm({ name: "", category_id: "", unit: "шт", min_stock: 0, cost_per_unit: 0, supplier: "" });
  };

  if (isLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Складской учёт</h2>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button onClick={() => { setEditingItem(null); setIsItemOpen(true); }} size="sm" className="gap-1">
            <Plus className="w-4 h-4" /> Добавить
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Package className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Товаров</p>
              <p className="font-bold text-xl">{stats?.total_items || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={stats?.low_stock_count ? "border-orange-500" : ""}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${stats?.low_stock_count ? "bg-orange-500/10" : "bg-muted"}`}>
              <AlertTriangle className={`w-5 h-5 ${stats?.low_stock_count ? "text-orange-600" : "text-muted-foreground"}`} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Мало на складе</p>
              <p className={`font-bold text-xl ${stats?.low_stock_count ? "text-orange-600" : ""}`}>
                {stats?.low_stock_count || 0}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Общая стоимость</p>
              <p className="font-bold text-xl">{((stats?.total_value) || 0).toLocaleString()} ₽</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Поиск..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Категория" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все категории</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={showLowStock ? "default" : "outline"}
          size="sm"
          onClick={() => setShowLowStock(!showLowStock)}
          className={showLowStock ? "" : "gap-1"}
        >
          <AlertTriangle className="w-4 h-4" />
          {showLowStock ? "Показать все" : "Мало на складе"}
        </Button>
      </div>

      {/* Items Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-medium">Название</th>
                  <th className="text-left p-3 font-medium">Категория</th>
                  <th className="text-right p-3 font-medium">Остаток</th>
                  <th className="text-right p-3 font-medium">Мин.</th>
                  <th className="text-right p-3 font-medium">Цена</th>
                  <th className="text-right p-3 font-medium">Действия</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      Нет товаров
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className={`border-b ${item.is_low_stock ? "bg-orange-500/5" : ""}`}>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{item.name}</span>
                          {item.is_low_stock && (
                            <Badge variant="outline" className="text-orange-600 border-orange-500/50 text-xs">
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              Мало
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {item.inventory_categories?.name || "—"}
                      </td>
                      <td className="p-3 text-right">
                        <span className={`font-bold ${item.is_low_stock ? "text-orange-600" : ""}`}>
                          {item.current_stock} {item.unit}
                        </span>
                      </td>
                      <td className="p-3 text-right text-muted-foreground">
                        {item.min_stock} {item.unit}
                      </td>
                      <td className="p-3 text-right">
                        {item.cost_per_unit} ₽
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openAdjust(item)}
                            title="Изменить остаток"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openHistory(item)}
                            title="История"
                          >
                            <History className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => deleteMutation.mutate(item.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add/Edit Item Dialog */}
      <Dialog open={isItemOpen} onOpenChange={setIsItemOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? "Редактировать товар" : "Новый товар"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Название</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Например: Мука пшеничная"
              />
            </div>
            <div className="space-y-2">
              <Label>Категория</Label>
              <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Выберите категорию" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Единица измерения</Label>
                <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="шт">Штук</SelectItem>
                    <SelectItem value="кг">Килограмм</SelectItem>
                    <SelectItem value="л">Литр</SelectItem>
                    <SelectItem value="уп">Упаковка</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Мин. остаток</Label>
                <Input
                  type="number"
                  min="0"
                  value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: parseFloat(e.target.value) || 0 })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Цена за единицу</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.cost_per_unit}
                  onChange={(e) => setForm({ ...form, cost_per_unit: parseFloat(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2">
                <Label>Поставщик</Label>
                <Input
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  placeholder="Название"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeItemModal}>Отмена</Button>
            <Button
              onClick={() => editingItem ? updateMutation.mutate() : createMutation.mutate()}
              disabled={!form.name}
            >
              {editingItem ? "Сохранить" : "Добавить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust Stock Dialog */}
      <Dialog open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Изменить остаток: {selectedItem?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="bg-muted rounded-lg p-4 text-center">
              <p className="text-sm text-muted-foreground">Текущий остаток</p>
              <p className="text-3xl font-bold">
                {selectedItem?.current_stock} {selectedItem?.unit}
              </p>
            </div>
            <div className="space-y-2">
              <Label>Тип операции</Label>
              <Select
                value={adjustForm.movement_type}
                onValueChange={(v) => setAdjustForm({ ...adjustForm, movement_type: v as any })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in">
                    <span className="flex items-center gap-2">
                      <ArrowDownToLine className="w-4 h-4 text-green-600" /> Поступление
                    </span>
                  </SelectItem>
                  <SelectItem value="out">
                    <span className="flex items-center gap-2">
                      <ArrowUpFromLine className="w-4 h-4 text-red-600" /> Списание
                    </span>
                  </SelectItem>
                  <SelectItem value="adjustment">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4" /> Установить остаток
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>
                {adjustForm.movement_type === "adjustment" ? "Новый остаток" : "Количество"}
              </Label>
              <Input
                type="number"
                min="0"
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label>Причина / комментарий</Label>
              <Input
                value={adjustForm.reason}
                onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                placeholder="Необязательно"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAdjustOpen(false)}>Отмена</Button>
            <Button
              variant={adjustForm.movement_type === "out" ? "destructive" : "default"}
              onClick={() => adjustMutation.mutate()}
              disabled={!adjustForm.quantity}
            >
              Подтвердить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>История: {selectedItem?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {itemHistory.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">Нет записей</p>
            ) : (
              itemHistory.map((mov) => (
                <div
                  key={mov.id}
                  className={`flex items-center justify-between p-3 rounded-lg border ${
                    mov.movement_type === "in" ? "bg-green-500/5 border-green-500/20" :
                    mov.movement_type === "out" ? "bg-red-500/5 border-red-500/20" :
                    "bg-muted"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {mov.movement_type === "in" && <ArrowDownToLine className="w-4 h-4 text-green-600" />}
                    {mov.movement_type === "out" && <ArrowUpFromLine className="w-4 h-4 text-red-600" />}
                    {mov.movement_type === "adjustment" && <RefreshCw className="w-4 h-4" />}
                    <div>
                      <p className="text-sm font-medium">
                        {mov.movement_type === "in" ? "Поступление" :
                         mov.movement_type === "out" ? "Списание" : "Корректировка"}
                      </p>
                      {mov.reason && <p className="text-xs text-muted-foreground">{mov.reason}</p>}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold ${
                      mov.movement_type === "in" ? "text-green-600" :
                      mov.movement_type === "out" ? "text-red-600" : ""
                    }`}>
                      {mov.movement_type === "out" ? "-" : ""}{mov.quantity} {selectedItem?.unit}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(mov.created_at).toLocaleString("ru-RU")}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsHistoryOpen(false)}>Закрыть</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
