import { Loader2 } from 'lucide-react';
import ProductSummary from './ProductSummary';
import { formatRupiah } from '../services/productsApi';
import Modal from './Modal';

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  product,
  confirmLabel = 'Konfirmasi',
  danger = false,
  loading = false,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={message} maxWidth="max-w-md">
      <div className="dialog-stack">
        <div><p className="text-xs font-semibold">Produk yang dipilih</p>
          <ProductSummary product={product} caption={product && `${product.kategori} · ${formatRupiah(product.harga_jual_standar)}`} />
        </div>
        {!danger && <p className="text-sm text-muted">Stok dan riwayat transaksi tetap tersimpan.</p>}
        <div className="dialog-actions">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl border border-line text-sm font-semibold text-forest hover:bg-soft-green transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-forest hover:bg-forest-hover'
            }`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
