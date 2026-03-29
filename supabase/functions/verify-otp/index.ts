import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_BODY_SIZE = 1024 * 100;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW = 60_000;

const ipRateLimits = new Map<string, { count: number; resetAt: number }>();
const phoneCodeAttempts = new Map<string, { count: number; resetAt: number; lockedUntil?: number }>();

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function checkIPRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipRateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT_MAX;
}

function checkCodeAttempts(phone: string): boolean {
  const now = Date.now();
  const entry = phoneCodeAttempts.get(phone);

  if (entry?.lockedUntil && now < entry.lockedUntil) {
    return true;
  }

  if (!entry || now > entry.resetAt) {
    phoneCodeAttempts.set(phone, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }

  entry.count++;

  if (entry.count > 5) {
    entry.lockedUntil = now + 15 * 60 * 1000;
    return true;
  }

  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const contentLength = parseInt(req.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY_SIZE) {
    return new Response(
      JSON.stringify({ valid: false, error: "Request too large" }),
      { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const clientIP = getClientIP(req);
    const { phone, code } = await req.json();

    if (checkIPRateLimit(clientIP)) {
      return new Response(
        JSON.stringify({ valid: false, error: "Слишком много запросов. Попробуйте через минуту." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!phone || !code) {
      return new Response(
        JSON.stringify({ valid: false, error: "Phone and code required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (checkCodeAttempts(phone)) {
      return new Response(
        JSON.stringify({ valid: false, error: "Слишком много попыток. Попробуйте через 15 минут." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data, error } = await supabase
      .from("otp_codes")
      .select("code, expires_at")
      .eq("phone", phone)
      .single();

    if (error || !data) {
      return new Response(
        JSON.stringify({ valid: false, error: "Код не найден. Запросите новый." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new Date(data.expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ valid: false, error: "Код истёк. Запросите новый." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (data.code !== code) {
      return new Response(
        JSON.stringify({ valid: false, error: "Неверный код" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Delete used code
    await supabase.from("otp_codes").delete().eq("phone", phone);

    return new Response(
      JSON.stringify({ valid: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Verify OTP error:", error);
    return new Response(
      JSON.stringify({ valid: false, error: "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
