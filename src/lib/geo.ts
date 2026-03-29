/**
 * Point-in-polygon check using ray casting algorithm.
 * @param point [lat, lng]
 * @param polygon Array of [lat, lng] vertices
 */
export function isPointInPolygon(point: [number, number], polygon: number[][]): boolean {
  if (!polygon || polygon.length < 3) return false;

  const [y, x] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) inside = !inside;
  }

  return inside;
}

/**
 * Geocode an address using Edge Function (API key stored server-side).
 * Returns [lat, lng] or null.
 */
export async function geocodeAddress(address: string, city = "Белгород"): Promise<[number, number] | null> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.functions.invoke("geocode", {
      body: { address, city },
    });
    if (error || !data?.coords) return null;
    return data.coords as [number, number];
  } catch {
    return null;
  }
}
