import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Eye, EyeOff, Lock, X } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { changePassword } from '../services/authApi';
import { getStoreSettings, updateStoreSettings } from '../services/settingsApi';

const EMPTY_FORM = {
  store_name: 'Silungkang Music & Sports',
  whatsapp_number: '',
  store_address: '',
  store_description: '',
  notify_low_stock: true,
  notify_new_transaction: true,
};

function getInitials(name) {
  const parts = String(name || 'ST').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function NotificationSwitch({ title, description, checked, onToggle, disabled }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-[#182c36] leading-snug">{title}</p>
        <p className="text-[12px] text-muted mt-0.5 leading-snug">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={onToggle}
        className={`relative inline-flex h-[25px] w-[44px] shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
          checked ? 'bg-lime-brand' : 'bg-line'
        }`}
      >
        <span
          className={`inline-block h-[19px] w-[19px] rounded-full transition-transform duration-200 ${
            checked ? 'translate-x-[22px] bg-forest' : 'translate-x-[3px] bg-muted'
          }`}
        />
      </button>
    </div>
  );
}

function PasswordInput({ id, label, value, onChange, show, onToggleShow, placeholder }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[12px] font-semibold text-[#182c36] mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full h-[45px] bg-white border border-line rounded-[10px] pl-3.5 pr-11 text-[14px] text-[#182c36] placeholder:text-muted/70 focus:outline-none focus:border-forest"
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? `Sembunyikan ${label}` : `Tampilkan ${label}`}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-[#182c36] cursor-pointer"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

function ChangePasswordModal({ isOpen, onClose, onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setError('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Semua kolom kata sandi wajib diisi.');
      return;
    }
    if (currentPassword.length < 6 || newPassword.length < 6) {
      setError('Kata sandi minimal terdiri dari 6 karakter.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      onSuccess(response?.message || 'Kata sandi berhasil diperbarui.');
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || 'Gagal memperbarui kata sandi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] bg-white rounded-[24px] p-6 sm:p-7 shadow-xl border border-line"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-soft-green text-forest flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 id="change-password-title" className="text-[18px] font-bold text-[#182c36]">
                Ubah kata sandi
              </h2>
              <p className="text-[12px] text-muted mt-0.5">
                Minimal 6 karakter untuk menjaga keamanan akun.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ubah kata sandi"
            className="p-1.5 rounded-lg text-muted hover:text-[#182c36] hover:bg-soft-green cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              {error}
            </div>
          )}

          <PasswordInput
            id="current_password"
            label="Kata sandi saat ini"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            show={showCurrent}
            onToggleShow={() => setShowCurrent((prev) => !prev)}
            placeholder="Masukkan kata sandi saat ini"
          />

          <PasswordInput
            id="new_password"
            label="Kata sandi baru"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            show={showNew}
            onToggleShow={() => setShowNew((prev) => !prev)}
            placeholder="Minimal 6 karakter"
          />

          <PasswordInput
            id="confirm_password"
            label="Konfirmasi kata sandi baru"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            show={showConfirm}
            onToggleShow={() => setShowConfirm((prev) => !prev)}
            placeholder="Ulangi kata sandi baru"
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-[43px] px-5 rounded-[10px] bg-white border border-line text-[13px] font-semibold text-[#182c36] hover:bg-soft-green transition-colors cursor-pointer disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-[43px] px-5 rounded-[10px] bg-forest hover:bg-forest-hover text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan kata sandi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const displayName = user?.nama || 'Staf Toko';
  const displayRole = user?.role === 'staff' ? 'Staf toko' : 'Admin toko';
  const initials = getInitials(displayName);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await getStoreSettings();
        if (!active) return;
        const data = res?.data || EMPTY_FORM;
        setForm({
          store_name: data.store_name || 'Silungkang Music & Sports',
          whatsapp_number: data.whatsapp_number || '',
          store_address: data.store_address || '',
          store_description: data.store_description || '',
          notify_low_stock: data.notify_low_stock ?? true,
          notify_new_transaction: data.notify_new_transaction ?? true,
        });
      } catch (err) {
        if (!active) return;
        setStatus({
          type: 'error',
          message: err?.response?.data?.message || 'Gagal memuat pengaturan toko.',
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleFieldChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    if (!form.store_name.trim() || form.store_name.trim().length < 2) {
      setStatus({ type: 'error', message: 'Nama toko wajib diisi minimal 2 karakter.' });
      return;
    }

    setSaving(true);
    setStatus(null);
    try {
      const res = await updateStoreSettings({
        store_name: form.store_name.trim(),
        whatsapp_number: form.whatsapp_number.trim(),
        store_address: form.store_address.trim(),
        store_description: form.store_description.trim(),
        notify_low_stock: Boolean(form.notify_low_stock),
        notify_new_transaction: Boolean(form.notify_new_transaction),
      });
      const updated = res?.data;
      if (updated) {
        setForm({
          store_name: updated.store_name || 'Silungkang Music & Sports',
          whatsapp_number: updated.whatsapp_number || '',
          store_address: updated.store_address || '',
          store_description: updated.store_description || '',
          notify_low_stock: updated.notify_low_stock ?? true,
          notify_new_transaction: updated.notify_new_transaction ?? true,
        });
      }
      setStatus({
        type: 'success',
        message: res?.message || 'Pengaturan toko berhasil disimpan.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err?.response?.data?.message || 'Gagal menyimpan pengaturan toko.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-page">
      <div className="inventory-heading flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-bold text-[#182c36]">Pengaturan</h1>
          <p className="text-[14px] text-muted">
            Kelola informasi toko, keamanan akun, dan preferensi.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={loading || saving}
          className="h-[43px] px-5 rounded-[10px] bg-forest hover:bg-forest-hover text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          {saving ? 'Menyimpan...' : 'Simpan perubahan'}
        </button>
      </div>

      {status && (
        <div
          role="status"
          className={`mb-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[13px] font-medium ${
            status.type === 'success'
              ? 'border-[#b9deb3] bg-[#f4fbf3] text-[#285e34]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {status.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatus(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="bg-soft-green rounded-[24px] p-6 sm:px-7 sm:py-[26px] flex flex-col gap-[17px]"
        >
          <div className="flex flex-col gap-[6px]">
            <h2 className="text-[16px] font-semibold text-[#182c36] leading-6">Profil toko</h2>
            <p className="text-[12px] text-muted leading-[18px]">
              Informasi yang ditampilkan kepada pelanggan.
            </p>
          </div>

          <div className="h-px bg-line w-full" />

          <div>
            <label htmlFor="store_name" className="block text-[12px] font-semibold text-[#182c36] mb-1.5">
              Nama toko
            </label>
            <input
              id="store_name"
              type="text"
              disabled={loading}
              value={form.store_name}
              onChange={handleFieldChange('store_name')}
              placeholder="Silungkang Music & Sports"
              className="w-full h-[45px] bg-white border border-line rounded-[10px] px-3 text-[14px] text-[#182c36] placeholder:text-muted/80 focus:outline-none focus:border-forest disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="whatsapp_number" className="block text-[12px] font-semibold text-[#182c36] mb-1.5">
              Nomor WhatsApp (opsional)
            </label>
            <input
              id="whatsapp_number"
              type="text"
              disabled={loading}
              value={form.whatsapp_number}
              onChange={handleFieldChange('whatsapp_number')}
              placeholder="08xx xxxx xxxx"
              className="w-full h-[45px] bg-white border border-line rounded-[10px] px-3 text-[14px] text-[#182c36] placeholder:text-muted/80 focus:outline-none focus:border-forest disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="store_address" className="block text-[12px] font-semibold text-[#182c36] mb-1.5">
              Alamat toko (opsional)
            </label>
            <input
              id="store_address"
              type="text"
              disabled={loading}
              value={form.store_address}
              onChange={handleFieldChange('store_address')}
              placeholder="Masukkan alamat toko"
              className="w-full h-[45px] bg-white border border-line rounded-[10px] px-3 text-[14px] text-[#182c36] placeholder:text-muted/80 focus:outline-none focus:border-forest disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="store_description" className="block text-[12px] font-semibold text-[#182c36] mb-1.5">
              Deskripsi toko (opsional)
            </label>
            <textarea
              id="store_description"
              disabled={loading}
              rows={3}
              value={form.store_description}
              onChange={handleFieldChange('store_description')}
              placeholder="Tambahkan deskripsi singkat tentang toko..."
              className="w-full min-h-[86px] bg-white border border-line rounded-[10px] px-[15px] py-[14px] text-[14px] text-[#182c36] placeholder:text-muted/80 focus:outline-none focus:border-forest resize-y disabled:opacity-60"
            />
          </div>

          <Link
            to="/"
            target="_blank"
            rel="noreferrer"
            className="bg-[#ddecf3] hover:bg-[#d3e6ef] transition-colors rounded-[12px] px-4 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 flex flex-col gap-1">
              <p className="text-[13px] font-semibold text-[#182c36] leading-snug">
                Ditampilkan di Katalog Publik
              </p>
              <p className="text-[12px] text-muted leading-snug">
                Nama toko dan informasi kontak akan terlihat oleh pelanggan.
              </p>
            </div>
            <ArrowUpRight className="w-[18px] h-[18px] text-[#182c36] shrink-0" />
          </Link>
        </form>

        <div className="flex flex-col gap-6">
          <section className="bg-soft-green rounded-[24px] p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[16px] font-semibold text-[#182c36] leading-6">
                Akun &amp; keamanan
              </h2>
              <p className="text-[12px] text-muted leading-[18px]">
                Kelola akun yang sedang digunakan.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#41738e] text-white text-[14px] font-normal flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#182c36] truncate">{displayName}</p>
                <p className="text-[12px] text-muted truncate mt-0.5">{displayRole}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 h-6 px-3 rounded-full bg-white border border-[#b9deb3] text-[12px] font-semibold text-[#488a56] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#488a56]" />
                Aktif
              </span>
            </div>

            <div className="h-px bg-line w-full" />

            <div className="flex flex-col gap-1.5">
              <p className="text-[13px] font-semibold text-[#182c36]">Kata sandi</p>
              <p className="text-[12px] text-muted leading-snug">
                Perbarui kata sandi untuk menjaga keamanan akun.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="h-[43px] px-5 rounded-[10px] bg-white border border-line hover:bg-white/75 text-[13px] font-semibold text-[#182c36] transition-colors cursor-pointer self-start"
            >
              Ubah kata sandi
            </button>
          </section>

          <section className="bg-soft-green rounded-[24px] p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[16px] font-semibold text-[#182c36] leading-6">Notifikasi</h2>
              <p className="text-[12px] text-muted leading-[18px]">
                Pilih pemberitahuan untuk operasional toko.
              </p>
            </div>

            <div className="h-px bg-line w-full" />

            <NotificationSwitch
              title="Stok menipis"
              description="Saat persediaan mencapai batas minimum"
              checked={form.notify_low_stock}
              disabled={loading || saving}
              onToggle={() =>
                setForm((prev) => ({ ...prev, notify_low_stock: !prev.notify_low_stock }))
              }
            />

            <div className="h-px bg-line w-full" />

            <NotificationSwitch
              title="Transaksi baru"
              description="Saat penjualan baru tercatat"
              checked={form.notify_new_transaction}
              disabled={loading || saving}
              onToggle={() =>
                setForm((prev) => ({
                  ...prev,
                  notify_new_transaction: !prev.notify_new_transaction,
                }))
              }
            />
          </section>
        </div>
      </div>

      <ChangePasswordModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onSuccess={(message) => setStatus({ type: 'success', message })}
      />
    </div>
  );
}
