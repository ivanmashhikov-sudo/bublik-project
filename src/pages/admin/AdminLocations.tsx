import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { 
  Store, 
  Clock, 
  Image,
  Plus, 
  Pencil, 
  Trash2, 
  Save,
  MapPin,
  Phone,
  GripVertical
} from "lucide-react";

interface Location {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  phone_2: string | null;
  short_name: string | null;
  is_open: boolean;
  is_active: boolean;
  sort_order: number;
  image_url: string | null;
  latitude: number | null;
  longitude: number | null;
  accepts_pizza: boolean | null;
  location_schedule: Schedule[];
}

interface Schedule {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_working: boolean;
}

interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link: string | null;
  button_text: string | null;
  is_active: boolean;
  sort_order: number;
  start_date: string | null;
  end_date: string | null;
}

const DAY_NAMES = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export default function AdminLocations() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [locations, setLocations] = useState<Location[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);

  // Location dialog
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [locationForm, setLocationForm] = useState({
    name: "",
    address: "",
    phone: "",
    phone_2: "",
    short_name: "",
    is_open: true,
    is_active: true,
    sort_order: 0,
    image_url: "",
    latitude: "",
    longitude: "",
    accepts_pizza: false,
  });
  const [schedule, setSchedule] = useState<Schedule[]>([]);

  // Banner dialog
  const [bannerDialogOpen, setBannerDialogOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [bannerForm, setBannerForm] = useState({
    title: "",
    subtitle: "",
    image_url: "",
    link: "",
    button_text: "",
    is_active: true,
    sort_order: 0,
  });

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      window.location.href = "/admin/login";
      return;
    }
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin, authLoading]);

  async function loadData() {
    setLoading(true);
    try {
      const [locationsRes, bannersRes] = await Promise.all([
        supabase.functions.invoke("manage-locations", { method: "GET", path: "locations" }),
        supabase.functions.invoke("manage-locations", { method: "GET", path: "banners" }),
      ]);

      if (locationsRes.data) setLocations(locationsRes.data);
      if (bannersRes.data) setBanners(bannersRes.data);
    } catch (error) {
      console.error("Load error:", error);
      toast.error("Ошибка загрузки");
    }
    setLoading(false);
  }

  // Location functions
  function openLocationDialog(location?: Location) {
    if (location) {
      setEditingLocation(location);
      setLocationForm({
        name: location.name || "",
        address: location.address || "",
        phone: location.phone || "",
        phone_2: location.phone_2 || "",
        short_name: location.short_name || "",
        is_open: location.is_open,
        is_active: location.is_active,
        sort_order: location.sort_order || 0,
        image_url: location.image_url || "",
        latitude: location.latitude?.toString() || "",
        longitude: location.longitude?.toString() || "",
        accepts_pizza: location.accepts_pizza || false,
      });
      setSchedule(location.location_schedule || []);
    } else {
      setEditingLocation(null);
      setLocationForm({
        name: "",
        address: "",
        phone: "",
        phone_2: "",
        short_name: "",
        is_open: true,
        is_active: true,
        sort_order: 0,
        image_url: "",
        latitude: "",
        longitude: "",
        accepts_pizza: false,
      });
      setSchedule(
        Array.from({ length: 7 }, (_, i) => ({
          day_of_week: i,
          open_time: "08:00",
          close_time: "18:00",
          is_working: true,
        }))
      );
    }
    setLocationDialogOpen(true);
  }

  async function saveLocation() {
    try {
      const payload = {
        ...locationForm,
        latitude: locationForm.latitude ? parseFloat(locationForm.latitude) : null,
        longitude: locationForm.longitude ? parseFloat(locationForm.longitude) : null,
      };

      let locationId = editingLocation?.id;

      if (editingLocation) {
        await supabase.functions.invoke("manage-locations", {
          method: "PUT",
          path: `locations/${editingLocation.id}`,
          body: payload,
        });
      } else {
        const result = await supabase.functions.invoke("manage-locations", {
          method: "POST",
          path: "locations",
          body: payload,
        });
        if (result.data?.id) locationId = result.data.id;
      }

      if (locationId) {
        await supabase.functions.invoke("manage-locations", {
          method: "PUT",
          path: "schedule",
          body: { location_id: locationId, schedule },
        });
      }

      toast.success(editingLocation ? "Точка обновлена" : "Точка создана");
      setLocationDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error("Ошибка сохранения");
    }
  }

  async function deleteLocation(id: string) {
    if (!confirm("Удалить эту точку?")) return;
    try {
      await supabase.functions.invoke("manage-locations", {
        method: "DELETE",
        path: `locations/${id}`,
      });
      toast.success("Точка удалена");
      loadData();
    } catch (error) {
      toast.error("Ошибка удаления");
    }
  }

  // Banner functions
  function openBannerDialog(banner?: Banner) {
    if (banner) {
      setEditingBanner(banner);
      setBannerForm({
        title: banner.title || "",
        subtitle: banner.subtitle || "",
        image_url: banner.image_url || "",
        link: banner.link || "",
        button_text: banner.button_text || "",
        is_active: banner.is_active,
        sort_order: banner.sort_order || 0,
      });
    } else {
      setEditingBanner(null);
      setBannerForm({
        title: "",
        subtitle: "",
        image_url: "",
        link: "",
        button_text: "Заказать",
        is_active: true,
        sort_order: banners.length,
      });
    }
    setBannerDialogOpen(true);
  }

  async function saveBanner() {
    try {
      const payload = { ...bannerForm };

      if (editingBanner) {
        await supabase.functions.invoke("manage-locations", {
          method: "PUT",
          path: `banners/${editingBanner.id}`,
          body: payload,
        });
      } else {
        await supabase.functions.invoke("manage-locations", {
          method: "POST",
          path: "banners",
          body: payload,
        });
      }

      toast.success(editingBanner ? "Баннер обновлён" : "Баннер создан");
      setBannerDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error("Ошибка сохранения");
    }
  }

  async function deleteBanner(id: string) {
    if (!confirm("Удалить этот баннер?")) return;
    try {
      await supabase.functions.invoke("manage-locations", {
        method: "DELETE",
        path: `banners/${id}`,
      });
      toast.success("Баннер удалён");
      loadData();
    } catch (error) {
      toast.error("Ошибка удаления");
    }
  }

  function updateSchedule(index: number, field: keyof Schedule, value: any) {
    const newSchedule = [...schedule];
    newSchedule[index] = { ...newSchedule[index], [field]: value };
    setSchedule(newSchedule);
  }

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!isAdmin) return null;

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Store className="w-6 h-6" />
          Точки и контент
        </h1>
        <p className="text-muted-foreground">Управление точками, графиком работы и баннерами</p>
      </div>

      <Tabs defaultValue="locations" className="space-y-4">
        <TabsList>
          <TabsTrigger value="locations" className="gap-2">
            <MapPin className="w-4 h-4" />
            Точки
          </TabsTrigger>
          <TabsTrigger value="banners" className="gap-2">
            <Image className="w-4 h-4" />
            Баннеры
          </TabsTrigger>
        </TabsList>

        {/* Locations Tab */}
        <TabsContent value="locations" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={locationDialogOpen} onOpenChange={setLocationDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => openLocationDialog()}>
                  <Plus className="w-4 h-4 mr-2" />
                  Добавить точку
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {editingLocation ? "Редактировать точку" : "Новая точка"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-6 py-4">
                  {/* Basic Info */}
                  <div className="space-y-4">
                    <h3 className="font-medium">Основная информация</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Название *</Label>
                        <Input
                          value={locationForm.name}
                          onChange={(e) => setLocationForm({ ...locationForm, name: e.target.value })}
                          placeholder="Кафе Бублик на Троицкой"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Короткое название</Label>
                        <Input
                          value={locationForm.short_name}
                          onChange={(e) => setLocationForm({ ...locationForm, short_name: e.target.value })}
                          placeholder="Троицкая"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Адрес *</Label>
                      <Input
                        value={locationForm.address}
                        onChange={(e) => setLocationForm({ ...locationForm, address: e.target.value })}
                        placeholder="ул. Свято-Троицкий бульвар, 15"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Телефон</Label>
                        <Input
                          value={locationForm.phone}
                          onChange={(e) => setLocationForm({ ...locationForm, phone: e.target.value })}
                          placeholder="+79001234567"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Доп. телефон</Label>
                        <Input
                          value={locationForm.phone_2}
                          onChange={(e) => setLocationForm({ ...locationForm, phone_2: e.target.value })}
                          placeholder="+79001234568"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Широта</Label>
                        <Input
                          value={locationForm.latitude}
                          onChange={(e) => setLocationForm({ ...locationForm, latitude: e.target.value })}
                          placeholder="50.595414"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Долгота</Label>
                        <Input
                          value={locationForm.longitude}
                          onChange={(e) => setLocationForm({ ...locationForm, longitude: e.target.value })}
                          placeholder="36.587277"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Settings */}
                  <div className="space-y-4">
                    <h3 className="font-medium">Настройки</h3>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={locationForm.is_open}
                          onCheckedChange={(v) => setLocationForm({ ...locationForm, is_open: v })}
                        />
                        <Label>Открыта сейчас</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={locationForm.is_active}
                          onCheckedChange={(v) => setLocationForm({ ...locationForm, is_active: v })}
                        />
                        <Label>Активна</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={locationForm.accepts_pizza}
                          onCheckedChange={(v) => setLocationForm({ ...locationForm, accepts_pizza: v })}
                        />
                        <Label>Пицца</Label>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Порядок сортировки</Label>
                      <Input
                        type="number"
                        value={locationForm.sort_order}
                        onChange={(e) => setLocationForm({ ...locationForm, sort_order: parseInt(e.target.value) || 0 })}
                        className="w-32"
                      />
                    </div>
                  </div>

                  {/* Schedule */}
                  <div className="space-y-4">
                    <h3 className="font-medium flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Часы работы
                    </h3>
                    <div className="space-y-2">
                      {schedule.map((s, i) => (
                        <div key={s.day_of_week} className="flex items-center gap-4">
                          <span className="w-12 font-medium">{DAY_NAMES[s.day_of_week]}</span>
                          <Switch
                            checked={s.is_working}
                            onCheckedChange={(v) => updateSchedule(i, "is_working", v)}
                          />
                          {s.is_working ? (
                            <>
                              <Input
                                type="time"
                                value={s.open_time}
                                onChange={(e) => updateSchedule(i, "open_time", e.target.value)}
                                className="w-32"
                              />
                              <span>—</span>
                              <Input
                                type="time"
                                value={s.close_time}
                                onChange={(e) => updateSchedule(i, "close_time", e.target.value)}
                                className="w-32"
                              />
                            </>
                          ) : (
                            <span className="text-muted-foreground">Выходной</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setLocationDialogOpen(false)}>
                    Отмена
                  </Button>
                  <Button onClick={saveLocation} disabled={!locationForm.name || !locationForm.address}>
                    <Save className="w-4 h-4 mr-2" />
                    Сохранить
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {locations.map((location) => (
              <Card key={location.id} className="relative">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">{location.name}</CardTitle>
                      <p className="text-sm text-muted-foreground">{location.address}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openLocationDialog(location)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => deleteLocation(location.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {location.phone && (
                    <div className="flex items-center gap-2 text-sm">
                      <Phone className="w-4 h-4 text-muted-foreground" />
                      <span>{location.phone}</span>
                    </div>
                  )}
                  <div className="flex gap-2 flex-wrap">
                    <Badge variant={location.is_open ? "default" : "secondary"}>
                      {location.is_open ? "Открыта" : "Закрыта"}
                    </Badge>
                    <Badge variant={location.is_active ? "default" : "outline"}>
                      {location.is_active ? "Активна" : "Неактивна"}
                    </Badge>
                    {location.accepts_pizza && <Badge>🍕 Пицца</Badge>}
                  </div>
                  {/* Schedule preview */}
                  <div className="text-xs text-muted-foreground">
                    <Clock className="w-3 h-3 inline mr-1" />
                    {location.location_schedule?.slice(1, 6).map((s) => (
                      <span key={s.day_of_week}>
                        {DAY_NAMES[s.day_of_week]}: {s.is_working ? `${s.open_time?.slice(0,5)}-${s.close_time?.slice(0,5)}` : "вых"}
                        {" "}
                      </span>
                    ))}
                    <span className="font-medium">
                      {DAY_NAMES[0]}: {location.location_schedule?.[0]?.is_working 
                        ? `${location.location_schedule?.[0]?.open_time?.slice(0,5)}-${location.location_schedule?.[0]?.close_time?.slice(0,5)}`
                        : "вых"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {locations.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              Нет точек. Добавьте первую точку.
            </div>
          )}
        </TabsContent>

        {/* Banners Tab */}
        <TabsContent value="banners" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={bannerDialogOpen} onOpenChange={setBannerDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => openBannerDialog()}>
                  <Plus className="w-4 h-4 mr-2" />
                  Добавить баннер
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>
                    {editingBanner ? "Редактировать баннер" : "Новый баннер"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Заголовок *</Label>
                    <Input
                      value={bannerForm.title}
                      onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                      placeholder="Акция на пиццу!"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Подзаголовок</Label>
                    <Input
                      value={bannerForm.subtitle}
                      onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
                      placeholder="Скидка 20% только сегодня"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>URL картинки *</Label>
                    <Input
                      value={bannerForm.image_url}
                      onChange={(e) => setBannerForm({ ...bannerForm, image_url: e.target.value })}
                      placeholder="https://images.unsplash.com/..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Ссылка при клике</Label>
                    <Input
                      value={bannerForm.link}
                      onChange={(e) => setBannerForm({ ...bannerForm, link: e.target.value })}
                      placeholder="/category/pizza"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Текст кнопки</Label>
                    <Input
                      value={bannerForm.button_text}
                      onChange={(e) => setBannerForm({ ...bannerForm, button_text: e.target.value })}
                      placeholder="Заказать"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={bannerForm.is_active}
                        onCheckedChange={(v) => setBannerForm({ ...bannerForm, is_active: v })}
                      />
                      <Label>Активен</Label>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setBannerDialogOpen(false)}>
                    Отмена
                  </Button>
                  <Button onClick={saveBanner} disabled={!bannerForm.title || !bannerForm.image_url}>
                    <Save className="w-4 h-4 mr-2" />
                    Сохранить
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {banners.map((banner) => (
              <Card key={banner.id}>
                <div className="aspect-[3/1] relative overflow-hidden rounded-t-lg">
                  <img
                    src={banner.image_url}
                    alt={banner.title}
                    className="w-full h-full object-cover"
                  />
                  {!banner.is_active && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <Badge variant="secondary">Неактивен</Badge>
                    </div>
                  )}
                </div>
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-medium">{banner.title}</h3>
                      {banner.subtitle && (
                        <p className="text-sm text-muted-foreground">{banner.subtitle}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openBannerDialog(banner)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => deleteBanner(banner.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {banners.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              Нет баннеров. Добавьте первый баннер.
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
