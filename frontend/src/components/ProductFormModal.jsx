import { useEffect, useState } from 'react';
import ProductPhoto from './ProductPhoto';
import { ImagePlus, Loader2 } from 'lucide-react';
import Modal from './Modal';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  createProduct,
  extractErrorMessage,
  updateProduct,
} from '../services/productsApi';

const EMPTY_FORM = {
  nama_produk_standar: '',
  alias_utama_buku: '',
  kategori: '',
  satuan: '',
  harga_jual_standar: '',
  stok_tersedia: '0',
  stok_minimum: '0',
  lokasi_rak: '',
  image_url: '',
  deskripsi: '',
};

export default function ProductFormModal({ open, onClose, product, onSaved }) {
  const isEdit = Boolean(product);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (product) {
      setForm({
        nama_produk_standar: product.nama_produk_standar || '',
        alias_utama_buku: product.alias_utama_buku || '',
        kategori: product.kategori || 'Gitar',
        satuan: product.satuan || 'Unit',
        harga_jual_standar: String(product.harga_jual_standar ?? 0),
        stok_tersedia: String(product.stok_tersedia ?? 0),
        stok_minimum: String(product.stok_minimum ?? 1),
        lokasi_rak: product.lokasi_rak || '',
        image_url: product.image_url || '',
        deskripsi: product.deskripsi || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, product]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const [readingPhoto, setReadingPhoto] = useState(false);

  const choosePhoto = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Pilih gambar PNG atau JPG berukuran maksimal 5 MB.');
      return;
    }
    setReadingPhoto(true);
    setError('');
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      let size = 600;
      let url;
      // Keep the image URI within the Express JSON body limit.
      do {
        const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        url = canvas.toDataURL('image/jpeg', 0.8);
        size = Math.floor(size * 0.75);
      } while (url.length > 65000);
      bitmap.close();
      setForm((prev) => ({ ...prev, image_url: url }));
    } catch {
      setError('Gambar gagal dibaca. Pilih file PNG atau JPG lain.');
    } finally {
      setReadingPhoto(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const nama = form.nama_produk_standar.trim();
    const harga = Number(form.harga_jual_standar);
    const stokText = form.stok_tersedia.trim();
    const stokMinText = form.stok_minimum.trim();

    if (nama.length < 2) {
      setError('Nama produk minimal 2 karakter dan tidak boleh kosong.');
      return;
    }
    if (!form.harga_jual_standar.trim() || !Number.isSafeInteger(harga) || harga < 0) {
      setError('Harga jual harus berupa bilangan bulat minimal 0.');
      return;
    }
    if (isEdit && (!stokText || !stokMinText)) {
      setError('Stok tersedia dan batas stok minimum wajib diisi berupa bilangan bulat minimal 0.');
      return;
    }

    const stok = stokText === '' ? 0 : Number(stokText);
    const stokMin = stokMinText === '' ? 0 : Number(stokMinText);
    if (!Number.isSafeInteger(stok) || stok < 0 || !Number.isSafeInteger(stokMin) || stokMin < 0) {
      setError('Stok tersedia dan stok minimum harus berupa bilangan bulat minimal 0.');
      return;
    }

    const payload = {
      ...(isEdit && { expected_stok: Number(product.stok_tersedia) }),
      nama_produk_standar: nama,
      alias_utama_buku: form.alias_utama_buku.trim() || null,
      kategori: form.kategori,
      satuan: form.satuan,
      harga_jual_standar: Math.trunc(harga),
      stok_tersedia: Math.trunc(stok),
      stok_minimum: Math.trunc(stokMin),
      lokasi_rak: form.lokasi_rak.trim() || null,
      image_url: form.image_url.trim() || null,
      deskripsi: form.deskripsi.trim() || null,
    };

    setSubmitting(true);
    try {
      const res = isEdit
        ? await updateProduct(product.product_id, payload)
        : await createProduct(payload);
      onSaved(res.data, isEdit);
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
      title={isEdit ? 'Edit Produk' : 'Tambah Produk'}
      subtitle={
        isEdit
          ? `Perbarui informasi untuk ${product?.product_id}`
          : 'Isi informasi produk baru untuk daftar produk toko.'
      }
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="product-nama_produk_standar" className="block text-xs font-semibold text-forest mb-1.5">
            Nama produk <span className="text-red-500">*</span>
          </label>
          <input
            id="product-nama_produk_standar"
            type="text"
            name="nama_produk_standar"
            value={form.nama_produk_standar}
            onChange={handleChange}
            placeholder="Contoh: Yamaha DTX452K Electronic Drum"
            className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
            required
          />
        </div>

        <div>
          <p className="text-xs font-semibold mb-1.5">Gambar produk (opsional)</p>
          <div className="photo-upload">
            {form.image_url || isEdit ? <ProductPhoto product={{ ...product, image_url: form.image_url }} /> : <ImagePlus size={32} className="text-muted" />}
            <div className="flex-1 text-xs"><strong>Unggah gambar produk</strong><small>PNG atau JPG · Maks. 5 MB</small><small>Akan tampil di katalog produk</small></div>
            <label className="relative cursor-pointer bg-white border border-line rounded-lg px-4 py-3 text-xs font-semibold focus-within:outline">
              Pilih gambar<input aria-label="Pilih gambar produk" type="file" accept="image/png,image/jpeg" onChange={choosePhoto} className="sr-only" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="product-kategori" className="block text-xs font-semibold text-forest mb-1.5">
              Kategori <span className="text-red-500">*</span>
            </label>
            <select
              id="product-kategori"
              name="kategori"
              value={form.kategori}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm bg-white focus:outline-none focus:border-forest"
            >
              <option value="" disabled>Pilih kategori</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="product-satuan" className="block text-xs font-semibold text-forest mb-1.5">
              Satuan <span className="text-red-500">*</span>
            </label>
            <select
              id="product-satuan"
              name="satuan"
              value={form.satuan}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm bg-white focus:outline-none focus:border-forest"
            >
              <option value="" disabled>Pilih satuan</option>
              {PRODUCT_UNITS.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="product-harga_jual_standar" className="block text-xs font-semibold text-forest mb-1.5">
              Harga jual (Rp) <span className="text-red-500">*</span>
            </label>
            <input
              id="product-harga_jual_standar"
              type="text"
              inputMode="numeric"
              pattern="[0-9]+"
              name="harga_jual_standar"
              value={form.harga_jual_standar}
              onChange={handleChange}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
              required
            />
          </div>

          <div>
            <label htmlFor="product-sku" className="block text-xs font-semibold text-forest mb-1.5">
              Kode produk (SKU)
            </label>
            <input
              type="text"
              id="product-sku"
              value={isEdit ? product.product_id : 'Dibuat otomatis'}
              disabled
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm bg-media-gray text-muted cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="product-stok_tersedia" className="block text-xs font-semibold text-forest mb-1.5">
              {isEdit ? (
                <>
                  Stok tersedia <span className="text-red-500">*</span>
                </>
              ) : (
                'Stok awal (opsional)'
              )}
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]+"
              id="product-stok_tersedia"
              name="stok_tersedia"
              value={form.stok_tersedia}
              onChange={handleChange}
              required={isEdit}
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
            />
          </div>

          <div>
            <label htmlFor="product-stok_minimum" className="block text-xs font-semibold text-forest mb-1.5">
              {isEdit ? (
                <>
                  Batas stok minimum <span className="text-red-500">*</span>
                </>
              ) : (
                'Batas stok minimum (opsional)'
              )}
            </label>
            <input
              id="product-stok_minimum"
              type="text"
              inputMode="numeric"
              pattern="[0-9]+"
              name="stok_minimum"
              value={form.stok_minimum}
              onChange={handleChange}
              required={isEdit}
              className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
            />
          </div>
        </div>

        <details className="form-details">
          <summary>Lokasi rak, alias, dan tautan gambar</summary>
          <div className="form-details-fields">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="product-lokasi_rak" className="block text-xs font-semibold text-forest mb-1.5">
                Lokasi rak (opsional)
                </label>
                <input
                  id="product-lokasi_rak"
                  type="text"
                  name="lokasi_rak"
                  value={form.lokasi_rak}
                  onChange={handleChange}
                  placeholder="Contoh: Rak-A1 / Etalase-1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
                />
              </div>

              <div>
                <label htmlFor="product-alias_utama_buku" className="block text-xs font-semibold text-forest mb-1.5">
                Alias buku kas (opsional)
                </label>
                <input
                  id="product-alias_utama_buku"
                  type="text"
                  name="alias_utama_buku"
                  value={form.alias_utama_buku}
                  onChange={handleChange}
                  placeholder="Contoh: DTX 452 / S/G"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
                />
              </div>
            </div>

            <div>
              <label htmlFor="product-image_url" className="block text-xs font-semibold text-forest mb-1.5">
              URL gambar produk (opsional)
              </label>
              <input
                id="product-image_url"
                type="text"
                name="image_url"
                value={form.image_url.startsWith('data:') ? '' : form.image_url}
                onChange={handleChange}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest"
              />
            </div>

          </div>
        </details>

        <div>
          <label htmlFor="product-deskripsi" className="block text-xs font-semibold text-forest mb-1.5">
            Deskripsi (opsional)
          </label>
          <textarea
            id="product-deskripsi"
            name="deskripsi"
            rows="3"
            value={form.deskripsi}
            onChange={handleChange}
            placeholder="Tambahkan informasi singkat produk"
            className="w-full px-3.5 py-2.5 rounded-xl border border-line text-sm focus:outline-none focus:border-forest resize-none"
          />
        </div>

        <div className="dialog-actions">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl border border-line text-sm font-semibold text-forest hover:bg-soft-green transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              readingPhoto ||
              !form.nama_produk_standar.trim() ||
              !form.kategori ||
              !form.satuan ||
              !form.harga_jual_standar.trim() ||
              (isEdit && (!form.stok_tersedia.trim() || !form.stok_minimum.trim()))
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
