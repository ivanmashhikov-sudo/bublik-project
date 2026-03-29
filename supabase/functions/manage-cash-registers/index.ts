import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

const MAX_BODY_SIZE = 1024 * 100;

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

async function verifyAdmin(supabaseUrl: string, anonKey: string, authHeader: string) {
  try {
    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await client.auth.getUser();
    
    if (!user) return { isAdmin: false, userId: null };
    
    const adminClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: isAdmin } = await adminClient.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    
    return { isAdmin: !!isAdmin, userId: user.id };
  } catch {
    return { isAdmin: false, userId: null };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const contentLength = parseInt(req.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY_SIZE) {
    return new Response(JSON.stringify({ error: "Request too large" }), {
      status: 413,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { isAdmin, userId } = await verifyAdmin(supabaseUrl, anonKey, authHeader);
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const url = new URL(req.url);
    const path = url.pathname.split("/").pop() || "";
    const method = req.method;

    // GET /legal-entities - List all legal entities
    if (path === "legal-entities" && method === "GET") {
      const { data, error } = await supabase
        .from("legal_entities")
        .select("*")
        .order("name");
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST /legal-entities - Create legal entity
    if (path === "legal-entities" && method === "POST") {
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("legal_entities")
        .insert({
          name: body.name,
          inn: body.inn || null,
          kpp: body.kpp || null,
          address: body.address || null,
          phone: body.phone || null,
          email: body.email || null,
          bank_name: body.bank_name || "ВТБ",
          bank_account: body.bank_account || null,
          bank_bik: body.bank_bik || "044030707",
        })
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT /legal-entities/:id - Update legal entity
    if (path.startsWith("legal-entities/") && method === "PUT") {
      const id = path.split("/")[1];
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("legal_entities")
        .update({
          name: body.name,
          inn: body.inn,
          kpp: body.kpp,
          address: body.address,
          phone: body.phone,
          email: body.email,
          bank_name: body.bank_name,
          bank_account: body.bank_account,
          bank_bik: body.bank_bik,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DELETE /legal-entities/:id - Delete legal entity
    if (path.startsWith("legal-entities/") && method === "DELETE") {
      const id = path.split("/")[1];
      
      const { error } = await supabase
        .from("legal_entities")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /locations-with-entities - Get locations with entity info
    if (path === "locations-with-entities" && method === "GET") {
      const { data, error } = await supabase
        .from("locations")
        .select(`
          *,
          legal_entities(id, name),
          location_product_types(location_id, product_types(id, name, slug))
        `)
        .order("name");
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT /location-entity - Assign legal entity to location
    if (path === "location-entity" && method === "PUT") {
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("locations")
        .update({
          legal_entity_id: body.legal_entity_id,
          vtb_shop_id: body.vtb_shop_id,
        })
        .eq("id", body.location_id)
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /product-types - List all product types
    if (path === "product-types" && method === "GET") {
      const { data, error } = await supabase
        .from("product_types")
        .select("*")
        .order("priority", { ascending: false });
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT /location-product-types - Update product types for location
    if (path === "location-product-types" && method === "PUT") {
      const body = await req.json();
      const { location_id, product_type_ids } = body;
      
      // Delete existing mappings
      await supabase
        .from("location_product_types")
        .delete()
        .eq("location_id", location_id);
      
      // Insert new mappings
      if (product_type_ids && product_type_ids.length > 0) {
        const inserts = product_type_ids.map((typeId: string) => ({
          location_id,
          product_type_id: typeId,
        }));
        
        const { error } = await supabase
          .from("location_product_types")
          .insert(inserts);
        
        if (error) throw error;
      }
      
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
