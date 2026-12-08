import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  CategoryPerformanceChart,
  DaysOfSupplyChart,
  MonthlyTrendChart,
  PaymentBreakdownCard,
} from '../components/AnalyticsCharts';
import CsvImportModal from '../components/CsvImportModal';
import ProductPhoto from '../components/ProductPhoto';
import Toast from '../components/Toast';
import {
  RESTOCK_PRIORITIES,
  RESTOCK_SORT_OPTIONS,
  getAnalyticsSummary,
  getRestockPriorities,
} from '../services/analyticsApi';
import {
  PRODUCT_CATEGORIES,
  extractErrorMessage,
  formatRupiah,
} from '../services/productsApi';

const PRIORITY_BADGE_CLASS = {
  Tinggi: 'text-red-600 border-red-200',
  Sedang: 'text-amber-700 border-amber-300',
  Rendah: 'text-green-700 border-green-300',
};

const EMPTY_SUMMARY = {
  kpi: {
    total_omzet: 0,
    total_transaksi: 0,
    total_unit_terjual: 0,
    total_sku_aktif: 0,
    jumlah_sku_stok_kritis: 0,
  },
  by_category: [],
  monthly_trend: [],
  payment_breakdown: { metode_bayar: [], status_pembayaran: [] },
};

function toLocalIsoDate(date) {
  return date.toLocaleDateString('sv-SE');
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export default function AnalyticsPage({ section = 'sales' }) {
  const navigate = useNavigate();
  const summaryVersion = useRef(0);
  const restockVersion = useRef(0);

  const [activePreset, setActivePreset] = useState('all');
  const [kategori, setKategori] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [prioritas, setPrioritas] = useState('');
  const [sortBy, setSortBy] = useState('days_of_supply');
  const [order, setOrder] = useState('asc');

  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [restockItems, setRestockItems] = useState([]);
  const [restockMeta, setRestockMeta] = useState({
    is_fallback: false,
    model_source: 'FastAPI ML',
    total: 0,
    summary: { tinggi: 0, sedang: 0, rendah: 0 },
  });
  const [restockLoading, setRestockLoading] = useState(true);
  const [restockError, setRestockError] = useState('');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const fetchSummary = useCallback(async () => {
    const version = ++summaryVersion.current;
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const res = await getAnalyticsSummary({
        kategori,
        start_date: startDate,
        end_date: endDate,
      });
      if (version !== summaryVersion.current) return;
      setSummary(res.data || EMPTY_SUMMARY);
    } catch (err) {
      if (version !== summaryVersion.current) return;
      setSummaryError(extractErrorMessage(err, 'Gagal memuat ringkasan analitik'));
    } finally {
      if (version === summaryVersion.current) setSummaryLoading(false);
    }
  }, [kategori, startDate, endDate]);

  const fetchRestock = useCallback(async () => {
    const version = ++restockVersion.current;
    setRestockLoading(true);
    setRestockError('');
    try {
      const res = await getRestockPriorities({
        kategori,
        prioritas,
        sort_by: sortBy,
        order,
      });
      if (version !== restockVersion.current) return;
      setRestockItems(res.data || []);
      setRestockMeta(
        res.meta || {
          is_fallback: false,
          model_source: 'FastAPI ML',
          total: 0,
          summary: { tinggi: 0, sedang: 0, rendah: 0 },
        },
      );
    } catch (err) {
      if (version !== restockVersion.current) return;
      setRestockError(extractErrorMessage(err, 'Gagal memuat rekomendasi prioritas restock'));
    } finally {
      if (version === restockVersion.current) setRestockLoading(false);
    }
  }, [kategori, prioritas, sortBy, order]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchRestock();
  }, [fetchRestock]);

  const applyPreset = (presetKey) => {
    setActivePreset(presetKey);
    if (presetKey === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (presetKey === 'year') {
      const now = new Date();
      setStartDate(`${now.getFullYear()}-01-01`);
      setEndDate(`${now.getFullYear()}-12-31`);
      return;
    }
    const months = presetKey === '3m' ? 3 : 6;
    const end = new Date();
    const start = new Date();
    start.setMonth(start.getMonth() - months);
    setStartDate(toLocalIsoDate(start));
    setEndDate(toLocalIsoDate(end));
  };

  const handleResetFilters = () => {
    setActivePreset('all');
    setKategori('');
    setStartDate('');
    setEndDate('');
    setPrioritas('');
  };

  const handleDownloadRestockCsv = () => {
    if (restockItems.length === 0) return;
    const headers = [
      'product_id',
      'nama_produk_standar',
      'kategori',
      'lokasi_rak',
      'stok_tersedia',
      'stok_minimum',
      'qty_terjual_30d',
      'sales_velocity',
      'days_of_supply',
      'rasio_stok_minimum',
      'prioritas_restock',
      'prob_tinggi',
      'prob_sedang',
      'prob_rendah',
      'usulan_stok_minimum',
    ];
    const lines = [
      headers.join(','),
      ...restockItems.map((item) => [
        item.product_id,
        item.nama_produk_standar,
        item.kategori,
        item.lokasi_rak || '',
        item.stok_tersedia,
        item.stok_minimum,
        item.qty_terjual_30d,
        item.sales_velocity,
        item.days_of_supply,
        item.rasio_stok_minimum,
        item.prioritas_restock,
        item.probabilitas?.Tinggi ?? 0,
        item.probabilitas?.Sedang ?? 0,
        item.probabilitas?.Rendah ?? 0,
        item.usulan_stok_minimum,
      ].map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rekomendasi_restock_silungkang.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleImported = (res) => {
    setImportModalOpen(false);
    const info = res?.data;
    showToast(
      'success',
      `Impor CSV selesai: ${info?.inserted_rows ?? 0} transaksi baru masuk (${info?.skipped_duplicates ?? 0} duplikat dilewati).`,
    );
    fetchSummary();
    fetchRestock();
  };

  const handleRefreshAll = () => {
    fetchSummary();
    fetchRestock();
  };

  const kpi = summary.kpi || EMPTY_SUMMARY.kpi;
  const prioSummary = restockMeta.summary || { tinggi: 0, sedang: 0, rendah: 0 };
  const hasSalesFilter = Boolean(kategori || startDate || endDate);
  const isSales = section === 'sales';

  return (
    <div className="inventory-page analytics-page space-y-6">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Header */}
      <div className="inventory-heading flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-semibold text-forest tracking-tight">
            {isSales ? 'Ringkasan Penjualan' : 'Prioritas Restock'}
          </h1>
          <p className="text-sm text-muted mt-1">
            {isSales
              ? 'Performa omzet, tren bulanan, dan distribusi kategori produk'
              : 'Rekomendasi pengisian stok produk berbasis Machine Learning'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={summaryLoading || restockLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-line bg-white text-forest text-sm font-medium hover:bg-soft-green transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${summaryLoading || restockLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Impor CSV</span>
          </button>
        </div>
      </div>

      {/* Section 1: Ringkasan Penjualan */}
      {isSales ? (
        <div className="space-y-5">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <p className="text-xs font-medium text-muted">Total Omzet</p>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {summaryLoading ? '...' : formatRupiah(kpi.total_omzet)}
              </p>
              <p className="text-[11px] text-muted mt-1">Uang masuk periode terpilih</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <p className="text-xs font-medium text-muted">Total Transaksi</p>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {summaryLoading ? '...' : kpi.total_transaksi.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-muted mt-1">Catatan pembukuan</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <p className="text-xs font-medium text-muted">Unit Terjual</p>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {summaryLoading ? '...' : kpi.total_unit_terjual.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-muted mt-1">Akumulasi kuantitas barang</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <p className="text-xs font-medium text-muted">SKU Stok Kritis</p>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {summaryLoading ? '...' : `${kpi.jumlah_sku_stok_kritis} / ${kpi.total_sku_aktif}`}
              </p>
              <p className="text-[11px] text-muted mt-1">Stok di bawah batas min</p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/admin/analytics/restock')}
              className="text-left rounded-[16px] bg-soft-green p-4 border border-line/70 hover:border-forest transition-colors cursor-pointer"
              title="Buka halaman Prioritas Restock"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <span className="size-1.5 rounded-full bg-red-600" />
                <span>Prioritas Tinggi</span>
              </div>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {restockLoading ? '...' : `${prioSummary.tinggi} SKU`}
              </p>
              <p className="text-[11px] text-muted mt-1">Buka prioritas restock &rarr;</p>
            </button>
          </section>

          <section className="rounded-[16px] bg-soft-green p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted mr-1">Periode Cepat:</span>
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  activePreset === 'all'
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green/60'
                }`}
              >
                Semua Data
              </button>
              <button
                type="button"
                onClick={() => applyPreset('3m')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  activePreset === '3m'
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green/60'
                }`}
              >
                3 Bulan
              </button>
              <button
                type="button"
                onClick={() => applyPreset('6m')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  activePreset === '6m'
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green/60'
                }`}
              >
                6 Bulan
              </button>
              <button
                type="button"
                onClick={() => applyPreset('year')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  activePreset === 'year'
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green/60'
                }`}
              >
                Tahun Ini
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                className="h-10 rounded-[10px] border border-line bg-white px-3 text-xs font-medium text-forest min-w-[165px]"
                aria-label="Filter kategori produk"
              >
                <option value="">Semua Kategori</option>
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => {
                  setActivePreset('custom');
                  setStartDate(e.target.value);
                }}
                className="h-10 rounded-[10px] border border-line bg-white px-3 text-xs text-forest"
                aria-label="Tanggal mulai analitik"
              />
              <span className="text-xs text-muted">s.d.</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setActivePreset('custom');
                  setEndDate(e.target.value);
                }}
                className="h-10 rounded-[10px] border border-line bg-white px-3 text-xs text-forest"
                aria-label="Tanggal akhir analitik"
              />

              {hasSalesFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-10 inline-flex items-center gap-1.5 px-3 rounded-[10px] border border-line bg-white text-xs font-medium text-muted hover:text-forest cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </section>

          {summaryError ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center">
              <p className="text-sm text-red-700 font-medium">{summaryError}</p>
              <button
                type="button"
                onClick={fetchSummary}
                className="mt-3 px-4 py-2 rounded-[10px] bg-forest text-white text-xs font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          ) : summaryLoading ? (
            <div className="rounded-[20px] bg-soft-green py-16 flex flex-col items-center justify-center text-muted gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-forest" />
              <span className="text-sm">Memuat visualisasi penjualan</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7">
                  <MonthlyTrendChart data={summary.monthly_trend} />
                </div>
                <div className="xl:col-span-5">
                  <PaymentBreakdownCard breakdown={summary.payment_breakdown} />
                </div>
              </div>

              <CategoryPerformanceChart data={summary.by_category} />
            </>
          )}
        </div>
      ) : (
        /* Section 2: Prioritas Restock (ML) */
        <div className="space-y-5">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <span className="size-1.5 rounded-full bg-red-600" />
                <span>Prioritas Tinggi</span>
              </div>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {restockLoading ? '...' : `${prioSummary.tinggi} SKU`}
              </p>
              <p className="text-[11px] text-muted mt-1">Perlu segera restock</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <span className="size-1.5 rounded-full bg-amber-600" />
                <span>Prioritas Sedang</span>
              </div>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {restockLoading ? '...' : `${prioSummary.sedang} SKU`}
              </p>
              <p className="text-[11px] text-muted mt-1">Perlu dipantau</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <span className="size-1.5 rounded-full bg-forest" />
                <span>Prioritas Rendah</span>
              </div>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {restockLoading ? '...' : `${prioSummary.rendah} SKU`}
              </p>
              <p className="text-[11px] text-muted mt-1">Stok relatif aman</p>
            </div>

            <div className="rounded-[16px] bg-soft-green p-4 border border-line/70">
              <p className="text-xs font-medium text-muted">SKU Stok Kritis</p>
              <p className="text-xl font-semibold text-forest tabular-nums mt-2">
                {summaryLoading ? '...' : `${kpi.jumlah_sku_stok_kritis} / ${kpi.total_sku_aktif}`}
              </p>
              <p className="text-[11px] text-muted mt-1">Stok di bawah batas min</p>
            </div>
          </section>

          {!restockLoading && !restockError && <DaysOfSupplyChart items={restockItems} />}

          <section className="inventory-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-forest">Prediksi Prioritas Restock</h2>
                  <span
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white text-xs font-medium border ${
                      restockMeta.is_fallback
                        ? 'text-amber-700 border-amber-300'
                        : 'text-green-700 border-green-300'
                    }`}
                  >
                    <span className="size-1.5 bg-current rounded-full" />
                    {restockMeta.model_source || 'FastAPI ML'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-red-600" />
                    Tinggi <strong className="text-forest">{prioSummary.tinggi}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-amber-600" />
                    Sedang <strong className="text-forest">{prioSummary.sedang}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-forest" />
                    Rendah <strong className="text-forest">{prioSummary.rendah}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="border border-line bg-white px-3.5 text-forest"
                  aria-label="Filter kategori restock"
                >
                  <option value="">Semua Kategori</option>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>

                <select
                  value={prioritas}
                  onChange={(e) => setPrioritas(e.target.value)}
                  className="border border-line bg-white px-3.5 text-forest"
                  aria-label="Filter prioritas restock"
                >
                  <option value="">Semua Prioritas</option>
                  {RESTOCK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>Prioritas {p}</option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="border border-line bg-white px-3.5 text-forest"
                  aria-label="Urutkan rekomendasi"
                >
                  {RESTOCK_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>Urut: {opt.label}</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="h-[44px] inline-flex items-center gap-1.5 px-3 rounded-[10px] border border-line bg-white text-xs font-medium text-forest hover:bg-motif-green/60 cursor-pointer"
                  title={`Ubah arah urutan (${order === 'asc' ? 'Terkecil dulu' : 'Terbesar dulu'})`}
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{order === 'asc' ? 'Naik' : 'Turun'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadRestockCsv}
                  disabled={restockLoading || restockItems.length === 0}
                  className="h-[44px] inline-flex items-center gap-1.5 px-3 rounded-[10px] border border-line bg-white text-xs font-medium text-forest hover:bg-motif-green/60 disabled:opacity-50 cursor-pointer"
                  title="Unduh tabel rekomendasi prioritas restock ke CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh CSV</span>
                </button>
              </div>
            </div>

            {restockMeta.is_fallback && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>
                  Layanan FastAPI ML sedang tidak dapat dijangkau, sehingga prioritas dihitung menggunakan
                  aturan ambang stok dan ketahanan harian (mode fallback).
                </p>
              </div>
            )}

            <div className="inventory-scroll overflow-x-auto">
              {restockLoading ? (
                <div className="py-16 flex flex-col items-center justify-center text-muted gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-forest" />
                  <span className="text-sm">Menghitung fitur 4 minggu dan memanggil model ML</span>
                </div>
              ) : restockError ? (
                <div className="py-14 text-center">
                  <p className="text-sm text-red-600 font-medium">{restockError}</p>
                  <button
                    type="button"
                    onClick={fetchRestock}
                    className="mt-3 px-4 py-2 rounded-[10px] bg-forest text-white text-xs font-semibold cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : restockItems.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted">
                  Tidak ada produk yang cocok dengan filter prioritas atau kategori saat ini
                </div>
              ) : (
                <table className="w-full min-w-[820px] text-left border-collapse">
                  <thead>
                    <tr className="text-muted border-b border-line">
                      <th style={{ width: '32%' }}>Produk</th>
                      <th style={{ width: '16%' }}>Stok / Min</th>
                      <th style={{ width: '18%' }}>Penjualan 30 Hari</th>
                      <th style={{ width: '18%' }}>Ketahanan Stok</th>
                      <th style={{ width: '16%' }}>Prioritas ML</th>
                    </tr>
                  </thead>
                  <tbody>
                    {restockItems.map((item) => {
                      const badgeClass = PRIORITY_BADGE_CLASS[item.prioritas_restock] || 'text-muted border-line';
                      const topProb = item.probabilitas?.[item.prioritas_restock] ?? 0;
                      const dosCap = Math.min(100, Math.round((item.days_of_supply / 30) * 100));
                      let dosBarColor = 'bg-forest';
                      if (item.days_of_supply <= 7) dosBarColor = 'bg-red-600';
                      else if (item.days_of_supply <= 14) dosBarColor = 'bg-amber-600';

                      return (
                        <tr key={item.product_id}>
                          <td>
                            <div className="flex items-center gap-3">
                              <ProductPhoto product={item} />
                              <div className="min-w-0">
                                <p className="font-semibold text-forest truncate">
                                  {item.nama_produk_standar}
                                </p>
                                <p className="text-xs text-muted truncate">
                                  {item.product_id} · {item.kategori}
                                  {item.lokasi_rak ? ` · ${item.lokasi_rak}` : ''}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td>
                            <p className="font-semibold text-forest">
                              {item.stok_tersedia}{' '}
                              <span className="text-xs font-normal text-muted">/ min {item.stok_minimum}</span>
                            </p>
                            {item.usulan_stok_minimum > item.stok_minimum && (
                              <p className="text-xs text-amber-700 mt-0.5">
                                Usulan min: {item.usulan_stok_minimum} {item.satuan}
                              </p>
                            )}
                          </td>

                          <td>
                            <p className="font-semibold text-forest">
                              {item.qty_terjual_30d} {item.satuan}
                            </p>
                            <p className="text-xs text-muted mt-0.5">
                              {item.sales_velocity} unit/hari · {item.frekuensi_transaksi_30d} trx
                            </p>
                          </td>

                          <td>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-semibold text-forest">{item.days_of_supply} hari</span>
                              <span className="text-[11px] text-muted">{item.rasio_stok_minimum}x</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#D5E0E6] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${dosBarColor}`}
                                style={{ width: `${Math.max(4, dosCap)}%` }}
                              />
                            </div>
                          </td>

                          <td>
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white text-xs border ${badgeClass}`}
                            >
                              <span className="size-1.5 bg-current rounded-full" />
                              {item.prioritas_restock}
                            </span>
                            <p className="text-[11px] text-muted mt-1">
                              Keyakinan {Number(topProb).toFixed(1)}%
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      <CsvImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={handleImported}
      />
    </div>
  );
}
