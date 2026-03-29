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

async function verifyAdmin(supabaseUrl: string, anonKey: string, authHeader: string) {
  try {
    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await client.auth.getUser();
    
    if (!user) return { isAdmin: false, userId: null };
    
    const adminClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_KEY")!);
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
  const url = new URL(req.url);
  const pathParts = url.pathname.split("/").filter(Boolean);
  const resource = pathParts[pathParts.length - 1];
  const method = req.method;

  // Public endpoints
  if (resource === "locations-public" && method === "GET") {
    const { data, error } = await supabase
      .from("locations")
      .select(`
        id, name, address, phone, phone_2, short_name, 
        is_open, is_active, sort_order, image_url,
        latitude, longitude, accepts_pizza, map_coords,
        location_schedule (
          day_of_week, open_time, close_time, is_working
        )
      `)
      .eq("is_active", true)
      .order("sort_order")
      .order("name");
    
    if (error) return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (resource === "banners-public" && method === "GET") {
    const { data, error } = await supabase
      .from("banners")
      .select("*")
      .eq("is_active", true)
      .is("end_date", null)
      .or("end_date.gt.now(),end_date.is.null")
      .order("sort_order");
    
    if (error) return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Admin endpoints - verify auth
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { isAdmin } = await verifyAdmin(supabaseUrl, anonKey, authHeader);
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    // === LOCATIONS ===

    if (resource === "locations" && method === "GET") {
      const { data, error } = await supabase
        .from("locations")
        .select(`
          *,
          location_schedule (
            day_of_week, open_time, close_time, is_working
          )
        `)
        .order("sort_order")
        .order("name");
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource === "locations" && method === "POST") {
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("locations")
        .insert({
          name: body.name,
          address: body.address,
          phone: body.phone,
          phone_2: body.phone_2,
          short_name: body.short_name,
          latitude: body.latitude,
          longitude: body.longitude,
          map_coords: body.map_coords,
          is_open: body.is_open ?? true,
          is_active: body.is_active ?? true,
          sort_order: body.sort_order ?? 0,
          image_url: body.image_url,
          description: body.description,
          accepts_pizza: body.accepts_pizza ?? false,
        })
        .select()
        .single();
      
      if (error) throw error;

      // Create default schedule (08:00-18:00, 7 days)
      for (let day = 0; day <= 6; day++) {
        await supabase.from("location_schedule").insert({
          location_id: data.id,
          day_of_week: day,
          open_time: "08:00",
          close_time: "18:00",
          is_working: true,
        });
      }

      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource.startsWith("locations/") && method === "PUT") {
      const id = resource.split("/")[1];
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("locations")
        .update({
          name: body.name,
          address: body.address,
          phone: body.phone,
          phone_2: body.phone_2,
          short_name: body.short_name,
          latitude: body.latitude,
          longitude: body.longitude,
          map_coords: body.map_coords,
          is_open: body.is_open,
          is_active: body.is_active,
          sort_order: body.sort_order,
          image_url: body.image_url,
          description: body.description,
          accepts_pizza: body.accepts_pizza,
        })
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource.startsWith("locations/") && method === "DELETE") {
      const id = resource.split("/")[1];
      
      const { error } = await supabase
        .from("locations")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === SCHEDULE ===

    if (resource === "schedule" && method === "PUT") {
      const body = await req.json();
      const { location_id, schedule } = body;
      
      // Delete existing schedule
      await supabase
        .from("location_schedule")
        .delete()
        .eq("location_id", location_id);
      
      // Insert new schedule
      if (schedule && schedule.length > 0) {
        const inserts = schedule.map((s: any) => ({
          location_id,
          day_of_week: s.day_of_week,
          open_time: s.open_time,
          close_time: s.close_time,
          is_working: s.is_working,
        }));
        
        const { error } = await supabase
          .from("location_schedule")
          .insert(inserts);
        
        if (error) throw error;
      }
      
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === BANNERS ===

    if (resource === "banners" && method === "GET") {
      const { data, error } = await supabase
        .from("banners")
        .select("*")
        .order("sort_order")
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource === "banners" && method === "POST") {
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("banners")
        .insert({
          title: body.title,
          subtitle: body.subtitle,
          image_url: body.image_url,
          link: body.link,
          button_text: body.button_text,
          is_active: body.is_active ?? true,
          sort_order: body.sort_order ?? 0,
          start_date: body.start_date,
          end_date: body.end_date,
          location_id: body.location_id,
        })
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource.startsWith("banners/") && method === "PUT") {
      const id = resource.split("/")[1];
      const body = await req.json();
      
      const { data, error } = await supabase
        .from("banners")
        .update({
          title: body.title,
          subtitle: body.subtitle,
          image_url: body.image_url,
          link: body.link,
          button_text: body.button_text,
          is_active: body.is_active,
          sort_order: body.sort_order,
          start_date: body.start_date,
          end_date: body.end_date,
          location_id: body.location_id,
        })
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (resource.startsWith("banners/") && method === "DELETE") {
      const id = resource.split("/")[1];
      
      const { error } = await supabase
        .from("banners")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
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
