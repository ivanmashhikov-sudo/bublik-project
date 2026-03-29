import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_BODY_SIZE = 1024 * 1024;

const phoneRateLimits = new Map<string, { count: number; resetAt: number }>();
const ipRateLimits = new Map<string, { count: number; resetAt: number }>();

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(phone: string): boolean {
  const now = Date.now();
  const entry = phoneRateLimits.get(phone);
  if (!entry || now > entry.resetAt) {
    phoneRateLimits.set(phone, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count++;
  return entry.count > 5;
}

function isIPRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipRateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRateLimits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count++;
  return entry.count > 20;
}

interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  modifiers: { group: string; option: string; price: number }[];
}

interface CreateOrderBody {
  idempotency_key: string;
  order_type: "delivery" | "pickup";
  customer_name: string;
  customer_phone: string;
  street?: string;
  house?: string;
  apartment?: string;
  floor?: string;
  intercom?: string;
  comment?: string;
  payment_method: string;
  items: OrderItem[];
  total_amount: number;
  delivery_fee: number;
  discount_amount: number;
  promo_code?: string;
  location_id?: string;
  delivery_zone?: string;
  scheduled_time?: string;
}

interface Location {
  id: string;
  name: string;
  short_name: string;
  address: string;
  is_open: boolean;
  accepts_pizza: boolean | null;
  legal_entity_id: string | null;
  vtb_shop_id: string | null;
}

interface LocationAssignment {
  locationId: string;
  legalEntityId: string | null;
  vtbShopId: string | null;
}

// ── Detect product types from item names ──
function detectProductTypes(itemNames: string[]): string[] {
  const typePatterns: Record<string, string[]> = {
    pizza: ["пицц", "pizza"],
    shawarma: ["шаурм", "shawa"],
    burgers: ["бург", "burger"],
    rolls: ["ролл", "суши", "roll"],
    salads: ["салат", "salad"],
    drinks: ["напиток", "сок", "чай", "кофе", "вод", "cola", "sprite"],
    bakery: ["булочк", "круасс", "пирожк", "хлеб"],
  };

  const detected: Set<string> = new Set();
  const lowerNames = itemNames.map(n => n.toLowerCase());

  for (const [type, patterns] of Object.entries(typePatterns)) {
    for (const name of lowerNames) {
      if (patterns.some(p => name.includes(p))) {
        detected.add(type);
        break;
      }
    }
  }

  return Array.from(detected);
}

// ── Smart location assignment with legal entities ──
async function assignLocation(
  supabase: any,
  body: CreateOrderBody,
  locations: Location[]
): Promise<LocationAssignment | null> {
  const openLocations = locations.filter((l) => l.is_open);
  if (openLocations.length === 0) return null;

  // Pickup → use chosen location
  if (body.order_type === "pickup" && body.location_id) {
    const chosen = openLocations.find(l => l.id === body.location_id);
    if (chosen) {
      return {
        locationId: chosen.id,
        legalEntityId: chosen.legal_entity_id,
        vtbShopId: chosen.vtb_shop_id,
      };
    }
  }

  // Step 1: Detect product types in order
  const itemNames = body.items.map(i => i.name);
  const productTypes = detectProductTypes(itemNames);

  // Step 2: Get location-product type mappings
  const { data: locationTypes } = await supabase
    .from("location_product_types")
    .select("location_id, product_type_id, product_types(slug, priority)");

  const locationTypeMap = new Map<string, { types: Set<string>; priority: number }>();
  for (const lt of locationTypes || []) {
    if (!locationTypeMap.has(lt.location_id)) {
      locationTypeMap.set(lt.location_id, { types: new Set(), priority: 0 });
    }
    const entry = locationTypeMap.get(lt.location_id)!;
    entry.types.add(lt.product_types.slug);
    entry.priority = Math.max(entry.priority, lt.product_types.priority || 0);
  }

  // Step 3: Find locations that have ALL required product types
  let candidates = openLocations.filter(l => {
    const lt = locationTypeMap.get(l.id);
    if (!lt) return true; // No restrictions = accepts all
    return productTypes.every(t => lt.types.has(t));
  });

  // If no location has all types, find best match
  if (candidates.length === 0 && productTypes.length > 0) {
    // Sort by number of matched types, then by priority
    candidates = openLocations
      .map(l => {
        const lt = locationTypeMap.get(l.id);
        const matchedTypes = lt ? productTypes.filter(t => lt.types.has(t)).length : 0;
        return { location: l, matchedTypes, priority: lt?.priority || 0 };
      })
      .sort((a, b) => {
        if (b.matchedTypes !== a.matchedTypes) return b.matchedTypes - a.matchedTypes;
        return b.priority - a.priority;
      })
      .map(x => x.location);

    if (candidates.length > 0) {
      console.log(`Warning: No location has all product types. Best match: ${candidates[0].name}`);
    }
  }

  if (candidates.length === 0) {
    return null; // No suitable location
  }

  // Step 4: If only one candidate, use it
  if (candidates.length === 1) {
    const loc = candidates[0];
    return {
      locationId: loc.id,
      legalEntityId: loc.legal_entity_id,
      vtbShopId: loc.vtb_shop_id,
    };
  }

  // Step 5: Try to match via delivery_zones
  if (body.order_type === "delivery" && body.delivery_zone) {
    const { data: zones } = await supabase
      .from("delivery_zones")
      .select("location_id, zone_name")
      .eq("zone_name", body.delivery_zone);

    if (zones && zones.length > 0) {
      const match = zones.find((z: any) =>
        candidates.some((c) => c.id === z.location_id)
      );
      if (match) {
        const loc = candidates.find(c => c.id === match.location_id)!;
        return {
          locationId: loc.id,
          legalEntityId: loc.legal_entity_id,
          vtbShopId: loc.vtb_shop_id,
        };
      }
    }
  }

  // Step 6: Fallback - location with fewest active orders today
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const { data: orderCounts } = await supabase
    .from("orders")
    .select("assigned_location_id")
    .in("assigned_location_id", candidates.map((c) => c.id))
    .not("status", "in", '("done","cancelled")')
    .gte("created_at", todayStart.toISOString());

  const countMap = new Map<string, number>();
  candidates.forEach((c) => countMap.set(c.id, 0));
  (orderCounts || []).forEach((o: any) => {
    if (o.assigned_location_id) {
      countMap.set(o.assigned_location_id, (countMap.get(o.assigned_location_id) || 0) + 1);
    }
  });

  // Pick the one with fewest active orders
  let minCount = Infinity;
  let bestLoc = candidates[0];
  for (const loc of candidates) {
    const count = countMap.get(loc.id) || 0;
    if (count < minCount) {
      minCount = count;
      bestLoc = loc;
    }
  }

  return {
    locationId: bestLoc.id,
    legalEntityId: bestLoc.legal_entity_id,
    vtbShopId: bestLoc.vtb_shop_id,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Server-side working hours validation (Moscow timezone UTC+3)
    const now = new Date();
    const moscowOffset = 3 * 60;
    const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    const moscowMinutes = (utcMinutes + moscowOffset) % (24 * 60);
    const moscowHour = Math.floor(moscowMinutes / 60);

    if (moscowHour < 8 || moscowHour >= 18) {
      return new Response(
        JSON.stringify({ error: "Приём заказов с 08:00 до 18:00", code: "CLOSED" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const contentLength = parseInt(req.headers.get("content-length") || "0");
    if (contentLength > MAX_BODY_SIZE) {
      return new Response(
        JSON.stringify({ error: "Слишком большой запрос", code: "PAYLOAD_TOO_LARGE" }),
        { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const clientIP = getClientIP(req);

    if (isIPRateLimited(clientIP)) {
      return new Response(
        JSON.stringify({ error: "Слишком много запросов. Попробуйте позже.", code: "RATE_LIMITED" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: CreateOrderBody = await req.json();

    if (body.items.length > 50) {
      return new Response(
        JSON.stringify({ error: "Слишком много позиций в заказе (максимум 50)", code: "TOO_MANY_ITEMS" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const calculatedTotal = body.items.reduce((sum: number, item: OrderItem) => {
      const itemModifiersPrice = item.modifiers?.reduce((m: number, mod: { price: number }) => m + mod.price, 0) || 0;
      return sum + (item.price + itemModifiersPrice) * item.quantity;
    }, 0) + body.delivery_fee - body.discount_amount;

    if (Math.abs(calculatedTotal - body.total_amount) > 1) {
      return new Response(
        JSON.stringify({ error: "Неверная сумма заказа", code: "INVALID_TOTAL" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (body.customer_phone && isRateLimited(body.customer_phone)) {
      return new Response(
        JSON.stringify({ error: "Слишком много запросов. Попробуйте позже.", code: "RATE_LIMITED" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const idempotencyKey = body.idempotency_key;

    if (!idempotencyKey) {
      return new Response(
        JSON.stringify({ error: "idempotency_key is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check for existing idempotency key
    const { data: existingKey, error: keyError } = await supabase
      .from("idempotency_keys")
      .select("key, order_id, status")
      .eq("key", idempotencyKey)
      .maybeSingle();

    if (keyError) {
      console.error("Error checking idempotency key:", keyError);
      return new Response(
        JSON.stringify({ error: "Database error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (existingKey) {
      if (existingKey.status === "success") {
        return new Response(
          JSON.stringify({ order_id: existingKey.order_id, duplicate: true, message: "Order already created" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (existingKey.status === "pending") {
        return new Response(
          JSON.stringify({ error: "Order is being processed", code: "PENDING" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Insert pending idempotency key
    const { error: insertKeyError } = await supabase
      .from("idempotency_keys")
      .insert({ key: idempotencyKey, status: "pending" });

    if (insertKeyError) {
      if (insertKeyError.code === "23505") {
        return new Response(
          JSON.stringify({ error: "Order is being processed", code: "PENDING" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("Error inserting idempotency key:", insertKeyError);
      return new Response(
        JSON.stringify({ error: "Database error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    try {
      // Fetch all locations for assignment
      const { data: allLocations } = await supabase
        .from("locations")
        .select("id, name, short_name, address, is_open, accepts_pizza, legal_entity_id, vtb_shop_id");
      const locations: Location[] = allLocations || [];

      // Smart location assignment with legal entity
      const assignment = await assignLocation(supabase, body, locations);
      
      if (!assignment) {
        await supabase.from("idempotency_keys").update({ status: "failed" }).eq("key", idempotencyKey);
        return new Response(
          JSON.stringify({ error: "Нет доступной точки для выполнения заказа", code: "NO_LOCATION" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const assignedLocation = locations.find((l) => l.id === assignment.locationId);

      // Insert order with legal entity info
      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
          delivery_type: body.order_type,
          customer_name: body.customer_name,
          customer_phone: body.customer_phone,
          address_street: body.street || null,
          address_house: body.house || null,
          address_apartment: body.apartment || null,
          address_floor: body.floor || null,
          address_intercom: body.intercom || null,
          comment: body.comment || null,
          payment_method: body.payment_method,
          total_amount: body.total_amount,
          delivery_fee: body.delivery_fee,
          discount_amount: body.discount_amount,
          promo_code: body.promo_code || null,
          pickup_location_id: body.location_id || null,
          assigned_location_id: assignment.locationId,
          legal_entity_id: assignment.legalEntityId,
          payment_shop_id: assignment.vtbShopId,
          status: "new",
        })
        .select("id, order_number")
        .single();

      if (orderError) {
        console.error("Error creating order:", orderError);
        await supabase
          .from("idempotency_keys")
          .update({ status: "failed" })
          .eq("key", idempotencyKey);

        return new Response(
          JSON.stringify({ error: "Failed to create order" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Insert order items
      const orderItems = body.items.map((item) => ({
        order_id: order.id,
        menu_item_id: item.id,
        item_name: item.name,
        item_price: item.price,
        quantity: item.quantity,
        modifiers: item.modifiers,
      }));

      const { error: itemsError } = await supabase
        .from("order_items")
        .insert(orderItems);

      if (itemsError) {
        console.error("Error inserting order items:", itemsError);
      }

      // Use promo code if provided
      if (body.promo_code) {
        await supabase.rpc("use_promo_code", { _code: body.promo_code });
      }

      // Mark idempotency key as success
      await supabase
        .from("idempotency_keys")
        .update({ status: "success", order_id: order.id })
        .eq("key", idempotencyKey);

      // Send Telegram notification server-side
      try {
        let pickupPointName: string | null = null;

        if (body.order_type === "pickup" && body.location_id) {
          const loc = locations.find((l) => l.id === body.location_id);
          pickupPointName = loc?.name ?? null;
        }

        const addressParts = [body.street, body.house].filter(Boolean);
        if (body.apartment) addressParts.push(`кв. ${body.apartment}`);
        if (body.floor) addressParts.push(`этаж ${body.floor}`);
        const fullAddress = addressParts.length > 0 ? addressParts.join(", ") : "—";

        const paymentLabels: Record<string, string> = {
          cash: "Наличные",
          card: "Картой при получении",
          online: "Онлайн",
        };

        const subtotal = body.items.reduce((sum: number, i: OrderItem) => sum + i.price * i.quantity, 0);

        const telegramBody = {
          type: "order",
          order_type: body.order_type,
          order_number: order.order_number,
          customer_name: body.customer_name,
          customer_phone: body.customer_phone,
          address: fullAddress,
          pickup_point: pickupPointName,
          assigned_location: assignedLocation?.name ?? null,
          assigned_location_short: assignedLocation?.short_name ?? null,
          delivery_zone: body.delivery_zone,
          payment_method: paymentLabels[body.payment_method] ?? body.payment_method,
          payment_status: body.payment_method === "online" ? "ОЖИДАЕТ ОПЛАТЫ" : "ПРИ ПОЛУЧЕНИИ",
          items: body.items.map((i: OrderItem) => ({
            name: i.name,
            qty: i.quantity,
            price: i.price,
            modifiers: i.modifiers?.map((m) => `${m.option} (+${m.price}₽)`).filter((s: string) => !s.includes("+0₽")) ?? [],
          })),
          subtotal,
          delivery_fee: body.delivery_fee,
          total: body.total_amount,
          comment: body.comment,
        };

        const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
        await fetch(`${SUPABASE_URL}/functions/v1/send-telegram`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify(telegramBody),
        });
      } catch (telegramErr) {
        console.error("Telegram notification failed:", telegramErr);
      }

      return new Response(
        JSON.stringify({
          order_id: order.id,
          order_number: order.order_number,
          assigned_location: assignedLocation?.name ?? null,
          legal_entity_id: assignment.legalEntityId,
          vtb_shop_id: assignment.vtbShopId,
          success: true,
        }),
        { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (err) {
      await supabase
        .from("idempotency_keys")
        .update({ status: "failed" })
        .eq("key", idempotencyKey);
      throw err;
    }
  } catch (err) {
    console.error("Unhandled error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
