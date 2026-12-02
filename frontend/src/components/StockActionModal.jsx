import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import ProductSummary from './ProductSummary';
import Modal from './Modal';
import { extractErrorMessage, patchProduct } from '../services/productsApi';

export default function StockActionModal({
  open,
  onClose,
  mode = 'in',
  product,
  productsList = [],
  onUpdated,
}) {
  const [selectedId, setSelectedId] = useState('');
  const [amount, setAmount] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [reason, setReason] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeProduct = product || productsList.find((p) => p.product_id === selectedId) || null;

  useEffect(() => {
    if (!open) return;
    setError('');
    setKeterangan('');
    setReason('');
    setLocation((product || productsList[0])?.lokasi_rak || '');
    if (product) {
      setSelectedId(product.product_id);
      setAmount(mode === 'adjust' ? '0' : '');
    } else {
      const firstId = productsList[0]?.product_id || '';
      setSelectedId(firstId);
      setAmount('');
    }
  }, [open, product, mode, productsList]);

  const currentStock = Number(activeProduct?.stok_tersedia ?? 0);
  const parsedAmount = Number(amount);
  const computedNewStock = currentStock + (Number.isFinite(parsedAmount) ? parsedAmount : 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!activeProduct) {
      setError('Pilih produk terlebih dahulu.');
      return;
    }

    if (!amount.trim() || !Number.isSafeInteger(parsedAmount)) {
      setError('Masukkan jumlah stok berupa bilangan bulat.');
      return;
    }

    if (mode === 'in' && parsedAmount <= 0) {
      setError('Jumlah stok masuk minimal 1.');
      return;
    }

    if (computedNewStock < 0) {
      setError('Stok baru tidak boleh bernilai negatif.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await patchProduct(activeProduct.product_id, {
        stok_tersedia: computedNewStock,
        expected_stok: currentStock,
        ...(mode === 'in' && { lokasi_rak: location.trim() || null }),
        keterangan: [reason, keterangan.trim()].filter(Boolean).join(' · ') || 'Stok masuk',
      });
      onUpdated(res.data);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'in' ? 'Stok Masuk' : 'Sesuaikan Stok'}
      subtitle={
        mode === 'in'
          ? 'Catat penambahan stok untuk produk yang dipilih.'
          : 'Koreksi jumlah stok aktual sesuai hasil cek fisik.'
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div>
          {!product ? (
            <div>
              <label htmlFor="stock-product" className="block text-xs font-semibold text-forest mb-1.5">
              Pilih produk <span className="text-red-500">*</span>
              </label>
              <select
                id="stock-product"
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setLocation(productsList.find((item) => item.product_id === e.target.value)?.lokasi_rak || '');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm bg-white focus:outline-none focus:border-forest"
              >
                {productsList.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.product_id} — {p.nama_produk_standar} (Stok: {p.stok_tersedia})
                  </option>
                ))}
              </select>
            </div>
          ) : <p className="text-xs font-semibold">Produk</p>}
          <ProductSummary product={activeProduct} stock />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="quantity-field">
            <label htmlFor="stock-amount">
              {mode === 'in' ? 'Jumlah stok masuk' : 'Jumlah penyesuaian'} <span className="text-red-500">*</span>
            </label>
            <div className="quantity-control">
              <button
                type="button"
                aria-label={mode === 'in' ? 'Kurangi stok masuk' : 'Kurangi penyesuaian'}
                disabled={submitting || !Number.isSafeInteger(parsedAmount) || parsedAmount <= (mode === 'in' ? 0 : -currentStock)}
                onClick={() => setAmount(String(Math.max(mode === 'in' ? 0 : -currentStock, parsedAmount - 1)))}
              >−</button>
              <input
                id="stock-amount"
                type="text"
                inputMode={mode === 'in' ? 'numeric' : undefined}
                pattern={mode === 'in' ? '[0-9]+' : '-?[0-9]+'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-describedby={mode === 'adjust' ? 'adjustment-hint' : undefined}
                required
              />
              <button
                type="button"
                aria-label={mode === 'in' ? 'Tambah stok masuk' : 'Tambah penyesuaian'}
                disabled={submitting}
                onClick={() => setAmount(String((Number.isSafeInteger(parsedAmount) ? parsedAmount : 0) + 1))}
              >+</button>
            </div>
          </div>
          <label className="text-xs font-semibold">Stok saat ini
            <input readOnly className="block w-full mt-2 px-3 bg-media-gray text-sm font-normal" value={`${currentStock} ${activeProduct?.satuan || ''}`} />
          </label>
        </div>
        {mode === 'adjust' && <p id="adjustment-hint" className="field-hint">Angka negatif mengurangi stok, angka positif menambah stok.</p>}
        {activeProduct && Number.isSafeInteger(parsedAmount) && (
          <p
            className={`px-3 py-2 rounded-lg text-xs ${
              computedNewStock <= 0
                ? 'bg-red-50 text-red-700'
                : computedNewStock <= Number(activeProduct.stok_minimum ?? 0)
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-green-50 text-green-800'
            }`}
          >
            Perkiraan stok setelah {mode === 'in' ? 'masuk' : 'penyesuaian'}: {computedNewStock} {activeProduct.satuan} · Minimum: {activeProduct.stok_minimum} {activeProduct.satuan}
          </p>
        )}
        {mode === 'in' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold">
            <label>Lokasi penyimpanan<input className="w-full mt-2 border border-line px-3 font-normal" value={location} onChange={(e) => setLocation(e.target.value)} /></label>
            <label>Tanggal masuk<input readOnly className="w-full mt-2 border border-line px-3 font-normal" value={new Date().toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' })} /></label>
          </div>
        ) : <label className="block text-xs font-semibold">Alasan penyesuaian <span className="text-red-500">*</span>
          <select required value={reason} onChange={(e) => setReason(e.target.value)} className="block mt-2 w-full border border-line px-3">
            <option value="">Pilih alasan</option>
            {['Barang rusak', 'Barang hilang', 'Koreksi persediaan', 'Lainnya'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>}
        <label className="block text-xs font-semibold">Catatan (opsional)
          <input type="text" maxLength={225} className="w-full mt-2 border border-line px-3 text-sm font-normal" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Tambahkan catatan..." />
        </label>
        <div className="dialog-actions">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl border border-line text-sm font-semibold text-forest hover:bg-soft-green transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !activeProduct || !Number.isSafeInteger(parsedAmount) || !parsedAmount || computedNewStock < 0 || (mode === 'in' && parsedAmount < 1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'in' ? 'Simpan Stok Masuk' : 'Simpan Penyesuaian'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
