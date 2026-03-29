import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const TELEGRAM_CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID");

    if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
      throw new Error("Telegram credentials not configured");
    }

    const body = await req.json();
    let text = "";

    if (body.type === "booking") {
      text = `🪑 *Новая бронь*\n\n👤 ${body.name}\n📞 ${body.phone}\n📅 ${body.date} в ${body.time}\n👥 Гостей: ${body.guests}`;
    } else if (body.type === "order") {
      const orderTypeLabel = body.order_type === "pickup" ? "САМОВЫВОЗ" : "ДОСТАВКА";

      // Detect pizza in items
      const items = body.items || [];
      const hasPizza = items.some((i: any) => i.name?.toLowerCase().includes("пицц"));
      const orderEmoji = hasPizza ? "🍕" : body.order_type === "pickup" ? "🏃" : "🚚";

      text = `${orderEmoji} *ЗАКАЗ #${body.order_number} — ${orderTypeLabel}*\n\n`;

      // Assigned location (always show)
      if (body.assigned_location) {
        text += `🏭 *ФИЛИАЛ:* ${body.assigned_location}\n`;
      }

      if (hasPizza && body.order_type === "pickup") {
        text += `⚠️ *ПИЦЦА — только самовывоз*\n`;
      }

      // Pickup point
      if (body.order_type === "pickup" && body.pickup_point) {
        text += `📍 *ТОЧКА:* ${body.pickup_point}\n`;
      }

      text += `👤 *КЛИЕНТ:* ${body.customer_name}\n`;
      text += `📞 *ТЕЛЕФОН:* ${body.customer_phone}\n`;
      text += `🏠 *АДРЕС:* ${body.address || "—"}\n`;

      if (body.order_type === "delivery" && body.delivery_zone) {
        text += `🗺 *РАЙОН:* ${body.delivery_zone}\n`;
      }

      text += `\n💳 *ОПЛАТА:* ${body.payment_method || "—"}\n`;

      const paymentStatus = body.payment_status || "ОЖИДАЕТ ОПЛАТЫ";
      const statusEmoji = paymentStatus === "ОПЛАЧЕНО" ? "🟢" : "🟡";
      text += `${statusEmoji} *СТАТУС:* ${paymentStatus}\n`;

      // Items with modifiers
      text += `\n🛒 *СОСТАВ ЗАКАЗА:*\n`;
      items.forEach((i: { name: string; qty: number; price: number; modifiers?: string[] }, idx: number) => {
        text += `${idx + 1}. ${i.name} x${i.qty} — ${i.price * i.qty} ₽\n`;
        if (i.modifiers && i.modifiers.length > 0) {
          i.modifiers.forEach((mod: string) => {
            text += `   + ${mod}\n`;
          });
        }
      });

      text += `-------------------\n`;

      const subtotal = body.subtotal ?? body.total;
      const deliveryFee = body.delivery_fee ?? 0;

      text += `📦 *ТОВАРЫ:* ${subtotal} ₽\n`;
      text += `🚚 *ДОСТАВКА:* ${deliveryFee > 0 ? `${deliveryFee} ₽` : "Бесплатно"}\n`;
      text += `💰 *ИТОГО: ${body.total} ₽*`;

      if (body.comment) {
        text += `\n\n💬 *КОММЕНТАРИЙ:* ${body.comment}`;
      }
    } else {
      throw new Error("Unknown message type");
    }

    const telegramUrl = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
    const res = await fetch(telegramUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text,
        parse_mode: "Markdown",
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Telegram API error: ${err}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
