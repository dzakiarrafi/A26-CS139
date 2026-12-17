import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  ChevronDown,
  ExternalLink,
  LineChart,
  Loader2,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  X,
} from 'lucide-react';
import Modal from '../components/Modal';
import { useAuth } from '../context/useAuth';

function getInitials(name) {
  const parts = String(name || 'ST').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

const NAV_MENU = [
  { to: '/admin/products', label: 'Produk', icon: Package },
  { to: '/admin/stock', label: 'Stok', icon: Archive },
  { to: '/admin/sales', label: 'Penjualan', icon: Receipt },
];

const ANALYTICS_SUBMENU = [
  { to: '/admin/analytics/sales', label: 'Ringkasan Penjualan' },
  { to: '/admin/analytics/restock', label: 'Prioritas Restock' },
];

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const isAnalyticsActive = location.pathname.startsWith('/admin/analytics');

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(isAnalyticsActive);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleOpenLogoutModal = () => {
    setSidebarOpen(false);
    setLogoutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutModalOpen(false);
      navigate('/admin/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = user?.nama || 'Staf Toko';
  const displayRole = user?.role === 'staff' ? 'Staf toko' : 'Admin toko';
  const initials = getInitials(displayName);

  useEffect(() => {
    if (isAnalyticsActive) setAnalyticsOpen(true);
  }, [isAnalyticsActive]);

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'active bg-forest text-white'
        : 'text-muted hover:bg-motif-green/70 hover:text-forest'
    }`;

  const subLinkClass = ({ isActive }) =>
    `flex items-center px-3 rounded-lg transition-colors ${
      isActive
        ? 'active bg-forest text-white font-semibold'
        : 'text-muted hover:bg-motif-green/70 hover:text-forest'
    }`;

  const sidebarContent = (
    <div className="admin-nav flex flex-col h-full">
      <div className="nav-sections">
        <div className="nav-brand flex items-center justify-between">
          <img src="/catalog/brand-logo-dark.svg" alt="Silungkang Musik" width="198" height="44" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-muted hover:text-forest"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="nav-group">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-muted uppercase mb-2">
            Menu
          </p>
          <div className="nav-tree mb-2">
            <button
              type="button"
              onClick={() => setAnalyticsOpen((prev) => !prev)}
              aria-expanded={analyticsOpen}
              className={`nav-tree-trigger w-full flex items-center gap-3 px-3.5 text-sm transition-colors cursor-pointer ${
                isAnalyticsActive
                  ? 'text-forest font-semibold'
                  : 'text-muted hover:bg-motif-green/70 hover:text-forest font-normal'
              }`}
            >
              <LineChart className="w-4 h-4 shrink-0" />
              <span>Analitik</span>
              <ChevronDown
                className={`nav-tree-chevron ml-auto shrink-0 transition-transform duration-200 ${
                  analyticsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {analyticsOpen && (
              <div className="nav-tree-children">
                {ANALYTICS_SUBMENU.map((sub) => (
                  <div key={sub.to} className="nav-tree-item">
                    <NavLink
                      to={sub.to}
                      onClick={() => setSidebarOpen(false)}
                      className={subLinkClass}
                    >
                      <span>{sub.label}</span>
                    </NavLink>
                  </div>
                ))}
              </div>
            )}
          </div>

          {NAV_MENU.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={navLinkClass}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="nav-group nav-secondary">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-muted uppercase mb-2">
            Umum
          </p>
          <NavLink
            to="/admin/settings"
            onClick={() => setSidebarOpen(false)}
            className={navLinkClass}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Pengaturan</span>
          </NavLink>
          <NavLink
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-muted hover:bg-motif-green/70 hover:text-forest transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Katalog Publik</span>
          </NavLink>
        </div>
      </div>

      <div className="nav-account flex items-center gap-2.5">
        <div className="w-10 h-10 rounded-full bg-[#40738d] text-white flex items-center justify-center text-xs font-bold shrink-0">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-forest truncate">{displayName}</p>
          <p className="text-xs text-muted truncate">{displayRole}</p>
        </div>
        <button
          type="button"
          onClick={handleOpenLogoutModal}
          title="Keluar"
          aria-label="Keluar dari panel admin"
          className="p-2 rounded-lg text-muted hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-shell min-h-screen flex">
      {/* Desktop Sidebar 244px */}
      <aside className="hidden lg:block w-[244px] shrink-0 bg-soft-green">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-black/40"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-[244px] h-full bg-soft-green"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="admin-workspace flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-line bg-soft-green">
          <div>
            <img src="/catalog/brand-logo-dark.svg" width="145" height="33" alt="Silungkang Musik" />
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl border border-line bg-white text-forest"
            aria-label="Buka menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 w-full">
          <Outlet />
        </main>
      </div>

      <Modal
        open={logoutModalOpen}
        onClose={() => {
          if (!loggingOut) setLogoutModalOpen(false);
        }}
        title="Keluar dari Panel Admin?"
        subtitle="Sesi login Anda akan diakhiri dan Anda perlu masuk kembali untuk mengakses panel admin."
        maxWidth="max-w-md"
      >
        <div className="dialog-stack">
          <div className="rounded-xl border border-line bg-soft-green px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#40738d] text-white flex items-center justify-center text-xs font-bold shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-forest truncate">{displayName}</p>
              <p className="text-xs text-muted truncate">{displayRole}</p>
            </div>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              onClick={() => setLogoutModalOpen(false)}
              disabled={loggingOut}
              className="px-4 py-2.5 rounded-xl border border-line text-sm font-semibold text-forest hover:bg-soft-green transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loggingOut && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loggingOut ? 'Keluar...' : 'Ya, Keluar'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
