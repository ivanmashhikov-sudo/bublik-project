import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || "*").split(",").map(s => s.trim());
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS.join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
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

    const body = await req.json();
    const { 
      date_from, 
      date_to, 
      location_id,
      type = "summary" 
    } = body;

    const dateFrom = date_from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const dateTo = date_to || new Date().toISOString();

    let locationFilter = "";
    let params: any[] = [dateFrom, dateTo];
    
    if (location_id) {
      locationFilter = "AND assigned_location_id = $3";
      params.push(location_id);
    }

    // === SUMMARY STATS ===
    if (type === "summary" || type === "all") {
      const summaryQuery = `
        SELECT 
          COUNT(*) as total_orders,
          COALESCE(SUM(total_amount), 0) as total_revenue,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as paid_revenue,
          COALESCE(SUM(delivery_fee), 0) as total_delivery_fees,
          COALESCE(AVG(total_amount), 0) as avg_order_value,
          COUNT(DISTINCT customer_phone) as unique_customers
        FROM orders
        WHERE created_at >= $1 AND created_at <= $2
          AND status NOT IN ('cancelled')
          ${locationFilter}
      `;
      
      const { data: summary } = await supabase.rpc("exec_sql", { 
        query: summaryQuery, 
        params: params 
      }).select();
      
      // Fallback query using regular supabase
      const ordersResult = await supabase
        .from("orders")
        .select(`
          id, total_amount, payment_status, delivery_fee, customer_phone, created_at
        `)
        .gte("created_at", dateFrom)
        .lte("created_at", dateTo)
        .neq("status", "cancelled");
      
      if (location_id) {
        ordersResult.eq("assigned_location_id", location_id);
      }
      
      const orders = ordersResult.data || [];
      
      const summaryStats = {
        total_orders: orders.length,
        total_revenue: orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0),
        paid_revenue: orders.reduce((sum, o) => sum + (o.payment_status === "paid" ? (Number(o.total_amount) || 0) : 0), 0),
        total_delivery_fees: orders.reduce((sum, o) => sum + (Number(o.delivery_fee) || 0), 0),
        avg_order_value: orders.length > 0 
          ? orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0) / orders.length 
          : 0,
        unique_customers: new Set(orders.map(o => o.customer_phone)).size,
      };

      // Orders by status
      const statusCounts = orders.reduce((acc, o) => {
        acc[o.payment_status || "pending"] = (acc[o.payment_status || "pending"] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // Daily breakdown
      const dailyData: Record<string, { orders: number; revenue: number }> = {};
      orders.forEach(o => {
        const date = new Date(o.created_at).toISOString().split("T")[0];
        if (!dailyData[date]) dailyData[date] = { orders: 0, revenue: 0 };
        dailyData[date].orders++;
        dailyData[date].revenue += Number(o.total_amount) || 0;
      });

      const daily = Object.entries(dailyData)
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date));

      return new Response(JSON.stringify({
        summary: summaryStats,
        status_counts: statusCounts,
        daily,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === TOP PRODUCTS ===
    if (type === "products" || type === "all") {
      const { data: topProducts } = await supabase
        .from("order_items")
        .select(`
          item_name,
          quantity,
          item_price
        `)
        .gte("created_at", dateFrom)
        .lte("created_at", dateTo);

      const productStats: Record<string, { name: string; quantity: number; revenue: number }> = {};
      
      (topProducts || []).forEach((item: any) => {
        const name = item.item_name || "Unknown";
        if (!productStats[name]) {
          productStats[name] = { name, quantity: 0, revenue: 0 };
        }
        productStats[name].quantity += item.quantity || 1;
        productStats[name].revenue += (item.item_price || 0) * (item.quantity || 1);
      });

      const topProductsList = Object.values(productStats)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 20);

      return new Response(JSON.stringify({ top_products: topProductsList }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === HOURLY STATS ===
    if (type === "hours" || type === "all") {
      const { data: orders } = await supabase
        .from("orders")
        .select("created_at, total_amount")
        .gte("created_at", dateFrom)
        .lte("created_at", dateTo)
        .neq("status", "cancelled");

      if (location_id) {
        await supabase
          .from("orders")
          .select("created_at, total_amount")
          .gte("created_at", dateFrom)
          .lte("created_at", dateTo)
          .neq("status", "cancelled")
          .eq("assigned_location_id", location_id);
      }

      const hourlyData: number[] = Array(24).fill(0);
      const hourlyRevenue: number[] = Array(24).fill(0);
      
      (orders || []).forEach((o: any) => {
        const hour = new Date(o.created_at).getHours();
        hourlyData[hour]++;
        hourlyRevenue[hour] += Number(o.total_amount) || 0;
      });

      const hourly = hourlyData.map((count, hour) => ({
        hour,
        hour_label: `${hour.toString().padStart(2, "0")}:00`,
        orders: count,
        revenue: hourlyRevenue[hour],
      }));

      return new Response(JSON.stringify({ hourly }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === LOCATION COMPARISON ===
    if (type === "locations" || type === "all") {
      const { data: locationStats } = await supabase
        .from("orders")
        .select(`
          assigned_location_id,
          total_amount,
          payment_status
        `)
        .gte("created_at", dateFrom)
        .lte("created_at", dateTo)
        .neq("status", "cancelled");

      const locationData: Record<string, { orders: number; revenue: number; paid: number }> = {};
      
      (locationStats || []).forEach((o: any) => {
        const locId = o.assigned_location_id || "unknown";
        if (!locationData[locId]) {
          locationData[locId] = { orders: 0, revenue: 0, paid: 0 };
        }
        locationData[locId].orders++;
        locationData[locId].revenue += Number(o.total_amount) || 0;
        if (o.payment_status === "paid") {
          locationData[locId].paid++;
        }
      });

      // Get location names
      const locationIds = Object.keys(locationData);
      let locationNames: Record<string, string> = {};
      
      if (locationIds.length > 0) {
        const { data: locations } = await supabase
          .from("locations")
          .select("id, name")
          .in("id", locationIds);
        
        (locations || []).forEach((loc: any) => {
          locationNames[loc.id] = loc.name;
        });
      }

      const locationsList = Object.entries(locationData).map(([id, stats]) => ({
        location_id: id,
        location_name: locationNames[id] || "Неизвестно",
        ...stats,
      }));

      return new Response(JSON.stringify({ locations: locationsList }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown type" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("Analytics error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
