import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './layouts/AdminLayout';
import PlaceholderPage from './pages/PlaceholderPage';
import ProductsPage from './pages/ProductsPage';
import StockPage from './pages/StockPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin/products" replace />} />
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
          <Route
            path="sales"
            element={(
              <PlaceholderPage
                title="Penjualan"
                description="Halaman pencatatan transaksi penjualan & cicilan DP (A26-29 — Fatur)."
              />
            )}
          />
          <Route
            path="analytics"
            element={(
              <PlaceholderPage
                title="Analitik & Prediksi Restock"
                description="Dasbor analitik tren penjualan dan prioritas restock Data Science (Cycle 3)."
              />
            )}
          />
          <Route
            path="settings"
            element={(
              <PlaceholderPage
                title="Pengaturan"
                description="Pengaturan profil toko dan akun admin (A26-CS139)."
              />
            )}
          />
        </Route>
        <Route path="*" element={<Navigate to="/admin/products" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
