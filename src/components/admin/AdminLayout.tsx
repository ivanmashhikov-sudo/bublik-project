import { useEffect } from "react";
import { Outlet, useNavigate, NavLink } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useLocations } from "@/hooks/useLocations";
import { useAdminLocationFilter } from "@/hooks/useAdminLocationFilter";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LogOut, UtensilsCrossed, Ban, ClipboardList, Settings, MapPin, BarChart3, Bike, Tag, Shield, CreditCard, Store, Truck, Users, Package } from "lucide-react";

export default function AdminLayout() {
  const { user, isAdmin, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const { data: locations = [] } = useLocations();
  const { selectedLocationId, setSelectedLocationId } = useAdminLocationFilter();

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate("/admin/login");
    }
  }, [user, isAdmin, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground">Загрузка...</p>
      </div>
    );
  }

  if (!user || !isAdmin) return null;

  const links = [
    { to: "/admin", icon: UtensilsCrossed, label: "Меню", end: true },
    { to: "/admin/stop-list", icon: Ban, label: "Стоп-лист" },
    { to: "/admin/orders", icon: ClipboardList, label: "Заказы" },
    { to: "/admin/locations", icon: Store, label: "Точки" },
    { to: "/admin/delivery-zones", icon: Truck, label: "Зоны" },
    { to: "/admin/customers", icon: Users, label: "Клиенты" },
    { to: "/admin/inventory", icon: Package, label: "Склад" },
    { to: "/admin/couriers", icon: Bike, label: "Курьеры" },
    { to: "/admin/promo-codes", icon: Tag, label: "Промокоды" },
    { to: "/admin/cash-registers", icon: CreditCard, label: "Кассы" },
    { to: "/admin/dashboard", icon: BarChart3, label: "Статистика" },
    { to: "/admin/users", icon: Shield, label: "Админы" },
    { to: "/admin/settings", icon: Settings, label: "Настройки" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-card border-b border-border px-3 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2">
        <h1 className="font-bold text-base sm:text-lg text-foreground shrink-0">Админ</h1>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {/* Global location filter */}
          <div className="flex items-center gap-1 min-w-0">
            <MapPin className="w-4 h-4 text-muted-foreground shrink-0" />
            <Select
              value={selectedLocationId ?? "all"}
              onValueChange={(v) => setSelectedLocationId(v === "all" ? null : v)}
            >
              <SelectTrigger className="w-[120px] sm:w-[180px] h-8 text-xs">
                <SelectValue placeholder="Все точки" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все точки</SelectItem>
                {locations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8" onClick={async () => { await signOut(); navigate("/"); }}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <nav className="flex gap-1 px-2 sm:px-4 py-2 border-b border-border overflow-x-auto scrollbar-none" style={{ scrollbarWidth: "none" }}>
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`
            }
          >
            <l.icon className="w-4 h-4" />
            {l.label}
          </NavLink>
        ))}
      </nav>

      <main className="p-4 max-w-4xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
