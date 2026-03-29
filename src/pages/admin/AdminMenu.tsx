import { useState, useCallback, useEffect, useRef } from "react";
import { Separator } from "@/components/ui/separator";
import { useCategories, useMenuItems } from "@/hooks/useMenu";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type MenuItemRow = Database["public"]["Tables"]["menu_items"]["Row"];
type MenuItemInsert = Database["public"]["Tables"]["menu_items"]["Insert"];
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, GripVertical, Upload, X, Eye, EyeOff, HelpCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ModifierGroupsEditor } from "@/components/admin/ModifierGroupsEditor";
import { cn } from "@/lib/utils";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// ---- Zod schema for item form ----
const itemSchema = z.object({
  name: z
    .string()
    .min(2, "Введите название блюда (2–100 символов)")
    .max(100, "Введите название блюда (2–100 символов)"),
  category_id: z
    .string()
    .min(1, "Выберите категорию из списка"),
  price: z
    .string()
    .regex(/^\d+$/, "Цена должна быть от 10 до 99 999 рублей")
    .refine((v) => {
      const n = Number(v);
      return n >= 10 && n <= 99999;
    }, "Цена должна быть от 10 до 99 999 рублей"),
  weight: z
    .string()
    .optional()
    .refine((v) => !v || (/^\d+$/.test(v) && Number(v) <= 9999), {
      message: "Вес — только цифры до 9999",
    }),
  description: z.string().optional(),
  badges: z.string().optional(),
});

type ItemFormValues = z.infer<typeof itemSchema>;

// ---- Error message component ----
function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive flex items-center gap-1 mt-1">
      <span>⚠️</span> {message}
    </p>
  );
}

// ---- Help tooltip component ----
function HelpTooltip({ text }: { text: string }) {
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1}>
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] text-xs leading-relaxed">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// ---- Friendly server error helper ----
function serverErr(action = "сохранить данные") {
  toast.error(`❌ Не удалось ${action}. Проверьте интернет и попробуйте снова.`);
}

// ---- Sortable row wrapper ----
function SortableRow({ id, children }: { id: string; children: (props: { listeners: Record<string, unknown>; attributes: Record<string, unknown>; setNodeRef: (el: HTMLElement | null) => void; style: React.CSSProperties }) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative" as const,
    zIndex: isDragging ? 10 : 0,
  };
  return <>{children({ listeners, attributes, setNodeRef, style })}</>;
}

type DeleteTarget = { id: string; name: string; type: "item" | "category" };
type VisibilityFilter = "all" | "visible" | "hidden";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_MB = 5;
const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export default function AdminMenu() {
  const { data: categories = [], isLoading: catLoading } = useCategories();
  const { data: items = [], isLoading: itemsLoading } = useMenuItems();
  const qc = useQueryClient();

  const [catDialog, setCatDialog] = useState(false);
  const [catName, setCatName] = useState("");
  const [editCatId, setEditCatId] = useState<string | null>(null);

  const [itemDialog, setItemDialog] = useState(false);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Visibility filter
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>("all");

  // react-hook-form
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: { name: "", description: "", price: "", weight: "", category_id: "", badges: "" },
  });

  // Scroll to first error
  const formRef = useRef<HTMLFormElement>(null);
  const scrollToFirstError = () => {
    setTimeout(() => {
      const firstError = formRef.current?.querySelector("[data-has-error]");
      firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

  const uploadImage = async (file: File, itemId: string): Promise<string | null> => {
    const ext = file.name.split(".").pop();
    const path = `${itemId}.${ext}`;
    await supabase.storage.from("menu-images").remove([path]);
    const { error } = await supabase.storage.from("menu-images").upload(path, file, { upsert: true });
    if (error) { serverErr("загрузить фото"); return null; }
    return `${SUPABASE_URL}/storage/v1/object/public/menu-images/${path}`;
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["categories"] });
    qc.invalidateQueries({ queryKey: ["menu_items"] });
  };

  // ---- Category CRUD ----
  const saveCategory = async () => {
    if (!catName.trim()) return;
    if (editCatId) {
      const { error } = await supabase.from("categories").update({ name: catName }).eq("id", editCatId);
      if (error) { serverErr("сохранить категорию"); return; }
      toast.success("Категория обновлена");
    } else {
      const { error } = await supabase.from("categories").insert({ name: catName, sort_order: categories.length });
      if (error) { serverErr("добавить категорию"); return; }
      toast.success("Категория добавлена");
    }
    setCatDialog(false);
    setCatName("");
    setEditCatId(null);
    refreshAll();
  };

  const handleCatDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = categories.findIndex((c) => c.id === active.id);
    const newIdx = categories.findIndex((c) => c.id === over.id);
    const reordered = arrayMove(categories, oldIdx, newIdx);
    qc.setQueryData(["categories"], reordered.map((c, i) => ({ ...c, sort_order: i })));
    const results = await Promise.all(reordered.map((c, i) =>
      supabase.from("categories").update({ sort_order: i }).eq("id", c.id)
    ));
    if (results.some(r => r.error)) { serverErr("сохранить порядок"); refreshAll(); }
  }, [categories, qc]);

  // ---- Item CRUD ----
  const openItemDialog = (item?: MenuItemRow) => {
    setImageError(null);
    if (item) {
      setEditItemId(item.id);
      reset({
        name: item.name,
        description: item.description || "",
        price: String(item.price),
        weight: item.weight ? String(item.weight).replace(/\D/g, "") : "",
        category_id: item.category_id,
        badges: (item.badges || []).join(", "),
      });
      setImagePreview(item.image_url || null);
    } else {
      setEditItemId(null);
      reset({
        name: "",
        description: "",
        price: "",
        weight: "",
        category_id: categories[0]?.id || "",
        badges: "",
      });
      setImagePreview(null);
    }
    setImageFile(null);
    setItemDialog(true);
  };

  // Image file validation
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!ALLOWED_IMAGE_TYPES.includes(f.type)) {
      setImageError("Допустимые форматы: JPG, PNG, WEBP");
      e.target.value = "";
      return;
    }
    if (f.size > MAX_IMAGE_SIZE_BYTES) {
      setImageError(
        `Фото слишком большое. Максимум ${MAX_IMAGE_SIZE_MB} МБ. Сожмите фото на сайте squoosh.app`
      );
      e.target.value = "";
      return;
    }
    setImageError(null);
    setImageFile(f);
    setImagePreview(null);
  };

  const onSubmit = async (data: ItemFormValues) => {
    if (imageError) return;

    setUploading(true);
    try {
      const badgesArr = (data.badges || "").split(",").map(b => b.trim()).filter(Boolean);
      const weightVal = data.weight ? `${data.weight} гр` : null;
      const payload: Partial<MenuItemInsert> & { badges: string[] } = {
        name: data.name.trim(),
        description: data.description?.trim() || null,
        price: Number(data.price),
        weight: weightVal,
        category_id: data.category_id,
        badges: badgesArr,
      };

      if (editItemId) {
        if (imageFile) {
          const url = await uploadImage(imageFile, editItemId);
          if (url) payload.image_url = url;
        }
        const { error } = await supabase.from("menu_items").update(payload).eq("id", editItemId);
        if (error) { serverErr("сохранить блюдо"); return; }
        toast.success("✅ Блюдо обновлено");
      } else {
        const { data: inserted, error } = await supabase
          .from("menu_items")
          .insert({ ...payload, sort_order: items.length })
          .select("id")
          .single();
        if (error) { serverErr("добавить блюдо"); return; }
        if (imageFile && inserted) {
          const url = await uploadImage(imageFile, inserted.id);
          if (url) await supabase.from("menu_items").update({ image_url: url }).eq("id", inserted.id);
        }
        toast.success("✅ Блюдо добавлено");
      }
      setItemDialog(false);
      refreshAll();
    } finally {
      setUploading(false);
    }
  };

  const handleItemDragEnd = useCallback(async (event: DragEndEvent, catId: string) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const catItems = items.filter((i) => i.category_id === catId).sort((a, b) => a.sort_order - b.sort_order);
    const oldIdx = catItems.findIndex((i) => i.id === active.id);
    const newIdx = catItems.findIndex((i) => i.id === over.id);
    const reordered = arrayMove(catItems, oldIdx, newIdx);
    const results = await Promise.all(reordered.map((item, i) =>
      supabase.from("menu_items").update({ sort_order: i }).eq("id", item.id)
    ));
    if (results.some(r => r.error)) { serverErr("сохранить порядок"); }
    refreshAll();
  }, [items, qc]);

  // ---- Toggle visibility ----
  const toggleVisibility = async (id: string, currentValue: boolean) => {
    const newValue = !currentValue;
    qc.setQueryData(["menu_items", false], (old: MenuItemRow[] | undefined) =>
      old?.map((i) => i.id === id ? { ...i, is_visible: newValue } : i)
    );
    const { error } = await supabase.from("menu_items").update({ is_visible: newValue }).eq("id", id);
    if (error) {
      serverErr("изменить видимость блюда");
      refreshAll();
      return;
    }
    toast.success(newValue ? "✅ Блюдо снова в меню" : "✅ Блюдо скрыто из меню");
    refreshAll();
  };

  // ---- Unified delete with confirmation ----
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "item") {
        const { error } = await supabase.from("menu_items").delete().eq("id", deleteTarget.id);
        if (error) { serverErr("удалить блюдо"); return; }
        toast.success("✅ Блюдо удалено");
      } else {
        const { error } = await supabase.from("categories").delete().eq("id", deleteTarget.id);
        if (error) { serverErr("удалить категорию"); return; }
        toast.success("✅ Категория удалена");
      }
      refreshAll();
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  // ---- Filtered items per category ----
  const getFilteredItems = (catId: string) => {
    const catItems = items
      .filter((i) => i.category_id === catId)
      .sort((a, b) => a.sort_order - b.sort_order);

    if (visibilityFilter === "visible") return catItems.filter((i) => i.is_visible !== false);
    if (visibilityFilter === "hidden") return catItems.filter((i) => i.is_visible === false);
    return catItems;
  };

  // Only allow digits for price/weight
  const filterDigitsOnly = (e: React.FormEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    input.value = input.value.replace(/\D/g, "");
  };

  if (catLoading || itemsLoading) return <p className="text-muted-foreground">Загрузка...</p>;

  const hiddenCount = items.filter((i) => i.is_visible === false).length;

  return (
    <div className="space-y-6">
      {/* Categories */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Категории</CardTitle>
          <Dialog open={catDialog} onOpenChange={setCatDialog}>
            <DialogTrigger asChild>
              <Button size="sm" onClick={() => { setCatName(""); setEditCatId(null); }}>
                <Plus className="w-4 h-4 mr-1" /> Добавить
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editCatId ? "Редактировать" : "Новая категория"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Label>Название</Label>
                <Input value={catName} onChange={(e) => setCatName(e.target.value)} />
                <Button onClick={saveCategory} className="w-full">Сохранить</Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="space-y-2">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCatDragEnd}>
            <SortableContext items={categories.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              {categories.map((c) => (
                <SortableRow key={c.id} id={c.id}>
                  {({ listeners, attributes, setNodeRef, style }) => (
                    <div ref={setNodeRef} style={style} className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted">
                      <div className="flex items-center gap-2">
                        <button {...listeners} {...attributes} className="cursor-grab active:cursor-grabbing touch-none text-muted-foreground hover:text-foreground">
                          <GripVertical className="w-4 h-4" />
                        </button>
                        <span className="font-medium">{c.name}</span>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => { setEditCatId(c.id); setCatName(c.name); setCatDialog(true); }}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget({ id: c.id, name: c.name, type: "category" })}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  )}
                </SortableRow>
              ))}
            </SortableContext>
          </DndContext>
        </CardContent>
      </Card>

      {/* Menu Items */}
      <Card>
        <CardHeader>
          <div className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">
              Позиции меню
              {hiddenCount > 0 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                  {hiddenCount} скрыто
                </span>
              )}
            </CardTitle>
            <Button size="sm" onClick={() => openItemDialog()}>
              <Plus className="w-4 h-4 mr-1" /> Добавить
            </Button>
          </div>
          {/* Visibility filter */}
          <div className="flex gap-1.5 mt-2">
            {(["all", "visible", "hidden"] as VisibilityFilter[]).map((f) => (
              <button
                key={f}
                onClick={() => setVisibilityFilter(f)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium transition-colors",
                  visibilityFilter === f
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                {f === "all" ? "Все" : f === "visible" ? "👁 Видимые" : "🙈 Скрытые"}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {categories.map((cat) => {
            const catItems = getFilteredItems(cat.id);
            if (!catItems.length) return null;
            return (
              <div key={cat.id}>
                <h3 className="text-sm font-semibold text-muted-foreground mt-3 mb-1">{cat.name}</h3>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleItemDragEnd(e, cat.id)}>
                  <SortableContext items={catItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                    {catItems.map((item) => {
                      const isHidden = item.is_visible === false;
                      return (
                        <SortableRow key={item.id} id={item.id}>
                          {({ listeners, attributes, setNodeRef, style }) => (
                            <div
                              ref={setNodeRef}
                              style={style}
                              className={cn(
                                "flex items-center justify-between py-2 px-3 rounded-lg mb-1 transition-colors",
                                isHidden ? "bg-muted/50 opacity-60" : "bg-muted"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button {...listeners} {...attributes} className="cursor-grab active:cursor-grabbing touch-none text-muted-foreground hover:text-foreground flex-shrink-0">
                                  <GripVertical className="w-4 h-4" />
                                </button>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={cn("font-medium", isHidden && "line-through text-muted-foreground")}>
                                      {item.name}
                                    </span>
                                    {isHidden && (
                                      <span className="text-[10px] bg-muted-foreground/20 text-muted-foreground px-1.5 py-0.5 rounded-full flex-shrink-0">
                                        Скрыто из меню
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <span className="text-sm text-muted-foreground">{item.price} ₽</span>
                                    {item.weight && <span className="text-xs text-muted-foreground">({item.weight})</span>}
                                    {item.is_stopped && <span className="text-xs text-destructive">СТОП</span>}
                                    {item.badges && item.badges.length > 0 && item.badges.map((b: string) => (
                                      <span key={b} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">{b}</span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="flex gap-1 flex-shrink-0">
                                {/* Visibility toggle with tooltip */}
                                <TooltipProvider delayDuration={300}>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => toggleVisibility(item.id, !isHidden)}
                                      >
                                        {isHidden
                                          ? <EyeOff className="w-4 h-4 text-muted-foreground" />
                                          : <Eye className="w-4 h-4 text-primary" />
                                        }
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="text-xs max-w-[200px]">
                                      Блюдо останется в системе, но гости его не увидят
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                                <Button variant="ghost" size="icon" onClick={() => openItemDialog(item)}>
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteTarget({ id: item.id, name: item.name, type: "item" })}
                                >
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </SortableRow>
                      );
                    })}
                  </SortableContext>
                </DndContext>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Item Edit Dialog */}
      <Dialog open={itemDialog} onOpenChange={setItemDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editItemId ? "Редактировать блюдо" : "Новое блюдо"}</DialogTitle>
          </DialogHeader>
          <form
            ref={formRef}
            onSubmit={handleSubmit(onSubmit, scrollToFirstError)}
            className="space-y-4"
            noValidate
          >
            {/* Категория */}
            <div {...(errors.category_id ? { "data-has-error": "" } : {})}>
              <Label>Категория <span className="text-destructive">*</span></Label>
              <Controller
                name="category_id"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className={cn(errors.category_id && "border-destructive focus:ring-destructive")}>
                      <SelectValue placeholder="Выберите категорию" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError message={errors.category_id?.message} />
            </div>

            {/* Название */}
            <div {...(errors.name ? { "data-has-error": "" } : {})}>
              <Label>Название <span className="text-destructive">*</span></Label>
              <Input
                {...register("name")}
                placeholder="Например: Омлет с лососем"
                className={cn(errors.name && "border-destructive focus-visible:ring-destructive")}
              />
              <FieldError message={errors.name?.message} />
            </div>

            {/* Описание */}
            <div>
              <Label>Описание</Label>
              <Input
                {...register("description")}
                placeholder="Краткое описание блюда"
              />
            </div>

            {/* Цена и Вес */}
            <div className="flex gap-3">
              <div className="flex-1" {...(errors.price ? { "data-has-error": "" } : {})}>
                <Label>Цена (₽) <span className="text-destructive">*</span></Label>
                <Input
                  {...register("price")}
                  inputMode="numeric"
                  placeholder="350"
                  onInput={filterDigitsOnly}
                  className={cn(errors.price && "border-destructive focus-visible:ring-destructive")}
                />
                <FieldError message={errors.price?.message} />
              </div>
              <div className="flex-1" {...(errors.weight ? { "data-has-error": "" } : {})}>
                <div className="flex items-center gap-1.5 mb-1">
                  <Label className="mb-0">Вес порции (гр)</Label>
                  <HelpTooltip text="Укажите вес одной порции в граммах. Например: 250" />
                </div>
                <Input
                  {...register("weight")}
                  inputMode="numeric"
                  placeholder="250"
                  onInput={filterDigitsOnly}
                  className={cn(errors.weight && "border-destructive focus-visible:ring-destructive")}
                />
                <FieldError message={errors.weight?.message} />
              </div>
            </div>

            {/* Бейджи */}
            <div>
              <Label>Бейджи (через запятую)</Label>
              <Input
                {...register("badges")}
                placeholder="Хит, Новинка, Острое, Веган, Сезонное"
              />
            </div>

            {/* Фото */}
            <div {...(imageError ? { "data-has-error": "" } : {})}>
              <div className="flex items-center gap-1.5 mb-1">
                <Label className="mb-0">Фото блюда</Label>
                <HelpTooltip text="Квадратное фото, минимум 400×400 пикселей, не более 5 МБ. Форматы: JPG, PNG, WEBP" />
              </div>
              <div className="mt-1 space-y-2">
                {(imagePreview || imageFile) && (
                  <div className="relative w-full h-40 rounded-lg overflow-hidden border border-border">
                    <img
                      src={imageFile ? URL.createObjectURL(imageFile) : imagePreview!}
                      alt="Превью"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      className="absolute top-1 right-1 bg-background/80 rounded-full p-1 hover:bg-destructive hover:text-destructive-foreground transition-colors"
                      onClick={() => { setImageFile(null); setImagePreview(null); setImageError(null); }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <label className={cn(
                  "flex items-center gap-2 cursor-pointer px-3 py-2 rounded-md border border-dashed transition-colors text-sm",
                  imageError
                    ? "border-destructive text-destructive"
                    : "border-border text-muted-foreground hover:border-primary hover:text-foreground"
                )}>
                  <Upload className="w-4 h-4" />
                  {imagePreview || imageFile ? "Заменить фото" : "Загрузить фото (JPG, PNG, WEBP, до 5 МБ)"}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={handleImageChange}
                  />
                </label>
                {imageError && (
                  <p className="text-xs text-destructive flex items-start gap-1">
                    <span className="flex-shrink-0">⚠️</span>
                    <span>
                      {imageError}{" "}
                      {imageError.includes("squoosh") && (
                        <a
                          href="https://squoosh.app"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-medium"
                        >
                          squoosh.app
                        </a>
                      )}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <Button type="submit" disabled={isSubmitting || uploading} className="w-full">
              {isSubmitting || uploading ? "⏳ Сохранение..." : "Сохранить"}
            </Button>

            {editItemId && (
              <>
                <Separator className="my-4" />
                <ModifierGroupsEditor menuItemId={editItemId} />
              </>
            )}
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-lg">
              <span>🗑️</span>
              {deleteTarget?.type === "item" ? "Удалить блюдо?" : "Удалить категорию?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed">
              Вы уверены, что хотите удалить{" "}
              <span className="font-semibold text-foreground">«{deleteTarget?.name}»</span>?{" "}
              Это действие нельзя отменить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex gap-2 sm:gap-2">
            <AlertDialogCancel disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Отмена
            </AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleting}
              className="min-w-[120px]"
            >
              {deleting ? "⏳ Удаляем..." : "Да, удалить"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
