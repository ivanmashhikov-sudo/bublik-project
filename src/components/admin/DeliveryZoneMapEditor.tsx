import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Trash2, Save, Pencil } from "lucide-react";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const MAP_CENTER: [number, number] = [50.5878, 36.5774];

interface Props {
  polygon: number[][] | null;
  zoneName: string;
  color?: string;
  onSave: (polygon: number[][]) => void;
}

export function DeliveryZoneMapEditor({ polygon, zoneName, color = "#FF6600", onSave }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<unknown>(null);
  const polygonRef = useRef<{ geometry?: { getCoordinates?: () => number[][] } } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPolygon, setCurrentPolygon] = useState<number[][]>(polygon || []);
  const [ymapsLoaded, setYmapsLoaded] = useState(false);
  const [mapsKey, setMapsKey] = useState<string | null>(null);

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

  useEffect(() => {
    if (!mapsKey) return;
    if ((window as unknown as { ymaps?: unknown }).ymaps) {
      setYmapsLoaded(true);
      return;
    }
    const script = document.createElement("script");
    script.src = `https://api-maps.yandex.ru/2.1/?apikey=${mapsKey}&lang=ru_RU`;
    script.async = true;
    script.onload = () => setYmapsLoaded(true);
    document.head.appendChild(script);
  }, [mapsKey]);

  const initMap = useCallback(() => {
    const ymaps = (window as unknown as { ymaps?: { ready: (fn: () => void) => void } }).ymaps;
    if (!ymaps || !mapRef.current || mapInstance.current) return;

    ymaps.ready(() => {
      const map = new ymaps.Map(mapRef.current, {
        center: MAP_CENTER,
        zoom: 12,
        controls: ["zoomControl"],
      });
      mapInstance.current = map;

      // Draw existing polygon
      if (currentPolygon.length >= 3) {
        drawPolygon(ymaps, map, currentPolygon, color);
      }
    });
  }, [currentPolygon, color]);

  useEffect(() => {
    if (ymapsLoaded) initMap();
    return () => {
      if (mapInstance.current) {
        mapInstance.current.destroy();
        mapInstance.current = null;
        polygonRef.current = null;
      }
    };
  }, [ymapsLoaded, initMap]);

  const drawPolygon = (ymaps: any, map: any, coords: number[][], fillColor: string) => {
    if (polygonRef.current) {
      map.geoObjects.remove(polygonRef.current);
    }
    const poly = new ymaps.Polygon(
      [coords],
      { hintContent: zoneName },
      {
        fillColor: fillColor + "40",
        strokeColor: fillColor,
        strokeWidth: 3,
        editorDrawingCursor: "crosshair",
        editorMaxPoints: 50,
      }
    );
    map.geoObjects.add(poly);
    polygonRef.current = poly;
    return poly;
  };

  const startDrawing = () => {
    const ymaps = (window as any).ymaps;
    const map = mapInstance.current;
    if (!ymaps || !map) return;

    // Clear existing
    if (polygonRef.current) {
      map.geoObjects.remove(polygonRef.current);
      polygonRef.current = null;
    }

    const poly = new ymaps.Polygon(
      [],
      { hintContent: zoneName },
      {
        fillColor: color + "40",
        strokeColor: color,
        strokeWidth: 3,
        editorDrawingCursor: "crosshair",
        editorMaxPoints: 50,
      }
    );
    map.geoObjects.add(poly);
    poly.editor.startDrawing();
    polygonRef.current = poly;
    setIsDrawing(true);
  };

  const stopDrawing = () => {
    if (!polygonRef.current) return;
    polygonRef.current.editor.stopDrawing();
    // Enable editing (move vertices)
    polygonRef.current.editor.startEditing();
    setIsDrawing(false);

    // Extract coordinates
    const coords = polygonRef.current.geometry.getCoordinates();
    if (coords && coords[0]) {
      setCurrentPolygon(coords[0]);
    }
  };

  const handleSave = () => {
    if (polygonRef.current) {
      polygonRef.current.editor.stopEditing();
      const coords = polygonRef.current.geometry.getCoordinates();
      if (coords && coords[0] && coords[0].length >= 3) {
        onSave(coords[0]);
      }
    } else if (currentPolygon.length >= 3) {
      onSave(currentPolygon);
    }
  };

  const clearPolygon = () => {
    const map = mapInstance.current;
    if (polygonRef.current && map) {
      map.geoObjects.remove(polygonRef.current);
      polygonRef.current = null;
    }
    setCurrentPolygon([]);
    setIsDrawing(false);
  };

  const editPolygon = () => {
    if (polygonRef.current) {
      polygonRef.current.editor.startEditing();
    }
  };

  return (
    <div className="space-y-2">
      <div
        ref={mapRef}
        className="w-full h-64 rounded-xl overflow-hidden border border-border"
      />
      <div className="flex gap-2 flex-wrap">
        {!isDrawing ? (
          <Button size="sm" variant="outline" onClick={startDrawing}>
            <Pencil className="w-3.5 h-3.5 mr-1" />
            {currentPolygon.length >= 3 ? "Перерисовать" : "Нарисовать зону"}
          </Button>
        ) : (
          <Button size="sm" onClick={stopDrawing}>
            Завершить рисование
          </Button>
        )}
        {currentPolygon.length >= 3 && !isDrawing && (
          <>
            <Button size="sm" variant="outline" onClick={editPolygon}>
              Редактировать вершины
            </Button>
            <Button size="sm" onClick={handleSave}>
              <Save className="w-3.5 h-3.5 mr-1" />
              Сохранить полигон
            </Button>
          </>
        )}
        {(currentPolygon.length > 0 || polygonRef.current) && (
          <Button size="sm" variant="destructive" onClick={clearPolygon}>
            <Trash2 className="w-3.5 h-3.5 mr-1" />
            Очистить
          </Button>
        )}
      </div>
      {currentPolygon.length >= 3 && (
        <p className="text-xs text-muted-foreground">
          Вершин: {currentPolygon.length}
        </p>
      )}
    </div>
  );
}
