import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { 
  Store, 
  Building2, 
  CreditCard, 
  Package, 
  Plus, 
  Pencil, 
  Trash2, 
  Save,
  X,
  Check
} from "lucide-react";

interface LegalEntity {
  id: string;
  name: string;
  inn: string | null;
  kpp: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  bank_name: string | null;
  bank_account: string | null;
  bank_bik: string | null;
  created_at: string;
}

interface ProductType {
  id: string;
  name: string;
  slug: string;
  priority: number;
}

interface LocationWithEntity {
  id: string;
  name: string;
  address: string;
  short_name: string | null;
  is_open: boolean;
  legal_entity_id: string | null;
  vtb_shop_id: string | null;
  legal_entities: { id: string; name: string } | null;
  location_product_types: { location_id: string; product_types: ProductType }[];
}

export default function AdminCashRegisters() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [legalEntities, setLegalEntities] = useState<LegalEntity[]>([]);
  const [locations, setLocations] = useState<LocationWithEntity[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialogs
  const [entityDialogOpen, setEntityDialogOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<LegalEntity | null>(null);
  const [entityForm, setEntityForm] = useState({
    name: "",
    inn: "",
    kpp: "",
    address: "",
    phone: "",
    email: "",
    bank_name: "ВТБ",
    bank_account: "",
    bank_bik: "044030707",
  });

  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationWithEntity | null>(null);
  const [locationForm, setLocationForm] = useState({
    legal_entity_id: "",
    vtb_shop_id: "",
    product_type_ids: [] as string[],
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
      const [entitiesRes, locationsRes, typesRes] = await Promise.all([
        supabase.functions.invoke("manage-cash-registers", { 
          method: "GET",
          path: "legal-entities" 
        }),
        supabase.functions.invoke("manage-cash-registers", { 
          method: "GET",
          path: "locations-with-entities" 
        }),
        supabase.functions.invoke("manage-cash-registers", { 
          method: "GET",
          path: "product-types" 
        }),
      ]);

      if (entitiesRes.data) setLegalEntities(entitiesRes.data);
      if (locationsRes.data) setLocations(locationsRes.data);
      if (typesRes.data) setProductTypes(typesRes.data);
    } catch (error) {
      console.error("Load error:", error);
      toast.error("Ошибка загрузки данных");
    }
    setLoading(false);
  }

  function openEntityDialog(entity?: LegalEntity) {
    if (entity) {
      setEditingEntity(entity);
      setEntityForm({
        name: entity.name || "",
        inn: entity.inn || "",
        kpp: entity.kpp || "",
        address: entity.address || "",
        phone: entity.phone || "",
        email: entity.email || "",
        bank_name: entity.bank_name || "ВТБ",
        bank_account: entity.bank_account || "",
        bank_bik: entity.bank_bik || "044030707",
      });
    } else {
      setEditingEntity(null);
      setEntityForm({
        name: "",
        inn: "",
        kpp: "",
        address: "",
        phone: "",
        email: "",
        bank_name: "ВТБ",
        bank_account: "",
        bank_bik: "044030707",
      });
    }
    setEntityDialogOpen(true);
  }

  async function saveEntity() {
    try {
      const payload = {
        ...entityForm,
        inn: entityForm.inn || null,
        kpp: entityForm.kpp || null,
        address: entityForm.address || null,
        phone: entityForm.phone || null,
        email: entityForm.email || null,
        bank_account: entityForm.bank_account || null,
      };

      if (editingEntity) {
        await supabase.functions.invoke("manage-cash-registers", {
          method: "PUT",
          path: `legal-entities/${editingEntity.id}`,
          body: payload,
        });
        toast.success("Юрлицо обновлено");
      } else {
        await supabase.functions.invoke("manage-cash-registers", {
          method: "POST",
          path: "legal-entities",
          body: payload,
        });
        toast.success("Юрлицо создано");
      }
      setEntityDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error("Ошибка сохранения");
    }
  }

  async function deleteEntity(id: string) {
    if (!confirm("Удалить это юрлицо?")) return;
    try {
      await supabase.functions.invoke("manage-cash-registers", {
        method: "DELETE",
        path: `legal-entities/${id}`,
      });
      toast.success("Юрлицо удалено");
      loadData();
    } catch (error) {
      toast.error("Ошибка удаления");
    }
  }

  function openLocationDialog(location: LocationWithEntity) {
    setEditingLocation(location);
    setLocationForm({
      legal_entity_id: location.legal_entity_id || "",
      vtb_shop_id: location.vtb_shop_id || "",
      product_type_ids: location.location_product_types?.map(lt => lt.product_types.id) || [],
    });
    setLocationDialogOpen(true);
  }

  async function saveLocation() {
    try {
      await supabase.functions.invoke("manage-cash-registers", {
        method: "PUT",
        path: "location-entity",
        body: {
          location_id: editingLocation!.id,
          legal_entity_id: locationForm.legal_entity_id || null,
          vtb_shop_id: locationForm.vtb_shop_id || null,
        },
      });

      await supabase.functions.invoke("manage-cash-registers", {
        method: "PUT",
        path: "location-product-types",
        body: {
          location_id: editingLocation!.id,
          product_type_ids: locationForm.product_type_ids,
        },
      });

      toast.success("Настройки точки сохранены");
      setLocationDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error("Ошибка сохранения");
    }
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <CreditCard className="w-6 h-6" />
            Кассы и юрлица
          </h1>
          <p className="text-muted-foreground">Управление точками, кассами ВТБ и типами товаров</p>
        </div>
      </div>

      {/* Legal Entities Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              <CardTitle>Юридические лица</CardTitle>
            </div>
            <Dialog open={entityDialogOpen} onOpenChange={setEntityDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => openEntityDialog()}>
                  <Plus className="w-4 h-4 mr-2" />
                  Добавить юрлицо
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>
                    {editingEntity ? "Редактировать юрлицо" : "Новое юрлицо"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Название *</Label>
                    <Input
                      value={entityForm.name}
                      onChange={(e) => setEntityForm({ ...entityForm, name: e.target.value })}
                      placeholder="ИП Петров А.С."
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>ИНН</Label>
                      <Input
                        value={entityForm.inn}
                        onChange={(e) => setEntityForm({ ...entityForm, inn: e.target.value })}
                        placeholder="312345678901"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>КПП</Label>
                      <Input
                        value={entityForm.kpp}
                        onChange={(e) => setEntityForm({ ...entityForm, kpp: e.target.value })}
                        placeholder="312301001"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Адрес</Label>
                    <Input
                      value={entityForm.address}
                      onChange={(e) => setEntityForm({ ...entityForm, address: e.target.value })}
                      placeholder="Юр. адрес"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Телефон</Label>
                      <Input
                        value={entityForm.phone}
                        onChange={(e) => setEntityForm({ ...entityForm, phone: e.target.value })}
                        placeholder="+79001234567"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Email</Label>
                      <Input
                        value={entityForm.email}
                        onChange={(e) => setEntityForm({ ...entityForm, email: e.target.value })}
                        placeholder="email@example.com"
                      />
                    </div>
                  </div>
                  <div className="border-t pt-4">
                    <Label className="text-muted-foreground">Банковские реквизиты (ВТБ)</Label>
                  </div>
                  <div className="space-y-2">
                    <Label>Название банка</Label>
                    <Input
                      value={entityForm.bank_name}
                      onChange={(e) => setEntityForm({ ...entityForm, bank_name: e.target.value })}
                      placeholder="ВТБ"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>БИК</Label>
                      <Input
                        value={entityForm.bank_bik}
                        onChange={(e) => setEntityForm({ ...entityForm, bank_bik: e.target.value })}
                        placeholder="044030707"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Расчётный счёт</Label>
                      <Input
                        value={entityForm.bank_account}
                        onChange={(e) => setEntityForm({ ...entityForm, bank_account: e.target.value })}
                        placeholder="40802810000000000001"
                      />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEntityDialogOpen(false)}>
                    Отмена
                  </Button>
                  <Button onClick={saveEntity} disabled={!entityForm.name}>
                    <Save className="w-4 h-4 mr-2" />
                    Сохранить
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <CardDescription>
            Юрлица для привязки к точкам и получения оплаты через ВТБ
          </CardDescription>
        </CardHeader>
        <CardContent>
          {legalEntities.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Нет юрлиц. Добавьте первое юрлицо.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {legalEntities.map((entity) => (
                <Card key={entity.id} className="relative">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{entity.name}</CardTitle>
                    {entity.inn && (
                      <p className="text-sm text-muted-foreground">ИНН: {entity.inn}</p>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {entity.bank_account && (
                      <p className="text-xs text-muted-foreground">
                        Счёт: ****{entity.bank_account.slice(-4)}
                      </p>
                    )}
                    {entity.phone && (
                      <p className="text-xs">{entity.phone}</p>
                    )}
                    <div className="flex gap-2 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEntityDialog(entity)}
                      >
                        <Pencil className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => deleteEntity(entity.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Locations Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5" />
            <CardTitle>Точки и кассы</CardTitle>
          </div>
          <CardDescription>
            Привязка точек к юрлицам, настройка VTB Shop ID и типов товаров
          </CardDescription>
        </CardHeader>
        <CardContent>
          {locations.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Точки не найдены
            </div>
          ) : (
            <div className="space-y-4">
              {locations.map((location) => (
                <Card key={location.id} className="border-l-4 border-l-primary">
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{location.name}</h3>
                          <Badge variant={location.is_open ? "default" : "secondary"}>
                            {location.is_open ? "Открыта" : "Закрыта"}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{location.address}</p>
                        
                        <div className="flex flex-wrap gap-4 mt-3 text-sm">
                          <div>
                            <span className="text-muted-foreground">Юрлицо: </span>
                            <span className={location.legal_entities ? "text-green-600" : "text-orange-500"}>
                              {location.legal_entities?.name || "Не назначено"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">VTB Shop ID: </span>
                            <span className={location.vtb_shop_id ? "text-green-600" : "text-orange-500"}>
                              {location.vtb_shop_id || "Не настроен"}
                            </span>
                          </div>
                        </div>

                        {location.location_product_types && location.location_product_types.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {location.location_product_types.map((lt) => (
                              <Badge key={lt.product_types.id} variant="outline" className="text-xs">
                                {lt.product_types.name}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <Button onClick={() => openLocationDialog(location)} variant="outline" size="sm">
                        <Pencil className="w-4 h-4 mr-2" />
                        Настроить
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Product Types Reference */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            <CardTitle>Типы товаров</CardTitle>
          </div>
          <CardDescription>
            Какие типы товаров доступны для привязки к точкам
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {productTypes.map((type) => (
              <Badge key={type.id} variant="secondary">
                {type.name}
              </Badge>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            Товары автоматически определяются по названию: если в названии есть "пицц" - это тип "пицца"
          </p>
        </CardContent>
      </Card>

      {/* Location Settings Dialog */}
      <Dialog open={locationDialogOpen} onOpenChange={setLocationDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Настройка точки: {editingLocation?.name}</DialogTitle>
          </DialogHeader>
          {editingLocation && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Юрлицо для приёма платежей</Label>
                <Select
                  value={locationForm.legal_entity_id}
                  onValueChange={(v) => setLocationForm({ ...locationForm, legal_entity_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Выберите юрлицо" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Не выбрано</SelectItem>
                    {legalEntities.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>VTB Shop ID (ID магазина в ЮKassa)</Label>
                <Input
                  value={locationForm.vtb_shop_id}
                  onChange={(e) => setLocationForm({ ...locationForm, vtb_shop_id: e.target.value })}
                  placeholder="895001"
                />
                <p className="text-xs text-muted-foreground">
                  ID магазина в личном кабинете ВТБ ЮKassa
                </p>
              </div>

              <div className="space-y-2">
                <Label>Типы товаров в этой точке</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Выберите типы товаров, которые продаются в этой точке
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {productTypes.map((type) => (
                    <div key={type.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`type-${type.id}`}
                        checked={locationForm.product_type_ids.includes(type.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setLocationForm({
                              ...locationForm,
                              product_type_ids: [...locationForm.product_type_ids, type.id],
                            });
                          } else {
                            setLocationForm({
                              ...locationForm,
                              product_type_ids: locationForm.product_type_ids.filter((id) => id !== type.id),
                            });
                          }
                        }}
                      />
                      <label
                        htmlFor={`type-${type.id}`}
                        className="text-sm cursor-pointer"
                      >
                        {type.name}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLocationDialogOpen(false)}>
              Отмена
            </Button>
            <Button onClick={saveLocation}>
              <Save className="w-4 h-4 mr-2" />
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
