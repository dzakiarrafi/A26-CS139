import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import AdminLayout from './layouts/AdminLayout';
import AnalyticsPage from './pages/AnalyticsPage';
import CatalogPage from './pages/CatalogPage';
import LoginPage from './pages/LoginPage';
import PlaceholderPage from './pages/PlaceholderPage';
import ProductsPage from './pages/ProductsPage';
import SalesPage from './pages/SalesPage';
import SettingsPage from './pages/SettingsPage';
import StockPage from './pages/StockPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/products/:product_id" element={<CatalogPage />} />
          <Route path="/produk/:product_id" element={<CatalogPage />} />
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/login" element={<Navigate to="/admin/login" replace />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/products" replace />} />
              <Route
                path="dashboard"
                element={(
                  <PlaceholderPage
                    title="Dashboard"
                    description="Ringkasan penjualan, stok menipis, dan transaksi terbaru (integrasi Cycle 2–3)."
                  />
                )}
              />
              <Route path="products" element={<ProductsPage />} />
              <Route path="stock" element={<StockPage />} />
              <Route path="sales" element={<SalesPage />} />
              <Route path="analytics" element={<Navigate to="/admin/analytics/sales" replace />} />
              <Route path="analytics/sales" element={<AnalyticsPage section="sales" />} />
              <Route path="analytics/restock" element={<AnalyticsPage section="restock" />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
