import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "X-Content-Type-Options": "nosniff",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action") || "list";
    const id = searchParams.get("id");

    // GET all zones
    if (req.method === "GET" && action === "list") {
      const { data: zones, error } = await supabase
        .from("delivery_zones")
        .select(`
          *,
          locations:location_id (
            id,
            name,
            short_name
          )
        `)
        .order("sort_order", { ascending: true });

      if (error) throw error;

      const { data: locations } = await supabase
        .from("locations")
        .select("id, name, short_name")
        .eq("is_active", true)
        .order("name");

      return new Response(JSON.stringify({
        zones: zones || [],
        locations: locations || []
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET single zone
    if (req.method === "GET" && id) {
      const { data: zone, error } = await supabase
        .from("delivery_zones")
        .select(`
          *,
          locations:location_id (
            id,
            name,
            short_name
          )
        `)
        .eq("id", id)
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ zone }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST - create zone
    if (req.method === "POST") {
      const body = await req.json();
      const { location_id, zone_name, keywords, is_default, sort_order, delivery_fee, min_order_amount, estimated_time } = body;

      if (!location_id || !zone_name) {
        return new Response(JSON.stringify({ error: "location_id and zone_name are required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // If setting as default, unset other defaults for this location
      if (is_default) {
        await supabase
          .from("delivery_zones")
          .update({ is_default: false })
          .eq("location_id", location_id)
          .eq("is_default", true);
      }

      const { data: zone, error } = await supabase
        .from("delivery_zones")
        .insert({
          location_id,
          zone_name,
          keywords: keywords || [],
          is_default: is_default || false,
          sort_order: sort_order || 0,
          delivery_fee: delivery_fee || 0,
          min_order_amount: min_order_amount || 0,
          estimated_time: estimated_time || null,
        })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ zone }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT - update zone
    if (req.method === "PUT" && id) {
      const body = await req.json();
      const { location_id, zone_name, keywords, is_default, sort_order, delivery_fee, min_order_amount, estimated_time } = body;

      // If setting as default, unset other defaults for this location
      if (is_default) {
        await supabase
          .from("delivery_zones")
          .update({ is_default: false })
          .eq("location_id", location_id)
          .eq("is_default", true)
          .neq("id", id);
      }

      const updates: any = {};
      if (zone_name !== undefined) updates.zone_name = zone_name;
      if (keywords !== undefined) updates.keywords = keywords;
      if (is_default !== undefined) updates.is_default = is_default;
      if (sort_order !== undefined) updates.sort_order = sort_order;
      if (delivery_fee !== undefined) updates.delivery_fee = delivery_fee;
      if (min_order_amount !== undefined) updates.min_order_amount = min_order_amount;
      if (estimated_time !== undefined) updates.estimated_time = estimated_time;

      const { data: zone, error } = await supabase
        .from("delivery_zones")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ zone }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DELETE zone
    if (req.method === "DELETE" && id) {
      const { error } = await supabase
        .from("delivery_zones")
        .delete()
        .eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("Delivery zones error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
