import { useMemo, useState, lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAdminLocationFilter } from "@/hooks/useAdminLocationFilter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, ShoppingBag, DollarSign, Package, Users, Clock } from "lucide-react";
import { format, subDays, startOfDay } from "date-fns";

const LazyBarChart = lazy(() => import("recharts").then(m => ({ default: m.BarChart })));
const LazyBar = lazy(() => import("recharts").then(m => ({ default: m.Bar })));
const LazyLineChart = lazy(() => import("recharts").then(m => ({ default: m.LineChart })));
const LazyLine = lazy(() => import("recharts").then(m => ({ default: m.Line })));
const LazyXAxis = lazy(() => import("recharts").then(m => ({ default: m.XAxis })));
const LazyYAxis = lazy(() => import("recharts").then(m => ({ default: m.YAxis })));
const LazyTooltip = lazy(() => import("recharts").then(m => ({ default: m.Tooltip })));
const LazyLegend = lazy(() => import("recharts").then(m => ({ default: m.Legend })));
const LazyResponsiveContainer = lazy(() => import("recharts").then(m => ({ default: m.ResponsiveContainer })));
const LazyPieChart = lazy(() => import("recharts").then(m => ({ default: m.PieChart })));
const LazyPie = lazy(() => import("recharts").then(m => ({ default: m.Pie })));
const LazyCell = lazy(() => import("recharts").then(m => ({ default: m.Cell })));

const COLORS = ["hsl(28,90%,52%)", "hsl(42,85%,55%)", "hsl(0,84%,60%)", "hsl(200,70%,50%)", "hsl(140,60%,45%)", "hsl(280,60%,55%)", "hsl(60,70%,50%)", "hsl(320,60%,50%)"];

type PeriodKey = "7" | "14" | "30" | "90";

const ChartFallback = () => <div className="h-64 animate-pulse bg-muted rounded-xl" />;

interface AnalyticsSummary {
  total_orders: number;
  total_revenue: number;
  paid_revenue: number;
  avg_order_value: number;
  unique_customers: number;
  total_delivery_fees: number;
}

interface DailyData {
  date: string;
  orders: number;
  revenue: number;
}

interface HourlyData {
  hour: number;
  hour_label: string;
  orders: number;
  revenue: number;
}

interface LocationData {
  location_id: string;
  location_name: string;
  orders: number;
  revenue: number;
}

interface ProductData {
  name: string;
  quantity: number;
  revenue: number;
}

interface AnalyticsResponse {
  summary?: AnalyticsSummary;
  daily?: DailyData[];
  hourly?: HourlyData[];
  locations?: LocationData[];
  top_products?: ProductData[];
  status_counts?: Record<string, number>;
}

export default function AdminDashboard() {
  const { selectedLocationId } = useAdminLocationFilter();
  const [period, setPeriod] = useState<PeriodKey>("7");
  const daysBack = Number(period);

  const since = useMemo(() => startOfDay(subDays(new Date(), daysBack)), [daysBack]);
  const until = useMemo(() => new Date().toISOString(), []);

  const { data: summaryData, isLoading: summaryLoading } = useQuery({
    queryKey: ["analytics_summary", since, until, selectedLocationId],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("analytics", {
        body: { date_from: since, date_to: until, location_id: selectedLocationId || null, type: "summary" }
      });
      return data as AnalyticsResponse;
    },
  });

  const { data: productsData } = useQuery({
    queryKey: ["analytics_products", since, until, selectedLocationId],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("analytics", {
        body: { date_from: since, date_to: until, location_id: selectedLocationId || null, type: "products" }
      });
      return data as AnalyticsResponse;
    },
    enabled: !!summaryData,
  });

  const { data: hourlyData } = useQuery({
    queryKey: ["analytics_hours", since, until, selectedLocationId],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("analytics", {
        body: { date_from: since, date_to: until, location_id: selectedLocationId || null, type: "hours" }
      });
      return data as AnalyticsResponse;
    },
    enabled: !!summaryData,
  });

  const { data: locationsData } = useQuery({
    queryKey: ["analytics_locations", since, until],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("analytics", {
        body: { date_from: since, date_to: until, type: "locations" }
      });
      return data as AnalyticsResponse;
    },
    enabled: !!summaryData && !selectedLocationId,
  });

  const stats = useMemo(() => ({
    totalRevenue: summaryData?.summary?.total_revenue || 0,
    totalOrders: summaryData?.summary?.total_orders || 0,
    avgCheck: Math.round(summaryData?.summary?.avg_order_value || 0),
    uniqueCustomers: summaryData?.summary?.unique_customers || 0,
  }), [summaryData]);

  const statusData = useMemo(() => {
    if (!summaryData?.status_counts) return [];
    return Object.entries(summaryData.status_counts).map(([name, value]) => ({
      name: statusLabel(name),
      value,
    }));
  }, [summaryData]);

  const popularItems = useMemo(() => {
    return productsData?.top_products?.slice(0, 8) || [];
  }, [productsData]);

  if (summaryLoading) return <p className="text-muted-foreground">Загрузка статистики...</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Статистика</h2>
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
          <SelectTrigger className="w-[140px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">7 дней</SelectItem>
            <SelectItem value="14">14 дней</SelectItem>
            <SelectItem value="30">30 дней</SelectItem>
            <SelectItem value="90">90 дней</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard icon={DollarSign} label="Выручка" value={`${stats.totalRevenue.toLocaleString()} ₽`} />
        <KpiCard icon={ShoppingBag} label="Заказов" value={String(stats.totalOrders)} />
        <KpiCard icon={TrendingUp} label="Средний чек" value={`${stats.avgCheck} ₽`} />
        <KpiCard icon={Users} label="Клиентов" value={String(stats.uniqueCustomers)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Заказы и выручка по дням</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<ChartFallback />}>
            <div className="h-64">
              <LazyResponsiveContainer width="100%" height="100%">
                <LazyLineChart data={summaryData?.daily || []}>
                  <LazyXAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <LazyYAxis yAxisId="left" tick={{ fontSize: 11 }} width={50} />
                  <LazyYAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} width={60} />
                  <LazyTooltip formatter={(v: number, name: string) => [
                    name === "revenue" ? `${v.toLocaleString()} ₽` : v,
                    name === "revenue" ? "Выручка" : "Заказов"
                  ]} />
                  <LazyLegend />
                  <LazyLine yAxisId="left" type="monotone" dataKey="orders" stroke="hsl(28,90%,52%)" strokeWidth={2} dot={false} />
                  <LazyLine yAxisId="right" type="monotone" dataKey="revenue" stroke="hsl(200,70%,50%)" strokeWidth={2} dot={false} />
                </LazyLineChart>
              </LazyResponsiveContainer>
            </div>
          </Suspense>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Загрузка по часам</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<ChartFallback />}>
              <div className="h-48">
                <LazyResponsiveContainer width="100%" height="100%">
                  <LazyBarChart data={hourlyData?.hourly || []}>
                    <LazyXAxis dataKey="hour_label" tick={{ fontSize: 10 }} />
                    <LazyYAxis tick={{ fontSize: 10 }} width={30} />
                    <LazyTooltip formatter={(v: number, name: string) => [
                      name === "revenue" ? `${v.toLocaleString()} ₽` : v,
                      name === "revenue" ? "Выручка" : "Заказов"
                    ]} />
                    <LazyBar dataKey="orders" fill="hsl(28,90%,52%)" radius={[2, 2, 0, 0]} />
                  </LazyBarChart>
                </LazyResponsiveContainer>
              </div>
            </Suspense>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Заказы по статусам оплаты</CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length === 0 ? (
              <p className="text-sm text-muted-foreground">Нет данных</p>
            ) : (
              <Suspense fallback={<ChartFallback />}>
                <div className="h-48 flex items-center justify-center">
                  <LazyResponsiveContainer width="100%" height="100%">
                    <LazyPieChart>
                      <LazyPie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        outerRadius={70}
                        dataKey="value"
                        label={({ name, value }: { name: string; value: number }) => `${name}: ${value}`}
                        labelLine={false}
                      >
                        {statusData.map((_, i) => (
                          <LazyCell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </LazyPie>
                      <LazyTooltip />
                    </LazyPieChart>
                  </LazyResponsiveContainer>
                </div>
              </Suspense>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Популярные позиции</CardTitle>
          </CardHeader>
          <CardContent>
            {popularItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">Нет данных</p>
            ) : (
              <div className="space-y-2">
                {popularItems.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}</span>
                      <span className="truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-muted-foreground text-xs">{item.quantity} шт</span>
                      <span className="font-medium tabular-nums">{item.revenue.toLocaleString()} ₽</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {!selectedLocationId && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Сравнение точек</CardTitle>
            </CardHeader>
            <CardContent>
              {!locationsData?.locations || locationsData.locations.length === 0 ? (
                <p className="text-sm text-muted-foreground">Нет данных</p>
              ) : (
                <Suspense fallback={<ChartFallback />}>
                  <div className="h-48">
                    <LazyResponsiveContainer width="100%" height="100%">
                      <LazyBarChart data={locationsData.locations} layout="vertical">
                        <LazyXAxis type="number" tick={{ fontSize: 11 }} />
                        <LazyYAxis dataKey="location_name" type="category" width={100} tick={{ fontSize: 11 }} />
                        <LazyTooltip formatter={(v: number) => [`${v.toLocaleString()} ₽`, "Выручка"]} />
                        <LazyBar dataKey="revenue" fill="hsl(28,90%,52%)" radius={[0, 4, 4, 0]} />
                      </LazyBarChart>
                    </LazyResponsiveContainer>
                  </div>
                </Suspense>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-primary" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-bold text-lg leading-tight">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    paid: "Оплачено",
    pending: "Ожидает",
    failed: "Ошибка",
    refunded: "Возврат",
  };
  return map[status] || status;
}
