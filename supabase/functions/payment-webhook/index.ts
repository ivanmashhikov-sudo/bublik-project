import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "X-Content-Type-Options": "nosniff",
};

const MAX_BODY_SIZE = 1024 * 1024;

async function verifyYooKassaSignature(
  body: string,
  signature: string,
  secret: string
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
    const expectedSignature = btoa(String.fromCharCode(...new Uint8Array(signed)));
    return signature === expectedSignature;
  } catch {
    return false;
  }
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

  try {
    const bodyText = await req.text();
    const body = JSON.parse(bodyText);

    const yookassaSignature = req.headers.get("yookassa-signature");

    // Verify signature based on shop_id in the payment
    const paymentShopId = body.object?.metadata?.shop_id || 
                          body.object?.payment_method_data?.type;
    
    // Get the appropriate secret key for this shop
    const secretKeys: Record<string, string | undefined> = {
      [Deno.env.get("VTB_SHOP_ID_1") || ""]: Deno.env.get("VTB_SECRET_KEY_1"),
      [Deno.env.get("VTB_SHOP_ID_2") || ""]: Deno.env.get("VTB_SECRET_KEY_2"),
      [Deno.env.get("VTB_SHOP_ID_3") || ""]: Deno.env.get("VTB_SECRET_KEY_3"),
      [Deno.env.get("VTB_SHOP_ID_DEFAULT") || ""]: Deno.env.get("VTB_SECRET_KEY_DEFAULT"),
    };

    const shopId = paymentShopId;
    const secretKey = secretKeys[shopId] || Deno.env.get("VTB_SECRET_KEY_DEFAULT");

    // If we have YooKassa configured, verify signature
    if (yookassaSignature && secretKey) {
      const isValid = await verifyYooKassaSignature(bodyText, yookassaSignature, secretKey);
      if (!isValid) {
        console.error("Invalid YooKassa signature");
        return new Response(
          JSON.stringify({ error: "Invalid signature" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (yookassaSignature && !secretKey) {
      return new Response(
        JSON.stringify({ error: "Webhook not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse payment notification
    const orderId = body.object?.metadata?.order_id || body.orderId;
    const yooKassaStatus = body.object?.status;
    const paymentId = body.object?.id;

    // Map YooKassa status to our status
    let status: "pending" | "paid" | "failed" = "pending";
    if (yooKassaStatus === "succeeded") {
      status = "paid";
    } else if (yooKassaStatus === "canceled" || yooKassaStatus === "refunded") {
      status = "failed";
    }

    if (!orderId) {
      return new Response(
        JSON.stringify({ error: "Missing orderId" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get current order status
    const { data: currentOrder, error: fetchError } = await supabase
      .from("orders")
      .select("id, payment_status, payment_id")
      .eq("id", orderId)
      .single();

    if (fetchError || !currentOrder) {
      return new Response(
        JSON.stringify({ error: "Order not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Idempotent response if already in this status
    if (currentOrder.payment_status === status) {
      return new Response(
        JSON.stringify({ success: true, idempotent: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Cannot change status of paid order (except to refunded)
    if (currentOrder.payment_status === "paid" && status !== "failed") {
      return new Response(
        JSON.stringify({ error: "Cannot change status of paid order" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Update order
    const updateData: Record<string, unknown> = { payment_status: status };
    if (paymentId) {
      updateData.payment_id = paymentId;
    }

    const { error: updateError } = await supabase
      .from("orders")
      .update(updateData)
      .eq("id", orderId)
      .eq("payment_status", currentOrder.payment_status);

    if (updateError) {
      if (updateError.code === "23505") {
        return new Response(
          JSON.stringify({ success: true, idempotent: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("Failed to update order:", updateError);
      return new Response(
        JSON.stringify({ error: "Failed to update order" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Send notification about payment status change
    if (status === "paid") {
      try {
        const { data: orderData } = await supabase
          .from("orders")
          .select("order_number, customer_phone, locations(name)")
          .eq("id", orderId)
          .single();

        if (orderData) {
          const locationName = (orderData.locations as any)?.name || "";
          await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-telegram`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
            },
            body: JSON.stringify({
              type: "payment_received",
              order_number: orderData.order_number,
              location: locationName,
            }),
          });
        }
      } catch (notifyError) {
        console.error("Failed to send notification:", notifyError);
      }
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Webhook error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
