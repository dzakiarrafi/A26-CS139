import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import Modal from './Modal';
import { extractErrorMessage, formatRupiah } from '../services/productsApi';
import {
  PAYMENT_METHODS,
  createTransactionPayment,
} from '../services/transactionsApi';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function PaymentModal({ open, transaction, onClose, onSaved }) {
  const [jumlahBayar, setJumlahBayar] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [tanggalBayar, setTanggalBayar] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const totalHarga = transaction
    ? Number(transaction.harga_satuan) * Number(transaction.qty_terjual)
    : 0;
  const sudahDibayar = transaction ? Number(transaction.uang_masuk) : 0;
  const sisaTagihan = Math.max(0, totalHarga - sudahDibayar);

  useEffect(() => {
    if (!open || !transaction) return;
    setJumlahBayar(String(sisaTagihan));
    setMetodeBayar('Transfer Mandiri');
    setTanggalBayar(todayISO());
    setNotes('');
    setError('');
  }, [open, transaction, sisaTagihan]);

  if (!transaction) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amount = Number(jumlahBayar);
    if (!amount || amount < 1) {
      setError('Nominal pembayaran minimal Rp 1.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await createTransactionPayment(transaction.transaction_id, {
        jumlah_bayar: amount,
        metode_bayar: metodeBayar,
        tanggal_bayar: tanggalBayar,
        notes: notes.trim() || null,
      });
      onSaved(res);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal mencatat pembayaran'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Catat Cicilan / Pelunasan"
      subtitle={`${transaction.transaction_id} · ${transaction.nama_produk_standar || transaction.product_id}`}
    >
      <form onSubmit={handleSubmit}>
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 rounded-xl bg-soft-green p-4 text-xs">
          <div>
            <p className="text-muted">Total Tagihan</p>
            <p className="font-semibold text-forest mt-1">{formatRupiah(totalHarga)}</p>
          </div>
          <div>
            <p className="text-muted">Sudah Masuk</p>
            <p className="font-semibold text-forest mt-1">{formatRupiah(sudahDibayar)}</p>
          </div>
          <div>
            <p className="text-muted">Sisa Tagihan</p>
            <p className="font-semibold text-red-600 mt-1">{formatRupiah(sisaTagihan)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-forest">Nominal Bayar (Rp)</label>
              <button
                type="button"
                onClick={() => setJumlahBayar(String(sisaTagihan))}
                className="text-xs font-semibold text-forest underline cursor-pointer"
              >
                Lunasi Semua
              </button>
            </div>
            <input
              type="number"
              min="1"
              max={sisaTagihan}
              value={jumlahBayar}
              onChange={(e) => setJumlahBayar(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
              required
            />
          </div>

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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2">
          <div>
            <label className="block text-forest">Tanggal Bayar</label>
            <input
              type="date"
              value={tanggalBayar}
              onChange={(e) => setTanggalBayar(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
              required
            />
          </div>

          <div>
            <label className="block text-forest">Catatan (Opsional)</label>
            <input
              type="text"
              placeholder="Mis. Pelunasan via transfer"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-11 border border-line bg-white text-forest"
            />
          </div>
        </div>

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
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover disabled:opacity-50 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Simpan Pembayaran</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
