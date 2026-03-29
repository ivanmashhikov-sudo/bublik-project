import { useEffect, useRef, useState } from "react";
import { MapPin, Navigation } from "lucide-react";
import { useLocations } from "@/hooks/useLocations";
import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const COORDS_MAP: Record<string, [number, number]> = {
  "Свято-Троицкий бульвар": [50.595414, 36.587277],
  "ул. 50-летия Белгородской обл.": [50.580229, 36.567600],
};

const PHONES_MAP: Record<string, string> = {
  "Свято-Троицкий бульвар": "+7 (909) 209-17-91",
  "ул. 50-летия Белгородской обл.": "+7 (920) 587-85-88",
};

export function YandexMap() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<unknown>(null);
  const [mapsKey, setMapsKey] = useState<string | null>(null);
  const { data: locations = [] } = useLocations();

  useEffect(() => {
    async function fetchMapsKey() {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/yandex-maps`, {
          headers: {
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            "Content-Type": "application/json",
          },
        });
        const data = await response.json();
        if (data.apiKey) {
          setMapsKey(data.apiKey);
        }
      } catch (error) {
        console.error("Failed to fetch maps key:", error);
      }
    }
    fetchMapsKey();
  }, []);

  const findByKey = (map: Record<string, [number, number] | string>, address: string) => {
    const key = Object.keys(map).find((k) => address.includes(k) || k.includes(address));
    return key ? map[key] : undefined;
  };

  const locationsData = locations.map((loc) => ({
    id: loc.id,
    name: loc.address,
    phone: findByKey(PHONES_MAP as Record<string, string>, loc.address) || "",
    coords: findByKey(COORDS_MAP, loc.address) || [50.5878, 36.5774] as [number, number],
  }));

  useEffect(() => {
    if (locationsData.length === 0 || !mapsKey) return;

    if (typeof window !== "undefined" && !(window as unknown as { ymaps?: unknown }).ymaps) {
      const script = document.createElement("script");
      script.src = `https://api-maps.yandex.ru/2.1/?apikey=${mapsKey}&lang=ru_RU`;
      script.async = true;
      script.onload = () => initMap();
      document.head.appendChild(script);
    } else if ((window as unknown as { ymaps?: unknown }).ymaps) {
      initMap();
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.destroy();
        mapInstance.current = null;
      }
    };
  }, [locationsData.length, mapsKey]);

  const initMap = () => {
    const ymaps = (window as unknown as { ymaps?: { ready: (fn: () => void) => void; Map: new (el: HTMLElement, options: unknown) => unknown; Placemark: new (coords: [number, number], props: unknown, opts: unknown) => { geoObjects: { add: (item: unknown) => void } } } }).ymaps;
    if (!ymaps || !mapRef.current) return;

    ymaps.ready(() => {
      if (mapInstance.current) return;

      const map = new ymaps.Map(mapRef.current, {
        center: [50.5878, 36.5774],
        zoom: 13,
        controls: ["zoomControl"],
      });

      locationsData.forEach((loc) => {
        const placemark = new ymaps.Placemark(
          loc.coords,
          {
            balloonContentHeader: `<strong>Бублик</strong>`,
            balloonContentBody: `${loc.name}<br/>${loc.phone}`,
            hintContent: loc.name,
          },
          {
            preset: "islands#orangeFoodIcon",
          }
        );
        map.geoObjects.add(placemark);
      });

      mapInstance.current = map;
    });
  };

  const openRoute = (coords: [number, number], address: string) => {
    // Use address-based route for accuracy
    const destination = encodeURIComponent(`Белгород, ${address}`);
    window.open(
      `https://yandex.ru/maps/?rtext=~${destination}&rtt=auto`,
      "_blank"
    );
  };

  return (
    <section className="px-4 py-8">
      <h2 className="text-2xl font-bold text-foreground text-center mb-6">Наши точки</h2>

      <div
        ref={mapRef}
        className="w-full h-64 sm:h-80 rounded-2xl overflow-hidden border border-border shadow-sm mb-4"
      />

      <div className="space-y-3">
        {locationsData.map((loc) => (
          <div
            key={loc.id}
            className="flex items-center justify-between p-3 rounded-xl bg-card border border-border/40 shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <MapPin className="w-5 h-5 text-primary shrink-0" />
              <div className="min-w-0">
                <a
                  href={`https://yandex.ru/maps/?text=${encodeURIComponent(`Белгород, ${loc.name}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-foreground hover:text-primary truncate block transition-colors"
                >
                  {loc.name}
                </a>
                {loc.phone && (
                  <a href={`tel:${loc.phone.replace(/[\s()-]/g, "")}`} className="text-xs text-primary font-medium hover:underline">
                    {loc.phone}
                  </a>
                )}
              </div>
            </div>
            <button
              onClick={() => openRoute(loc.coords, loc.name)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0 active:scale-95 transition-transform"
            >
              <Navigation className="w-3.5 h-3.5" />
              Маршрут
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
