import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { HelmetProvider } from "react-helmet-async";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const MockPayPage = lazy(() => import("./pages/MockPayPage"));
const OrderStatus = lazy(() => import("./pages/OrderStatus"));
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const AdminMenu = lazy(() => import("./pages/admin/AdminMenu"));
const AdminStopList = lazy(() => import("./pages/admin/AdminStopList"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminCouriers = lazy(() => import("./pages/admin/AdminCouriers"));
const AdminPromoCodes = lazy(() => import("./pages/admin/AdminPromoCodes"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminCashRegisters = lazy(() => import("./pages/admin/AdminCashRegisters"));
const AdminLocations = lazy(() => import("./pages/admin/AdminLocations"));
const AdminKDS = lazy(() => import("./pages/admin/AdminKDS"));
const AdminDeliveryZones = lazy(() => import("./pages/admin/AdminDeliveryZones"));
const AdminCustomers = lazy(() => import("./pages/admin/AdminCustomers"));
const AdminInventory = lazy(() => import("./pages/admin/AdminInventory"));

const queryClient = new QueryClient();

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-muted-foreground">Загрузка...</div>}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/order/:id" element={<OrderStatus />} />
              <Route path="/checkout/mock-pay" element={<MockPayPage />} />
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminMenu />} />
                <Route path="stop-list" element={<AdminStopList />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="couriers" element={<AdminCouriers />} />
                <Route path="promo-codes" element={<AdminPromoCodes />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="cash-registers" element={<AdminCashRegisters />} />
                <Route path="locations" element={<AdminLocations />} />
                <Route path="delivery-zones" element={<AdminDeliveryZones />} />
                <Route path="customers" element={<AdminCustomers />} />
                <Route path="inventory" element={<AdminInventory />} />
              </Route>
              <Route path="/admin/kds" element={<AdminKDS />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
