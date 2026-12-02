import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import ProductSummary from './ProductSummary';
import Modal from './Modal';
import { extractErrorMessage, getStockMovements } from '../services/productsApi';

const activity = { masuk: 'Stok masuk', keluar: 'Stok keluar', penyesuaian: 'Penyesuaian' };

export default function StockHistoryModal({ open, onClose, product }) {
  const [days, setDays] = useState('30');
  const [search, setSearch] = useState('');
  const [jenis, setJenis] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [movements, setMovements] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total_pages: 1, total: 0 });

  useEffect(() => {
    if (!open || !product) return;
    setPage(1);
    setJenis('');
    setDays('30');
    setSearch('');
  }, [open, product]);

  useEffect(() => {
    if (!open || !product) return undefined;
    let active = true;
    setLoading(true);
    setError('');

    const start = new Date();
    start.setDate(start.getDate() - Number(days) + 1);
    const startDate = days ? start.toLocaleDateString('sv-SE') : undefined;
    getStockMovements(product.product_id, { jenis, page, start_date: startDate, limit: 8 })
      .then((res) => {
        if (!active) return;
        setMovements(res?.data?.movements || []);
        setMeta(res?.meta || { page: 1, total_pages: 1, total: 0 });
      })
      .catch((err) => {
        if (!active) return;
        setError(extractErrorMessage(err, 'Gagal memuat riwayat stok'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, product, jenis, page, days]);

  if (!open || !product) return null;

  const visible = movements.filter((m) => [m.tanggal, m.jenis, m.keterangan].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Riwayat Stok"
      subtitle="Lihat catatan perubahan stok untuk produk yang dipilih."
      maxWidth="max-w-2xl"
    >
      <div className="dialog-stack">
        <div><p className="text-xs font-semibold">Produk</p><ProductSummary product={product} stock /></div>
        <h3 className="text-base font-semibold">Pergerakan stok</h3>
        <div className="flex flex-wrap items-center gap-3">
          <input aria-label="Cari aktivitas di halaman ini" placeholder="Cari aktivitas di halaman ini..." className="min-w-32 flex-1 border border-line px-3 text-sm" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select
            aria-label="Jenis aktivitas"
            value={jenis}
            onChange={(e) => {
              setJenis(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-line text-xs font-medium bg-white focus:outline-none focus:border-forest"
          >
            <option value="">Semua jenis</option>
            <option value="masuk">Stok masuk</option>
            <option value="keluar">Penjualan (keluar)</option>
            <option value="penyesuaian">Penyesuaian</option>
          </select>
          <select aria-label="Periode" className="rounded-xl border border-line px-3 text-xs" value={days} onChange={(e) => { setDays(e.target.value); setPage(1); }}>
            <option value="7">7 hari</option><option value="30">30 hari</option><option value="">Semua waktu</option>
          </select>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat riwayat stok...</span>
          </div>
        ) : error ? (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        ) : visible.length === 0 ? (
          <div className="py-10 text-center rounded-xl bg-soft-green border border-line text-sm text-muted">
            Tidak ada aktivitas stok yang cocok.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs">
              <thead className="bg-soft-green text-muted border-b border-line">
                <tr>
                  {['Waktu', 'Aktivitas', 'Perubahan', 'Stok akhir', 'Oleh'].map((label) => <th key={label} className="py-3 px-4 font-semibold">{label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-white">
                {visible.map((movement) => {
                  const delta = (movement.jenis === 'masuk' ? 1 : -1) * movement.jumlah;
                  const unit = product.satuan.toLowerCase();
                  return (
                    <tr key={movement.id}>
                      <td className="py-3 px-4 whitespace-nowrap">{movement.tanggal}
                        {movement.created_at && <small className="block text-muted">{new Date(movement.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small>}
                      </td>
                      <td className="py-3 px-4">{activity[movement.jenis] || movement.jenis}<small className="block text-muted">{movement.keterangan}</small></td>
                      <td className={`py-3 px-4 font-semibold ${delta > 0 ? 'text-green-700' : 'text-amber-700'}`}>{delta > 0 ? '+' : ''}{delta} {unit}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{movement.stok_sesudah - delta} → {movement.stok_sesudah} {unit}</td>
                      <td className="py-3 px-4">{movement.oleh || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.total_pages > 1 && (
          <div className="flex items-center justify-between text-xs text-muted pt-1">
            <span>
              Halaman {meta.page} dari {meta.total_pages} ({meta.total} entri)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-line disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= meta.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-line disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-forest text-white font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </Modal>
  );
}
