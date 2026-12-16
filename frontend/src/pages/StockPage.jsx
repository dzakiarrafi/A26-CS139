import ProductPhoto from '../components/ProductPhoto';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  History,
  Loader2,
  MoreHorizontal,
  Package,
  Plus,
  PlusCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import StockActionModal from '../components/StockActionModal';
import StockBadge from '../components/StockBadge';
import StockHistoryModal from '../components/StockHistoryModal';
import Toast from '../components/Toast';
import {
  STOCK_STATUSES,
  extractErrorMessage,
  getProducts,
} from '../services/productsApi';

export default function StockPage() {
  const requestVersion = useRef(0);
  const activeListVersion = useRef(0);
  const [products, setProducts] = useState([]);
  const [allActive, setAllActive] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 6, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusStok, setStatusStok] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [openMenuId, setOpenMenuId] = useState(null);
  const [stockModal, setStockModal] = useState({ open: false, mode: 'in', product: null });
  const [historyModal, setHistoryModal] = useState({ open: false, product: null });
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const handleOutside = () => setOpenMenuId(null);
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        const trigger = document.querySelector('.row-action[aria-expanded="true"]');
        setOpenMenuId(null);
        trigger?.focus();
      }
    };
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('click', handleOutside);
    return () => {
      window.removeEventListener('click', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const fetchAllActive = useCallback(async () => {
    const version = ++activeListVersion.current;
    try {
      const allRes = await getProducts({ is_archived: false, limit: 100 });
      if (version !== activeListVersion.current) return;
      setAllActive(allRes.data || []);
    } catch {
      // Abaikan jika gagal menyegarkan opsi dropdown; state terakhir tetap dipakai.
    }
  }, []);

  const fetchStock = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const pagedRes = await getProducts({
        search,
        status_stok: statusStok,
        is_archived: false,
        sort_by: 'stok_tersedia',
        order: 'asc',
        page,
        limit: pageSize,
      });
      if (version !== requestVersion.current) return;
      if (page > (pagedRes.meta?.total_pages || 1)) {
        setPage(pagedRes.meta?.total_pages || 1);
        return;
      }
      setProducts(pagedRes.data || []);
      setMeta(pagedRes.meta || { page: 1, limit: pageSize, total: 0, total_pages: 1 });
    } catch (err) {
      if (version !== requestVersion.current) return;
      setError(extractErrorMessage(err, 'Gagal memuat daftar stok'));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [search, statusStok, page, pageSize]);

  useEffect(() => {
    fetchAllActive();
  }, [fetchAllActive]);

  useEffect(() => {
    fetchStock();
  }, [fetchStock]);

  const handleUpdated = (updatedProduct) => {
    showToast(
      'success',
      `Stok ${updatedProduct.nama_produk_standar} diperbarui menjadi ${updatedProduct.stok_tersedia} ${updatedProduct.satuan}.`,
    );
    fetchStock();
    fetchAllActive();
  };

  const startItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <div className="inventory-page stock-page">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Header */}
      <div className="inventory-heading flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Stok</h1>
          <p className="text-sm text-muted mt-1">
            Pantau persediaan, batas minimum, dan lokasi penyimpanan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchAllActive();
            setStockModal({ open: true, mode: 'in', product: null });
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Stok Masuk</span>
        </button>
      </div>

      {/* Table Card */}
      <section className="inventory-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-forest">Daftar stok</h2>
            <p className="text-xs text-muted">Estimasi stok awal dari master produk</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Cari nama atau SKU"
                placeholder="Cari nama atau SKU"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-line text-sm focus:outline-none focus:border-forest"
              />
            </div>

            <select
              aria-label="Status stok"
              value={statusStok}
              onChange={(e) => {
                setStatusStok(e.target.value);
                setPage(1);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-line text-sm text-forest focus:outline-none focus:border-forest"
            >
              <option value="">Semua status</option>
              {STOCK_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 className="w-5 h-5 animate-spin text-forest" />
            <span>Memuat data stok...</span>
          </div>
        ) : error ? (
          <div role="alert" className="p-5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-red-700 font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchStock}
              className="px-3.5 py-2 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
            >
              Coba lagi
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="py-14 text-center rounded-xl bg-white border border-line space-y-2">
            <Package className="w-8 h-8 text-muted mx-auto" />
            <p className="text-sm font-semibold text-forest">Data stok tidak ditemukan</p>
            <p className="text-xs text-muted">Coba ubah filter status atau kata kunci.</p>
          </div>
        ) : (
          <div className="inventory-scroll">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-muted">
                  <th className="pb-3 pr-4">Produk</th>
                  <th className="pb-3 px-4">Lokasi rak</th>
                  <th className="pb-3 px-4">Sisa stok</th>
                  <th className="pb-3 px-4">Minimum</th>
                  <th className="pb-3 px-4">Status</th>
                  <th className="pb-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.map((item) => (
                  <tr key={item.product_id} className="hover:bg-white/60 transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <ProductPhoto product={item} />
                        <div className="min-w-0">
                          <p className="font-semibold text-forest truncate">
                            {item.nama_produk_standar}
                          </p>
                          <p className="text-xs text-muted">{item.product_id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                      {item.lokasi_rak || '-'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-forest whitespace-nowrap">
                      {item.stok_tersedia} {item.satuan.toLowerCase()}
                    </td>
                    <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                      {item.stok_minimum} {item.satuan.toLowerCase()}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StockBadge product={item} />
                    </td>
                    <td className="py-3.5 pl-4 text-right relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((prev) =>
                            prev === item.product_id ? null : item.product_id,
                          );
                        }}
                        aria-expanded={openMenuId === item.product_id}
                        className={`row-action w-9 h-9 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
                          openMenuId === item.product_id
                            ? 'bg-forest text-white border-forest'
                            : 'bg-white text-forest border-line hover:bg-motif-green'
                        }`}
                        aria-label={`Aksi stok ${item.nama_produk_standar}`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuId === item.product_id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="action-menu absolute right-0 top-12 z-20 w-48 rounded-xl bg-white border border-line shadow-lg p-1.5 text-left text-xs font-medium"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setStockModal({ open: true, mode: 'in', product: item });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-forest hover:bg-soft-green cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Stok masuk</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setStockModal({ open: true, mode: 'adjust', product: item });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-forest hover:bg-soft-green cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Sesuaikan stok</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setHistoryModal({ open: true, product: item });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-forest hover:bg-soft-green cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Riwayat stok</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="inventory-pagination flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5">
              <span>Tampilkan</span>
              <select
                aria-label="Jumlah baris per halaman"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="page-size-select focus:outline-none focus:border-forest"
              >
                {[6, 10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
            <span>
              Menampilkan {startItem}–{endItem} dari {meta.total} produk
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-line text-forest font-medium disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            {Array.from({ length: meta.total_pages }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                aria-label={`Halaman ${num}`}
                aria-current={num === page ? 'page' : undefined}
                type="button"
                onClick={() => setPage(num)}
                className={`w-8 h-8 rounded-lg font-semibold border cursor-pointer ${
                  num === page
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green'
                }`}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-line text-forest font-medium disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      <StockActionModal
        open={stockModal.open}
        onClose={() => setStockModal({ open: false, mode: 'in', product: null })}
        mode={stockModal.mode}
        product={stockModal.product}
        productsList={allActive}
        onUpdated={handleUpdated}
      />

      <StockHistoryModal
        open={historyModal.open}
        onClose={() => setHistoryModal({ open: false, product: null })}
        product={historyModal.product}
      />
    </div>
  );
}
