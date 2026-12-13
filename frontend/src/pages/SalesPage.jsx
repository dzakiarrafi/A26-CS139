import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Loader2,
  Plus,
  Receipt,
  Search,
} from 'lucide-react';
import PaymentModal from '../components/PaymentModal';
import ProductPhoto from '../components/ProductPhoto';
import SaleFormModal from '../components/SaleFormModal';
import Toast from '../components/Toast';
import {
  extractErrorMessage,
  formatRupiah,
  getProducts,
} from '../services/productsApi';
import {
  FILTER_PAYMENT_METHODS,
  PAYMENT_STATUSES,
  getTransactions,
} from '../services/transactionsApi';

const STATUS_BADGE_CLASS = {
  Lunas: 'text-green-700 border-green-300',
  DP: 'text-amber-700 border-amber-300',
  'Belum Bayar': 'text-red-600 border-red-200',
};

export default function SalesPage() {
  const requestVersion = useRef(0);
  const [transactions, setTransactions] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 8, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('');
  const [statusPembayaran, setStatusPembayaran] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [paymentModal, setPaymentModal] = useState({ open: false, transaction: null });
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

  const fetchProductsList = useCallback(async () => {
    try {
      const res = await getProducts({ is_archived: false, limit: 100 });
      setProducts(res.data || []);
    } catch {
      // Abaikan jika gagal menyegarkan opsi dropdown; daftar terakhir tetap dipakai.
    }
  }, []);

  const fetchTransactions = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const res = await getTransactions({
        search,
        metode_bayar: metodeBayar,
        status_pembayaran: statusPembayaran,
        start_date: startDate,
        end_date: endDate,
        page,
        limit: pageSize,
      });
      if (version !== requestVersion.current) return;
      if (page > (res.meta?.total_pages || 1)) {
        setPage(res.meta?.total_pages || 1);
        return;
      }
      setTransactions(res.data || []);
      setMeta(res.meta || { page: 1, limit: pageSize, total: 0, total_pages: 1 });
    } catch (err) {
      if (version !== requestVersion.current) return;
      setError(extractErrorMessage(err, 'Gagal memuat riwayat transaksi'));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [search, metodeBayar, statusPembayaran, startDate, endDate, page, pageSize]);

  useEffect(() => {
    fetchProductsList();
  }, [fetchProductsList]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleSaleSaved = (res) => {
    const trx = res.data?.transaction;
    const updatedProd = res.data?.updated_product;
    const stockNote = updatedProd
      ? ` Sisa stok ${updatedProd.product_id}: ${updatedProd.stok_sesudah}.`
      : '';
    showToast(
      'success',
      `Transaksi ${trx?.transaction_id || ''} berhasil dicatat.${stockNote}`,
    );
    fetchTransactions();
    fetchProductsList();
  };

  const handlePaymentSaved = (res) => {
    showToast('success', res.message || 'Pembayaran berhasil dicatat.');
    fetchTransactions();
  };

  const productMap = Object.fromEntries(products.map((p) => [p.product_id, p]));
  const startItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <div className="inventory-page sales-page">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Header */}
      <div className="inventory-heading flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Penjualan</h1>
          <p className="text-sm text-muted mt-1">
            Catat transaksi barang terjual, pantau riwayat pembukuan, dan kelola pelunasan DP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchProductsList();
            setSaleModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Penjualan</span>
        </button>
      </div>

      {/* Table Card */}
      <section className="inventory-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-forest">Riwayat Pembukuan</h2>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari ID transaksi, produk, pelanggan..."
                className="w-full border border-line bg-white pr-3.5 text-forest placeholder:text-muted/70"
              />
            </div>

            <select
              value={metodeBayar}
              onChange={(e) => {
                setMetodeBayar(e.target.value);
                setPage(1);
              }}
              className="border border-line bg-white px-3.5 text-forest"
              aria-label="Filter metode pembayaran"
            >
              <option value="">Semua Metode</option>
              {FILTER_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            <select
              value={statusPembayaran}
              onChange={(e) => {
                setStatusPembayaran(e.target.value);
                setPage(1);
              }}
              className="border border-line bg-white px-3.5 text-forest"
              aria-label="Filter status pembayaran"
            >
              <option value="">Semua Status</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted whitespace-nowrap">Periode</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                style={{ paddingLeft: '12px', width: '144px' }}
                className="border border-line bg-white pr-2.5 text-forest"
                aria-label="Tanggal mulai"
                title="Tanggal mulai"
              />
              <span className="text-xs text-muted">–</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                style={{ paddingLeft: '12px', width: '144px' }}
                className="border border-line bg-white pr-2.5 text-forest"
                aria-label="Tanggal akhir"
                title="Tanggal akhir"
              />
            </div>
          </div>
        </div>

        <div className="inventory-scroll overflow-x-auto">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-forest" />
              <span className="text-sm">Memuat riwayat transaksi...</span>
            </div>
          ) : error ? (
            <div className="py-14 text-center">
              <p className="text-sm text-red-600 font-medium">{error}</p>
              <button
                type="button"
                onClick={fetchTransactions}
                className="mt-3 px-4 py-2 rounded-xl bg-forest text-white text-xs font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted gap-2">
              <Receipt className="w-8 h-8 text-muted/60" />
              <p className="text-sm font-medium text-forest">Belum ada transaksi yang sesuai filter</p>
              <p className="text-xs">Klik tombol Catat Penjualan untuk menambahkan transaksi baru.</p>
            </div>
          ) : (
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="text-muted border-b border-line">
                  <th style={{ width: '19%' }}>Transaksi</th>
                  <th style={{ width: '32%' }}>Produk</th>
                  <th style={{ width: '15%' }}>Qty & Total</th>
                  <th style={{ width: '20%' }}>Pembayaran</th>
                  <th style={{ width: '14%', textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((trx) => {
                  const prod = productMap[trx.product_id];
                  const totalHarga = Number(trx.harga_satuan) * Number(trx.qty_terjual);
                  const badgeClass = STATUS_BADGE_CLASS[trx.status_pembayaran] || 'text-muted border-line';
                  const canPay = trx.status_pembayaran === 'DP' || trx.status_pembayaran === 'Belum Bayar';

                  return (
                    <tr key={trx.transaction_id}>
                      <td>
                        <p className="font-semibold text-forest text-xs">{trx.transaction_id}</p>
                        <p className="text-xs text-muted mt-0.5">{trx.tanggal}</p>
                      </td>
                      <td>
                        <div className="flex items-center gap-3">
                          <ProductPhoto
                            product={{
                              product_id: trx.product_id,
                              nama_produk_standar: trx.nama_produk_standar || prod?.nama_produk_standar,
                              image_url: prod?.image_url,
                            }}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-forest truncate">
                              {trx.nama_produk_standar || prod?.nama_produk_standar || trx.product_id}
                            </p>
                            <p className="text-xs text-muted truncate">
                              {trx.product_id}
                              {trx.customer_name ? ` · ${trx.customer_name}` : ''}
                              {trx.customer_whatsapp ? ` (${trx.customer_whatsapp})` : ''}
                              {trx.due_date ? ` · Tempo ${trx.due_date}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="font-semibold text-forest">
                          {trx.qty_terjual} {prod?.satuan || 'Unit'}
                        </p>
                        <p className="text-xs text-muted mt-0.5">{formatRupiah(totalHarga)}</p>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white text-xs border ${badgeClass}`}>
                            <span className="size-1.5 bg-current rounded-full" />
                            {trx.status_pembayaran}
                          </span>
                          <span className="text-xs text-muted">{trx.metode_bayar}</span>
                        </div>
                        <p className="text-xs text-muted mt-1">
                          Masuk: {formatRupiah(trx.uang_masuk)}
                        </p>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {canPay ? (
                          <button
                            type="button"
                            onClick={() => setPaymentModal({ open: true, transaction: trx })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest text-white text-xs font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Lunasi</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted">Selesai</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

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
                {[8, 15, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
            <span>
              Menampilkan {startItem}–{endItem} dari {meta.total} transaksi
            </span>
          </div>
          <div className="flex items-center">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 bg-white text-forest font-medium cursor-pointer disabled:cursor-not-allowed"
            >
              Sebelumnya
            </button>
            <span className="px-2 font-semibold text-forest">
              {meta.page} / {meta.total_pages}
            </span>
            <button
              type="button"
              disabled={meta.page >= meta.total_pages}
              onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
              className="px-3 bg-white text-forest font-medium cursor-pointer disabled:cursor-not-allowed"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      <SaleFormModal
        open={saleModalOpen}
        products={products}
        onClose={() => setSaleModalOpen(false)}
        onSaved={handleSaleSaved}
      />

      <PaymentModal
        open={paymentModal.open}
        transaction={paymentModal.transaction}
        onClose={() => setPaymentModal({ open: false, transaction: null })}
        onSaved={handlePaymentSaved}
      />
    </div>
  );
}
