import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import Modal from './Modal';
import { extractErrorMessage, formatRupiah } from '../services/productsApi';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  createTransaction,
} from '../services/transactionsApi';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function SaleFormModal({ open, products, onClose, onSaved }) {
  const [productId, setProductId] = useState('');
  const [tanggal, setTanggal] = useState(todayISO());
  const [qtyTerjual, setQtyTerjual] = useState(1);
  const [hargaSatuan, setHargaSatuan] = useState(0);
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [statusPembayaran, setStatusPembayaran] = useState('Lunas');
  const [uangMasuk, setUangMasuk] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const firstAvailable = products.find((p) => p.stok_tersedia > 0) || products[0];
    setProductId(firstAvailable?.product_id || '');
    setHargaSatuan(firstAvailable?.harga_jual_standar ?? 0);
    setTanggal(todayISO());
    setQtyTerjual(1);
    setMetodeBayar('Tunai');
    setStatusPembayaran('Lunas');
    setUangMasuk('');
    setCustomerName('');
    setCustomerWhatsapp('');
    setDueDate('');
    setNotes('');
    setError('');
  }, [open, products]);

  const selectedProduct = products.find((p) => p.product_id === productId) || null;
  const qtyNum = Number(qtyTerjual) || 0;
  const hargaNum = Number(hargaSatuan) || 0;
  const totalHarga = qtyNum * hargaNum;

  const isOutOfStock = selectedProduct && selectedProduct.stok_tersedia <= 0;
  const isExceedingStock = selectedProduct && qtyNum > selectedProduct.stok_tersedia;
  const isInvalidQty = qtyNum < 1 || !Number.isInteger(qtyNum);
  const isCreditStatus = statusPembayaran === 'DP' || statusPembayaran === 'Belum Bayar';

  const handleProductChange = (nextId) => {
    setProductId(nextId);
    const nextProd = products.find((p) => p.product_id === nextId);
    if (nextProd) {
      setHargaSatuan(nextProd.harga_jual_standar);
    }
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedProduct) {
      setError('Pilih produk terlebih dahulu.');
      return;
    }
    if (isInvalidQty) {
      setError('Jumlah terjual minimal 1 unit (bilangan bulat).');
      return;
    }
    if (isOutOfStock || isExceedingStock) {
      setError(
        `Stok produk ${selectedProduct.product_id} tidak mencukupi. Sisa stok tersedia: ${selectedProduct.stok_tersedia} unit.`,
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        tanggal,
        product_id: selectedProduct.product_id,
        qty_terjual: qtyNum,
        harga_satuan: hargaNum,
        metode_bayar: metodeBayar,
        status_pembayaran: statusPembayaran,
      };

      if (statusPembayaran === 'Lunas') {
        payload.uang_masuk = totalHarga;
      } else {
        payload.uang_masuk = uangMasuk === '' ? 0 : Number(uangMasuk);
        if (customerName.trim()) payload.customer_name = customerName.trim();
        if (customerWhatsapp.trim()) payload.customer_whatsapp = customerWhatsapp.trim();
        if (dueDate) payload.due_date = dueDate;
        if (notes.trim()) payload.notes = notes.trim();
      }

      const res = await createTransaction(payload);
      onSaved(res);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal mencatat transaksi'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Catat Penjualan"
      subtitle="1 transaksi = 1 item produk. Stok produk otomatis berkurang setelah disimpan."
    >
      <form onSubmit={handleSubmit}>
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-forest">Produk</label>
          <select
            value={productId}
            onChange={(e) => handleProductChange(e.target.value)}
            className="w-full h-11 border border-line bg-white text-forest"
            required
          >
            <option value="" disabled>Pilih produk</option>
            {products.map((p) => (
              <option key={p.product_id} value={p.product_id}>
                {p.product_id} - {p.nama_produk_standar} (Stok: {p.stok_tersedia} {p.satuan})
              </option>
            ))}
          </select>
        </div>

        {(isOutOfStock || isExceedingStock) && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <div>
              <p className="font-semibold">Peringatan Stok Tidak Mencukupi</p>
              <p className="text-xs mt-0.5">
                {isOutOfStock
                  ? `Stok ${selectedProduct.nama_produk_standar} sedang habis (0 ${selectedProduct.satuan}).`
                  : `Sisa stok tersedia hanya ${selectedProduct.stok_tersedia} ${selectedProduct.satuan}, tidak cukup untuk ${qtyNum} ${selectedProduct.satuan}.`}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div>
            <label className="block text-forest">Tanggal Transaksi</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
              required
            />
          </div>

          <div>
            <label className="block text-forest">
              Jumlah Terjual {selectedProduct ? `(${selectedProduct.satuan})` : ''}
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={qtyTerjual}
              onChange={(e) => setQtyTerjual(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div>
            <label className="block text-forest">Harga Satuan (Rp)</label>
            <input
              type="number"
              min="0"
              value={hargaSatuan}
              onChange={(e) => setHargaSatuan(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
              required
            />
          </div>

          <div>
            <label className="block text-forest">Total Tagihan</label>
            <div className="h-11 rounded-[9px] border border-line bg-soft-green px-3.5 flex items-center text-sm font-semibold text-forest">
              {formatRupiah(totalHarga)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div>
            <label className="block text-forest">Metode Pembayaran</label>
            <select
              value={metodeBayar}
              onChange={(e) => setMetodeBayar(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-forest">Status Pembayaran</label>
            <select
              value={statusPembayaran}
              onChange={(e) => setStatusPembayaran(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
            >
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {isCreditStatus && (
          <div className="rounded-xl border border-line bg-soft-green/70 p-4 flex flex-col gap-4">
            <p className="text-xs font-semibold text-forest">
              Informasi Pelanggan & Jatuh Tempo ({statusPembayaran})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-forest">Uang Masuk / DP (Rp)</label>
                <input
                  type="number"
                  min="0"
                  max={totalHarga}
                  placeholder="0"
                  value={uangMasuk}
                  onChange={(e) => setUangMasuk(e.target.value)}
                  className="w-full h-11 border border-line bg-white text-forest"
                />
              </div>
              <div>
                <label className="block text-forest">Jatuh Tempo *</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full h-11 border border-line bg-white text-forest"
                  required={isCreditStatus}
                />
              </div>
              <div>
                <label className="block text-forest">Nama Pelanggan</label>
                <input
                  type="text"
                  placeholder="Mis. Rian S."
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-11 border border-line bg-white text-forest"
                />
              </div>
              <div>
                <label className="block text-forest">WhatsApp Pelanggan</label>
                <input
                  type="text"
                  placeholder="Mis. 08123456789"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  className="w-full h-11 border border-line bg-white text-forest"
                />
              </div>
            </div>
            <div>
              <label className="block text-forest">Catatan</label>
              <textarea
                rows={2}
                placeholder="Catatan sisa tagihan atau jadwal ambil barang"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-line bg-white text-forest"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-11 rounded-xl border border-line text-sm font-semibold text-forest hover:bg-soft-green cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || isOutOfStock || isExceedingStock || isInvalidQty}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover disabled:opacity-50 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Simpan Transaksi</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
