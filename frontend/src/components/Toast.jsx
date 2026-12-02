import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  const isError = toast.type === 'error';

  return (
    <div role={isError ? 'alert' : 'status'} className="inventory-toast fixed top-5 right-5 z-[60] max-w-sm">
      <div
        className={`flex items-start gap-3 px-4 py-3.5 rounded-xl shadow-lg border text-sm ${
          isError
            ? 'bg-red-50 border-red-200 text-red-800'
            : 'bg-motif-green border-line text-forest'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-5 h-5 shrink-0 text-forest mt-0.5" />
        )}
        <p className="font-medium leading-snug flex-1">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="text-current/70 hover:text-current cursor-pointer"
          aria-label="Tutup notifikasi"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
