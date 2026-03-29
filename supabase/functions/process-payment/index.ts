import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_SIZE = 1024 * 100;

const ipRateLimits = new Map<string, { count: number; resetAt: number }>();

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipRateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRateLimits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count++;
  return entry.count > 20;
}

async function createYooKassaPayment(
  shopId: string,
  secretKey: string,
  amount: number,
  orderId: string,
  orderNumber: string,
  description: string
): Promise<{ paymentId: string; confirmationUrl: string }> {
  const idempotenceKey = `${orderId}_${Date.now()}`;
  
  const response = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotence-Key": idempotenceKey,
      "Authorization": `Basic ${btoa(`${shopId}:${secretKey}`)}`,
    },
    body: JSON.stringify({
      amount: {
        value: amount.toFixed(2),
        currency: "RUB",
      },
      description: description,
      metadata: {
        order_id: orderId,
        order_number: orderNumber,
      },
      confirmation: {
        type: "redirect",
        return_url: `${Deno.env.get("SITE_URL") || ""}/order/${orderId}`,
      },
      capture: true,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("YooKassa error:", error);
    throw new Error(`YooKassa API error: ${response.status}`);
  }

  const data = await response.json();
  return {
    paymentId: data.id,
    confirmationUrl: data.confirmation.confirmation_url,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const contentLength = parseInt(req.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY_SIZE) {
    return new Response(
      JSON.stringify({ error: "Request too large" }),
      { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const clientIP = getClientIP(req);
  if (isRateLimited(clientIP)) {
    return new Response(
      JSON.stringify({ error: "Too many requests" }),
      { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const { orderId } = await req.json();

    if (!orderId) {
      return new Response(
        JSON.stringify({ error: "orderId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!UUID_REGEX.test(orderId)) {
      return new Response(
        JSON.stringify({ error: "Invalid orderId format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Get order with location and legal entity info
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(`
        id,
        order_number,
        total_amount,
        customer_name,
        assigned_location_id,
        legal_entity_id,
        payment_shop_id,
        locations (
          name,
          vtb_shop_id,
          legal_entities (
            name,
            inn
          )
        )
      `)
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return new Response(
        JSON.stringify({ error: "Order not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (order.payment_shop_id) {
      return new Response(
        JSON.stringify({ error: "Payment already initiated" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get VTB credentials for this location
    const location = order.locations as any;
    const shopId = location?.vtb_shop_id || Deno.env.get("VTB_SHOP_ID_DEFAULT");
    
    // Map shop_id to secret key
    const secretKeys: Record<string, string | undefined> = {
      [Deno.env.get("VTB_SHOP_ID_1") || ""]: Deno.env.get("VTB_SECRET_KEY_1"),
      [Deno.env.get("VTB_SHOP_ID_2") || ""]: Deno.env.get("VTB_SECRET_KEY_2"),
      [Deno.env.get("VTB_SHOP_ID_3") || ""]: Deno.env.get("VTB_SECRET_KEY_3"),
      [Deno.env.get("VTB_SHOP_ID_DEFAULT") || ""]: Deno.env.get("VTB_SECRET_KEY_DEFAULT"),
    };
    
    const secretKey = secretKeys[shopId] || Deno.env.get("VTB_SECRET_KEY_DEFAULT");

    if (!shopId || !secretKey) {
      // Fallback to mock payment
      const paymentId = `mock_${orderId}_${Date.now()}`;
      const origin = req.headers.get("origin") || "";
      const redirectUrl = `${origin}/checkout/mock-pay?amount=${order.total_amount}&order=${orderId}`;

      await supabase
        .from("orders")
        .update({ payment_id: paymentId, payment_status: "pending" })
        .eq("id", orderId);

      return new Response(
        JSON.stringify({ paymentId, redirectUrl, mock: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create real YooKassa payment
    const description = `Заказ #${order.order_number} - ${order.customer_name}`;
    
    const { paymentId, confirmationUrl } = await createYooKassaPayment(
      shopId,
      secretKey,
      Number(order.total_amount),
      order.id,
      String(order.order_number),
      description
    );

    // Update order with payment info
    await supabase
      .from("orders")
      .update({ 
        payment_id: paymentId, 
        payment_status: "pending",
        payment_shop_id: shopId,
      })
      .eq("id", orderId);

    return new Response(
      JSON.stringify({ 
        paymentId, 
        confirmationUrl,
        mock: false,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Process payment error:", err);
    
    // Fallback to mock on error
    const { orderId } = await req.json().catch(() => ({}));
    if (orderId) {
      try {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );
        const paymentId = `mock_${orderId}_${Date.now()}`;
        const origin = req.headers.get("origin") || "";
        const redirectUrl = `${origin}/checkout/mock-pay?amount=0&order=${orderId}`;
        
        await supabase
          .from("orders")
          .update({ payment_id: paymentId, payment_status: "pending" })
          .eq("id", orderId)
          .eq("payment_id", null);

        return new Response(
          JSON.stringify({ paymentId, redirectUrl, mock: true, fallback: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch {}
    }

    return new Response(
      JSON.stringify({ error: "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
