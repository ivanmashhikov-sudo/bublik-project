import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_BODY_SIZE = 1024 * 100;
const RATE_LIMIT_WINDOW = 60_000;
const RATE_LIMIT_MAX = 5;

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

function checkRateLimit(
  rateLimits: Map<string, { count: number; resetAt: number }>,
  key: string,
  max: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count++;
  return entry.count > max;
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
    const clientIP = getClientIP(req);
    const { phone } = await req.json();
    if (!phone || typeof phone !== "string") {
      return new Response(
        JSON.stringify({ error: "Phone required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (checkRateLimit(ipRateLimits, clientIP, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
      return new Response(
        JSON.stringify({ error: "Слишком много запросов с вашего IP. Попробуйте через минуту." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (checkRateLimit(phoneRateLimits, phone, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
      return new Response(
        JSON.stringify({ error: "Слишком много запросов. Попробуйте через минуту." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate 4-digit code
    const code = String(Math.floor(1000 + Math.random() * 9000));

    // Store code with 5-min expiry via Supabase
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Upsert OTP in a simple approach: store in a KV-style table or use cache
    // For simplicity, we'll send via Telegram bot as a "self-notification" approach
    // In production, replace with SMS provider (SMS.ru, SMSC, etc.)

    // Store OTP temporarily in DB
    await supabase.from("otp_codes").upsert(
      { phone, code, expires_at: new Date(Date.now() + 5 * 60_000).toISOString() },
      { onConflict: "phone" }
    );

    // Mask phone for logging
    const maskedPhone = `${phone.substring(0, 4)}***${phone.slice(-3)}`;
    console.log(`OTP requested for ${maskedPhone}`);

    // Send via Telegram
    const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const TELEGRAM_CHAT_ID = Deno.env.get("TELEGRAM_CHAT_ID");
    if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
      await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: TELEGRAM_CHAT_ID,
          text: `🔑 Код подтверждения для ${maskedPhone}: *${code}*`,
          parse_mode: "Markdown",
        }),
      });
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("OTP error:", error);
    return new Response(
      JSON.stringify({ error: "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
