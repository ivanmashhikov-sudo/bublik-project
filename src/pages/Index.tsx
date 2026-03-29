import { useState, useMemo, lazy, Suspense, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { useCategories, useMenuItems, useModifierGroups, useSettings } from "@/hooks/useMenu";
import { useLocations } from "@/hooks/useLocations";
import { useDeliveryMode } from "@/hooks/useDeliveryMode";
import { HeroSection } from "@/components/menu/HeroSection";
import { Header } from "@/components/menu/Header";
import { CategoryTabs } from "@/components/menu/CategoryTabs";
import { MenuItemCard } from "@/components/menu/MenuItemCard";
import { CartButton } from "@/components/cart/CartButton";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { LocationPickerModal } from "@/components/menu/LocationPickerModal";
import { OrderHistoryDialog } from "@/components/menu/OrderHistoryDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { checkSupabaseConnection } from "@/utils/supabase-health";

const YandexMap = lazy(() => import("@/components/map/YandexMap").then((m) => ({ default: m.YandexMap })));

const MapFallback = () => <div className="h-96 animate-pulse bg-muted rounded-xl mx-4 my-8" />;

const Index = () => {
const [activeCategory, setActiveCategory] = useState<string | null>(null);
const [cartOpen, setCartOpen] = useState(false);
const [locationPickerOpen, setLocationPickerOpen] = useState(false);
const [dbConnected, setDbConnected] = useState<boolean | null>(null);

useEffect(() => {
  checkSupabaseConnection().then(setDbConnected);
}, []);

const { data: categories = [], isLoading: catLoading } = useCategories();
const { data: menuItems = [], isLoading: itemsLoading } = useMenuItems(true);
const { data: settings } = useSettings();
const { data: locations = [] } = useLocations();

const { mode, selectedLocationId, isChosen } = useDeliveryMode();

const { data: availability = [] } = useQuery({
  queryKey: ["menu_item_availability"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("menu_item_availability")
      .select("*") as { data: any[]; error: any };
    if (error) throw error;
    return data || [];
  },
});

const activeCatId = activeCategory || categories[0]?.id || null;

const isItemAvailableAtLocation = (itemId: string, locationId: string): boolean => {
  const rec = availability.find(
    (a: any) => a.menu_item_id === itemId && a.location_id === locationId
  );
  if (!rec) return true;
  return rec.is_available;
};

const filteredItems = useMemo(() => {
  return menuItems.filter((item) => {
    if (item.category_id !== activeCatId) return false;
    if (item.is_stopped) return false;
    return true;
  });
}, [activeCatId, menuItems]);

const isItemUnavailable = (itemId: string): boolean => {
  if (mode === "pickup" && selectedLocationId) {
    return !isItemAvailableAtLocation(itemId, selectedLocationId);
  }
  if (mode === "delivery") {
    const openLocs = locations.filter((l) => l.is_open);
    if (openLocs.length === 0) return false;
    return openLocs.every((loc) => !isItemAvailableAtLocation(itemId, loc.id));
  }
  return false;
};

const itemIds = useMemo(() => filteredItems.map((i) => i.id), [filteredItems]);
const { data: modifierGroups = [] } = useModifierGroups(itemIds);

const isLoading = catLoading || itemsLoading;

// JSON-LD structured data
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Restaurant",
  "name": "Бублик",
  "description": "Кафе-пекарня в Белгороде. Завтраки, супы, салаты, выпечка и десерты.",
  "url": "https://YOUR_DOMAIN.ru",
  "image": "https://YOUR_DOMAIN.ru/images/logo.jpg",
  "address": [
    {
      "@type": "PostalAddress",
      "streetAddress": "Свято-Троицкий бульвар, 1",
      "addressLocality": "Белгород",
      "addressCountry": "RU"
    },
    {
      "@type": "PostalAddress",
      "streetAddress": "50-летия Белгородской области, 10",
      "addressLocality": "Белгород",
      "addressCountry": "RU"
    }
  ],
  "openingHours": "Mo-Su 08:00-18:00",
  "servesCuisine": "Русская, Европейская",
  "priceRange": "₽₽",
  "telephone": ["+7 909 209-17-91", "+7 920 587-85-88"],
};

return (
  <>
    <Helmet>
      <title>Бублик — Меню кафе-пекарни: завтраки, выпечка | Белгород</title>
      <meta name="description" content="Онлайн-меню кафе Бублик в Белгороде. Завтраки, супы, салаты, выпечка и десерты. Два заведения. Заказ с доставкой и самовывозом." />
      <link rel="canonical" href="https://YOUR_DOMAIN.ru/" />
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
    </Helmet>

    <div className="min-h-screen bg-background pb-24">
      <LocationPickerModal
        open={locationPickerOpen}
        onClose={() => setLocationPickerOpen(false)}
        locations={locations}
      />

      <HeroSection />

      <Header onChangeMode={() => setLocationPickerOpen(true)} />

      <main id="menu-section">
        {isLoading ? (
          <div className="px-4 py-6 space-y-3">
            <Skeleton className="h-10 w-full rounded-full" />
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : (
          <>
            <CategoryTabs
              categories={categories}
              activeId={activeCatId}
              onSelect={setActiveCategory}
            />

            <section className="px-4 py-3 space-y-2" aria-label="Список блюд">
              {filteredItems.length === 0 && (
                <p className="text-center text-muted-foreground py-8">
                  Нет позиций в этой категории
                </p>
              )}
              {filteredItems.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  modifierGroups={modifierGroups.filter((g) => g.menu_item_id === item.id)}
                  unavailable={isItemUnavailable(item.id)}
                />
              ))}
            </section>
          </>
        )}
      </main>

      <CartButton onClick={() => setCartOpen(true)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        minOrderAmount={settings?.min_order_amount ?? 1000}
      />

      <Suspense fallback={<div className="h-96 animate-pulse bg-muted rounded-xl mx-4 my-8" />}>
        <YandexMap />
      </Suspense>

      {dbConnected === false && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: '#dc2626',
          color: 'white',
          padding: '12px 16px',
          textAlign: 'center',
          fontSize: '14px',
          zIndex: 50,
          boxShadow: '0 -2px 10px rgba(0,0,0,0.1)'
        }}>
          ⚠️ Проблема с доступом к базе данных из вашего региона. Попробуйте позже.
        </div>
      )}

      <footer className="border-t border-border py-6 mt-8 text-center space-y-2">
        <p className="text-xs text-muted-foreground">Ежедневно 08:00 – 18:00</p>
        <nav className="flex items-center justify-center gap-4" aria-label="Ссылки">
          <OrderHistoryDialog />
          <a
            href="/admin/login"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Панель управления
          </a>
        </nav>
        <div className="flex items-center justify-center gap-4 pt-1">
          <a
            href="/privacy.html"
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Политика конфиденциальности
          </a>
          <a
            href="/user-agreement"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
          >
            Пользовательское соглашение
          </a>
        </div>
        <p className="text-xs text-muted-foreground/60 pt-1">
          Используя сайт, вы соглашаетесь с обработкой персональных данных (152-ФЗ)
        </p>
      </footer>
    </div>
  </>
);
};

export default Index;
