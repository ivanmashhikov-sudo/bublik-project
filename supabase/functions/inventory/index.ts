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

    // GET items list
    if (req.method === "GET" && action === "list") {
      const categoryId = searchParams.get("category");
      const showLowStock = searchParams.get("low_stock") === "true";

      let query = supabase
        .from("inventory_items")
        .select(`
          *,
          inventory_categories:id(name, sort_order)
        `)
        .eq("is_active", true)
        .order("name");

      if (categoryId) {
        query = query.eq("category_id", categoryId);
      }

      if (showLowStock) {
        query = query.lte("current_stock", supabase.rpc("get_low_stock_items").select("item_id").single().select("item_id"));
      }

      const { data: items, error } = await query;
      if (error) throw error;

      const { data: categories } = await supabase
        .from("inventory_categories")
        .select("*")
        .order("sort_order");

      // Get low stock items separately
      const { data: lowStockItems } = await supabase
        .from("inventory_items")
        .select("id, name, current_stock, min_stock, unit")
        .eq("is_active", true)
        .lte("current_stock", supabase.rpc("get_low_stock_items").select("min_stock"));

      // Manual low stock calculation
      const itemsWithLowStock = (items || []).map(item => ({
        ...item,
        is_low_stock: item.current_stock <= item.min_stock,
      }));

      return new Response(JSON.stringify({
        items: itemsWithLowStock,
        categories: categories || [],
        low_stock_count: itemsWithLowStock.filter(i => i.is_low_stock).length,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET single item
    if (req.method === "GET" && id) {
      const { data: item, error } = await supabase
        .from("inventory_items")
        .select(`
          *,
          inventory_categories:id(name)
        `)
        .eq("id", id)
        .single();

      if (error) throw error;

      // Get recent movements
      const { data: movements } = await supabase
        .from("inventory_movements")
        .select("*")
        .eq("item_id", id)
        .order("created_at", { ascending: false })
        .limit(20);

      return new Response(JSON.stringify({ item, movements: movements || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET categories
    if (req.method === "GET" && action === "categories") {
      const { data: categories, error } = await supabase
        .from("inventory_categories")
        .select("*")
        .order("sort_order");

      if (error) throw error;

      return new Response(JSON.stringify({ categories }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET stats
    if (req.method === "GET" && action === "stats") {
      const { count: totalItems } = await supabase
        .from("inventory_items")
        .select("*", { count: "exact", head: true })
        .eq("is_active", true);

      const { data: lowStockItems } = await supabase
        .from("inventory_items")
        .select("id, name, current_stock, min_stock, unit")
        .eq("is_active", true)
        .lte("current_stock", supabase.rpc("get_low_stock_items").select("item_id").single().select("item_id"));

      // Manual calculation
      const { data: allItems } = await supabase
        .from("inventory_items")
        .select("id, current_stock, min_stock, cost_per_unit")
        .eq("is_active", true);

      const lowStock = (allItems || []).filter(i => i.current_stock <= i.min_stock);
      const totalValue = (allItems || []).reduce((sum, i) => sum + (i.current_stock * i.cost_per_unit), 0);

      return new Response(JSON.stringify({
        stats: {
          total_items: totalItems || 0,
          low_stock_count: lowStock.length,
          total_value: totalValue,
        }
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST create category
    if (req.method === "POST" && action === "category") {
      const body = await req.json();
      const { name, sort_order } = body;

      if (!name) {
        return new Response(JSON.stringify({ error: "Name is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: category, error } = await supabase
        .from("inventory_categories")
        .insert({ name, sort_order: sort_order || 0 })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ category }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST create item
    if (req.method === "POST") {
      const body = await req.json();
      const { 
        name, category_id, unit, current_stock, min_stock, 
        cost_per_unit, supplier 
      } = body;

      if (!name) {
        return new Response(JSON.stringify({ error: "Name is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: item, error } = await supabase
        .from("inventory_items")
        .insert({
          name,
          category_id: category_id || null,
          unit: unit || "шт",
          current_stock: current_stock || 0,
          min_stock: min_stock || 0,
          cost_per_unit: cost_per_unit || 0,
          supplier: supplier || null,
          last_restocked_at: current_stock > 0 ? new Date().toISOString() : null,
        })
        .select()
        .single();

      if (error) throw error;

      // If initial stock > 0, add movement
      if (current_stock > 0) {
        await supabase.from("inventory_movements").insert({
          item_id: item.id,
          movement_type: "in",
          quantity: current_stock,
          reason: "Начальный остаток",
        });
      }

      return new Response(JSON.stringify({ item }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT update item
    if (req.method === "PUT" && id) {
      const body = await req.json();
      const { 
        name, category_id, unit, min_stock, 
        cost_per_unit, supplier, is_active 
      } = body;

      const updates: any = {};
      if (name !== undefined) updates.name = name;
      if (category_id !== undefined) updates.category_id = category_id;
      if (unit !== undefined) updates.unit = unit;
      if (min_stock !== undefined) updates.min_stock = min_stock;
      if (cost_per_unit !== undefined) updates.cost_per_unit = cost_per_unit;
      if (supplier !== undefined) updates.supplier = supplier;
      if (is_active !== undefined) updates.is_active = is_active;
      updates.updated_at = new Date().toISOString();

      const { data: item, error } = await supabase
        .from("inventory_items")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ item }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST stock adjustment (restock/usage)
    if (req.method === "POST" && action === "adjust") {
      const body = await req.json();
      const { item_id, quantity, movement_type, reason } = body;

      if (!item_id || !quantity || !movement_type) {
        return new Response(JSON.stringify({ error: "item_id, quantity, movement_type required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (movement_type !== "in" && movement_type !== "out" && movement_type !== "adjustment") {
        return new Response(JSON.stringify({ error: "Invalid movement_type" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: item, error: itemError } = await supabase
        .from("inventory_items")
        .select("current_stock")
        .eq("id", item_id)
        .single();

      if (itemError) throw itemError;

      let newStock: number;
      if (movement_type === "in") {
        newStock = Number(item.current_stock) + Number(quantity);
      } else if (movement_type === "out") {
        newStock = Number(item.current_stock) - Number(quantity);
        if (newStock < 0) newStock = 0;
      } else {
        newStock = Number(quantity);
      }

      const { error: updateError } = await supabase
        .from("inventory_items")
        .update({
          current_stock: newStock,
          last_restocked_at: movement_type === "in" ? new Date().toISOString() : item.last_restocked_at,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item_id);

      if (updateError) throw updateError;

      const { error: movError } = await supabase.from("inventory_movements").insert({
        item_id,
        movement_type,
        quantity: movement_type === "adjustment" ? Math.abs(newStock - Number(item.current_stock)) : quantity,
        reason: reason || null,
      });

      if (movError) throw movError;

      return new Response(JSON.stringify({ 
        success: true, 
        new_stock: newStock 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DELETE item
    if (req.method === "DELETE" && id) {
      const { error } = await supabase
        .from("inventory_items")
        .update({ is_active: false })
        .eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid request" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("Inventory error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
