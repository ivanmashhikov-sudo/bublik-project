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
    const phone = searchParams.get("phone");

    // GET list/search customers
    if (req.method === "GET" && action === "list") {
      const search = searchParams.get("search") || "";
      const sort = searchParams.get("sort") || "total_spent";
      const limit = parseInt(searchParams.get("limit") || "50");
      const offset = parseInt(searchParams.get("offset") || "0");

      let query = supabase
        .from("customers")
        .select("*", { count: "exact" })
        .eq("is_blocked", false);

      if (search) {
        query = query.or(`phone.ilike.%${search}%,name.ilike.%${search}%`);
      }

      const sortMap: Record<string, string> = {
        total_spent: "total_spent",
        total_orders: "total_orders",
        last_order: "last_order_at",
        created: "created_at",
      };
      const orderCol = sortMap[sort] || "total_spent";
      const orderAsc = sort === "last_order" || sort === "created";

      query = query.order(orderCol as any, { ascending: orderAsc });
      query = query.range(offset, offset + limit - 1);

      const { data: customers, error, count } = await query;

      if (error) throw error;

      // Get recent orders for each customer
      const customerIds = (customers || []).map(c => c.id);
      let orderStats: Record<string, any[]> = {};

      if (customerIds.length > 0) {
        const { data: orders } = await supabase
          .from("orders")
          .select("id, customer_phone, total_amount, status, created_at")
          .in("customer_phone", (customers || []).map(c => c.phone))
          .order("created_at", { ascending: false })
          .limit(100);

        orderStats = {};
        (orders || []).forEach((o: any) => {
          if (!orderStats[o.customer_phone]) orderStats[o.customer_phone] = [];
          if (orderStats[o.customer_phone].length < 5) {
            orderStats[o.customer_phone].push(o);
          }
        });
      }

      const customersWithOrders = (customers || []).map(c => ({
        ...c,
        recent_orders: orderStats[c.phone] || [],
      }));

      return new Response(JSON.stringify({
        customers: customersWithOrders,
        total: count || 0,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET single customer by id
    if (req.method === "GET" && id) {
      const { data: customer, error } = await supabase
        .from("customers")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      // Get customer orders
      const { data: orders } = await supabase
        .from("orders")
        .select("*, order_items(*)")
        .eq("customer_phone", customer.phone)
        .order("created_at", { ascending: false })
        .limit(20);

      return new Response(JSON.stringify({
        customer,
        orders: orders || [],
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET customer by phone
    if (req.method === "GET" && phone) {
      const { data: customer, error } = await supabase
        .from("customers")
        .select("*")
        .eq("phone", phone)
        .single();

      if (error && error.code !== "PGRST116") throw error;

      if (!customer) {
        return new Response(JSON.stringify({ customer: null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ customer }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT update customer
    if (req.method === "PUT" && id) {
      const body = await req.json();
      const { name, is_blocked, block_reason } = body;

      const updates: any = {};
      if (name !== undefined) updates.name = name;
      if (is_blocked !== undefined) updates.is_blocked = is_blocked;
      if (block_reason !== undefined) updates.block_reason = block_reason;
      updates.updated_at = new Date().toISOString();

      const { data: customer, error } = await supabase
        .from("customers")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ customer }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DELETE customer (soft delete - just block)
    if (req.method === "DELETE" && id) {
      const { error } = await supabase
        .from("customers")
        .update({ is_blocked: true, block_reason: "Удалён администратором", updated_at: new Date().toISOString() })
        .eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET stats
    if (req.method === "GET" && action === "stats") {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const { count: totalCustomers } = await supabase
        .from("customers")
        .select("*", { count: "exact", head: true })
        .eq("is_blocked", false);

      const { count: newCustomers30d } = await supabase
        .from("customers")
        .select("*", { count: "exact", head: true })
        .eq("is_blocked", false)
        .gte("created_at", thirtyDaysAgo);

      const { data: topSpenders } = await supabase
        .from("customers")
        .select("id, phone, name, total_spent, total_orders")
        .eq("is_blocked", false)
        .order("total_spent", { ascending: false })
        .limit(10);

      const { data: recentCustomers } = await supabase
        .from("customers")
        .select("id, phone, name, created_at, last_order_at")
        .eq("is_blocked", false)
        .not("last_order_at", "is", null)
        .order("last_order_at", { ascending: false })
        .limit(10);

      return new Response(JSON.stringify({
        stats: {
          total_customers: totalCustomers || 0,
          new_customers_30d: newCustomers30d || 0,
          top_spenders: topSpenders || [],
          recent_customers: recentCustomers || [],
        }
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid request" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("Customers error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
