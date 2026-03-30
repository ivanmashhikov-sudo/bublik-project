import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logSecurity, logInfo, logError, SecurityEventType } from "../_shared/logger.ts";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

const LOGIN_RATE_LIMIT = { max: 5, windowMs: 60_000, blockMs: 5 * 60_000 };
const ADMIN_CREATE_RATE_LIMIT = { max: 3, windowMs: 3_600_000 };

const loginAttempts = new Map<string, { count: number; resetAt: number; blockedUntil?: number }>();
const adminCreateAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function checkLoginRateLimit(ip: string): { limited: boolean; retryAfter?: number } {
  const now = Date.now();
  let entry = loginAttempts.get(ip);

  if (entry?.blockedUntil && now < entry.blockedUntil) {
    return { limited: true, retryAfter: Math.ceil((entry.blockedUntil - now) / 1000) };
  }

  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + LOGIN_RATE_LIMIT.windowMs };
    loginAttempts.set(ip, entry);
    return { limited: false };
  }

  entry.count++;

  if (entry.count > LOGIN_RATE_LIMIT.max) {
    entry.blockedUntil = now + LOGIN_RATE_LIMIT.blockMs;
    return { limited: true, retryAfter: Math.ceil(LOGIN_RATE_LIMIT.blockMs / 1000) };
  }

  return { limited: false };
}

function checkAdminCreateRateLimit(ip: string): { limited: boolean; retryAfter?: number } {
  const now = Date.now();
  let entry = adminCreateAttempts.get(ip);

  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + ADMIN_CREATE_RATE_LIMIT.windowMs };
    adminCreateAttempts.set(ip, entry);
    return { limited: false };
  }

  entry.count++;

  if (entry.count > ADMIN_CREATE_RATE_LIMIT.max) {
    return { limited: true, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }

  return { limited: false };
}

const MAX_BODY_SIZE = 1024 * 1024;

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.headers.get("content-length")) {
    const size = parseInt(req.headers.get("content-length") || "0");
    if (size > MAX_BODY_SIZE) {
      return new Response(JSON.stringify({ error: "Request too large" }), {
        status: 413,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) {
      logSecurity(SecurityEventType.FAILED_LOGIN, req, {
        reason: "No auth token",
      });
      return new Response(JSON.stringify({ error: "Не авторизован" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: caller.id, _role: "admin",
    });
    if (!isAdmin) {
      logSecurity(SecurityEventType.AUTH_ATTEMPT_BLOCKED, req, {
        userId: caller.id,
        reason: "Not admin",
      });
      return new Response(JSON.stringify({ error: "Нет прав" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    logInfo("Admin action started", req, {
      action: "unknown",
      adminUserId: caller.id,
    });

    const { action, email, password, user_id } = await req.json();

    const clientIP = getClientIP(req);

    if (action === "create") {
      const createLimit = checkAdminCreateRateLimit(clientIP);
      if (createLimit.limited) {
        return new Response(JSON.stringify({
          error: "Слишком много попыток создания администраторов",
          retryAfter: createLimit.retryAfter,
        }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(createLimit.retryAfter) },
        });
      }
    }

    if (action === "list") {
      // Get all admin user_ids
      const { data: roles } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");

      const admins = [];
      for (const r of roles || []) {
        const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(r.user_id);
        if (user) {
          admins.push({ id: user.id, email: user.email, created_at: user.created_at });
        }
      }
      return new Response(JSON.stringify({ admins }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create") {
      if (!email || !password) {
        return new Response(JSON.stringify({ error: "Email и пароль обязательны" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      logSecurity(SecurityEventType.ADMIN_ACTION, req, {
        action: "create_admin",
        targetEmail: email,
        adminUserId: caller.id,
      });
      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (createError) {
        logError("Failed to create admin", req, createError);
        return new Response(JSON.stringify({ error: createError.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: roleError } = await supabaseAdmin.from("user_roles").insert({
        user_id: newUser.user.id,
        role: "admin",
      });
      if (roleError) {
        logError("Failed to assign admin role", req, roleError);
        return new Response(JSON.stringify({ error: roleError.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      logInfo("Admin created", req, {
        action: "create_admin",
        newUserId: newUser.user.id,
        adminUserId: caller.id,
      });
      return new Response(JSON.stringify({ success: true, user: { id: newUser.user.id, email } }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete") {
      if (!user_id) {
        return new Response(JSON.stringify({ error: "user_id обязателен" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (user_id === caller.id) {
        return new Response(JSON.stringify({ error: "Нельзя удалить самого себя" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      logSecurity(SecurityEventType.ADMIN_ACTION, req, {
        action: "delete_admin",
        targetUserId: user_id,
        adminUserId: caller.id,
      });
      await supabaseAdmin.from("user_roles").delete().eq("user_id", user_id).eq("role", "admin");
      await supabaseAdmin.auth.admin.deleteUser(user_id);
      logInfo("Admin deleted", req, {
        action: "delete_admin",
        deletedUserId: user_id,
        adminUserId: caller.id,
      });
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Неизвестное действие" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
