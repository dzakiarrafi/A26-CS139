import { useState } from 'react';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import Modal from './Modal';
import { importTransactionsCsv } from '../services/analyticsApi';

const REQUIRED_COLUMNS = [
  'transaction_id',
  'tanggal',
  'product_id',
  'qty_terjual',
  'harga_satuan',
  'uang_masuk',
  'uang_keluar',
  'metode_bayar',
  'status_pembayaran',
];

export default function CsvImportModal({ open, onClose, onImported }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [rowErrors, setRowErrors] = useState([]);

  const resetAndClose = () => {
    if (submitting) return;
    setSelectedFile(null);
    setErrorMsg('');
    setRowErrors([]);
    onClose();
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    setSelectedFile(file);
    setErrorMsg('');
    setRowErrors([]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedFile) return;

    setSubmitting(true);
    setErrorMsg('');
    setRowErrors([]);

    try {
      const res = await importTransactionsCsv(selectedFile);
      setSelectedFile(null);
      onImported?.(res);
    } catch (err) {
      const data = err?.response?.data;
      setErrorMsg(data?.message || err?.message || 'Gagal mengimpor file CSV');
      if (Array.isArray(data?.errors)) {
        setRowErrors(data.errors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Impor Data Transaksi (CSV)"
      subtitle="Tambahkan data transaksi penjualan berformat CSV ke database PostgreSQL."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="rounded-xl bg-soft-green border border-line p-4 space-y-2">
          <p className="text-xs font-semibold text-forest">Kolom Wajib (Maksimal 5 MB):</p>
          <p className="text-xs text-muted leading-relaxed break-words">
            {REQUIRED_COLUMNS.join(', ')}
          </p>
          <p className="text-[11px] text-muted">
            Baris dengan <code>transaction_id</code> yang sudah ada akan dilewati otomatis agar tidak terjadi duplikasi.
          </p>
        </div>

        <label
          htmlFor="csv-file-input"
          className="photo-upload cursor-pointer hover:border-forest transition-colors"
        >
          <FileSpreadsheet className="text-forest shrink-0" />
          <div className="min-w-0 flex-1">
            <strong>{selectedFile ? selectedFile.name : 'Pilih file .csv dari perangkat'}</strong>
            <small>
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB · Siap diunggah`
                : 'Klik area ini untuk memilih file transaksi penjualan (.csv)'}
            </small>
          </div>
          <input
            id="csv-file-input"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 space-y-1.5">
            <p className="font-semibold">{errorMsg}</p>
            {rowErrors.length > 0 && (
              <ul className="list-disc pl-4 space-y-1 max-h-36 overflow-y-auto">
                {rowErrors.map((errItem, idx) => (
                  <li key={`${errItem.field || idx}-${idx}`}>{errItem.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="dialog-actions">
          <button
            type="button"
            onClick={resetAndClose}
            disabled={submitting}
            className="border border-line bg-white text-forest hover:bg-soft-green cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!selectedFile || submitting}
            className="bg-forest text-white hover:bg-forest-hover cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengimpor...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>Impor Sekarang</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
