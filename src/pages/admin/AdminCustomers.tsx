import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Users,
  Search,
  Phone,
  ShoppingBag,
  Calendar,
  DollarSign,
  ChevronRight,
  X,
  AlertTriangle,
  Eye,
} from "lucide-react";

interface Customer {
  id: string;
  phone: string;
  name: string | null;
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
  is_blocked: boolean;
  block_reason: string | null;
  recent_orders?: any[];
}

interface CustomerStats {
  total_customers: number;
  new_customers_30d: number;
  top_spenders: Customer[];
  recent_customers: Customer[];
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 11 && cleaned.startsWith("8")) {
    return `+7 ${cleaned.slice(1, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7, 9)} ${cleaned.slice(9)}`;
  }
  return phone;
}

export default function AdminCustomers() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("total_spent");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isBlockDialogOpen, setIsBlockDialogOpen] = useState(false);
  const [blockReason, setBlockReason] = useState("");

  const { data: statsData } = useQuery({
    queryKey: ["customers_stats"],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("customers", {
        query: { action: "stats" },
      });
      return data as { stats: CustomerStats };
    },
  });

  const { data: customersData, isLoading } = useQuery({
    queryKey: ["customers_list", search, sort],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("customers", {
        query: { action: "list", search, sort, limit: 50 },
      });
      return data as { customers: Customer[]; total: number };
    },
  });

  const customers = customersData?.customers || [];
  const stats = statsData?.stats;

  const viewCustomer = async (customer: Customer) => {
    const { data } = await supabase.functions.invoke(`customers?id=${customer.id}`);
    if (data?.customer) {
      setSelectedCustomer({
        ...data.customer,
        recent_orders: data.orders?.slice(0, 5) || [],
      });
      setIsDetailsOpen(true);
    }
  };

  const blockMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCustomer) return;
      await supabase.functions.invoke(`customers?id=${selectedCustomer.id}`, {
        method: "PUT",
        body: {
          is_blocked: true,
          block_reason: blockReason || "Заблокирован администратором",
        },
      });
    },
    onSuccess: () => {
      toast.success("Клиент заблокирован");
      qc.invalidateQueries({ queryKey: ["customers_list"] });
      qc.invalidateQueries({ queryKey: ["customers_stats"] });
      setIsBlockDialogOpen(false);
      setIsDetailsOpen(false);
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Клиенты</h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Поиск по телефону или имени..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 w-[200px] h-9"
            />
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-[150px] h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="total_spent">По сумме</SelectItem>
              <SelectItem value="total_orders">По заказам</SelectItem>
              <SelectItem value="last_order">По визиту</SelectItem>
              <SelectItem value="created">По регистрации</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Всего клиентов</p>
              <p className="font-bold text-xl">{stats?.total_customers || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Новых (30 дн)</p>
              <p className="font-bold text-xl">{stats?.new_customers_30d || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <DollarSign className="w-4 h-4" />
              Топ покупатели
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4 overflow-x-auto">
              {(stats?.top_spenders || []).slice(0, 5).map((c, i) => (
                <div key={c.id} className="text-center shrink-0">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-1">
                    <span className="text-xs font-bold">{i + 1}</span>
                  </div>
                  <p className="text-xs font-medium truncate max-w-[80px]">{c.name || formatPhone(c.phone).slice(-8)}</p>
                  <p className="text-xs text-muted-foreground">{c.total_spent.toLocaleString()} ₽</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Customer List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Users className="w-4 h-4" />
            Список клиентов ({customersData?.total || 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Загрузка...</p>
          ) : !customers.length ? (
            <p className="text-muted-foreground text-center py-8">
              {search ? "Ничего не найдено" : "Нет клиентов"}
            </p>
          ) : (
            <div className="space-y-2">
              {customers.map((customer) => (
                <div
                  key={customer.id}
                  className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => viewCustomer(customer)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {customer.name || "Без имени"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatPhone(customer.phone)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right hidden sm:block">
                      <p className="text-sm font-medium">{customer.total_spent.toLocaleString()} ₽</p>
                      <p className="text-xs text-muted-foreground">
                        {customer.total_orders} заказов
                      </p>
                    </div>
                    <div className="text-right hidden md:block">
                      <p className="text-xs text-muted-foreground">Последний</p>
                      <p className="text-xs">{formatDate(customer.last_order_at)}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Customer Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              {selectedCustomer?.name || "Клиент"}
            </DialogTitle>
          </DialogHeader>
          {selectedCustomer && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Телефон</Label>
                  <p className="font-medium">{formatPhone(selectedCustomer.phone)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Всего заказов</Label>
                  <p className="font-medium">{selectedCustomer.total_orders}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Общая сумма</Label>
                  <p className="font-medium">{selectedCustomer.total_spent.toLocaleString()} ₽</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Последний заказ</Label>
                  <p className="font-medium">{formatDate(selectedCustomer.last_order_at)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Клиент с</Label>
                  <p className="font-medium">{formatDate(selectedCustomer.created_at)}</p>
                </div>
              </div>

              {selectedCustomer.recent_orders && selectedCustomer.recent_orders.length > 0 && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Последние заказы</Label>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {selectedCustomer.recent_orders.map((order: any) => (
                      <div key={order.id} className="flex items-center justify-between p-2 rounded bg-muted/50 text-sm">
                        <div>
                          <span className="font-medium">#{order.order_number}</span>
                          <span className="text-muted-foreground ml-2">
                            {formatDate(order.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={
                            order.status === "completed" ? "default" :
                            order.status === "cancelled" ? "destructive" : "secondary"
                          }>
                            {order.status}
                          </Badge>
                          <span className="font-medium">{order.total_amount} ₽</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  className="text-destructive border-destructive/50 hover:bg-destructive/10"
                  onClick={() => setIsBlockDialogOpen(true)}
                >
                  <AlertTriangle className="w-4 h-4 mr-2" />
                  Заблокировать
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailsOpen(false)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Block Customer Dialog */}
      <Dialog open={isBlockDialogOpen} onOpenChange={setIsBlockDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Заблокировать клиента?
            </DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label>Причина блокировки (необязательно)</Label>
            <Textarea
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Укажите причину..."
              className="mt-2"
            />
            <p className="text-xs text-muted-foreground mt-2">
              Клиент не сможет делать заказы с этого телефона.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBlockDialogOpen(false)}>
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={() => blockMutation.mutate()}
              disabled={blockMutation.isPending}
            >
              Заблокировать
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
