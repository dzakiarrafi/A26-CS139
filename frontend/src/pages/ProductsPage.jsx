import ProductPhoto from '../components/ProductPhoto';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Loader2,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import ProductFormModal from '../components/ProductFormModal';
import Toast from '../components/Toast';
import {
  PRODUCT_CATEGORIES,
  deleteProduct,
  extractErrorMessage,
  formatRupiah,
  getProducts,
  patchProduct,
} from '../services/productsApi';

export default function ProductsPage() {
  const requestVersion = useRef(0);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 6, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showArchived, setShowArchived] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [kategori, setKategori] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [openMenuId, setOpenMenuId] = useState(null);
  const [formModal, setFormModal] = useState({ open: false, product: null });
  const [confirmState, setConfirmState] = useState({ open: false, type: '', product: null });
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const handleOutside = () => setOpenMenuId(null);
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        const trigger = document.querySelector('.row-action[aria-expanded="true"]');
        setOpenMenuId(null);
        trigger?.focus();
      }
    };
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('click', handleOutside);
    return () => {
      window.removeEventListener('click', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const fetchProducts = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const res = await getProducts({
        search,
        kategori,
        is_archived: showArchived,
        page,
        limit: pageSize,
      });
      if (version !== requestVersion.current) return;
      if (page > (res.meta?.total_pages || 1)) {
        setPage(res.meta?.total_pages || 1);
        return;
      }
      setProducts(res.data || []);
      setMeta(res.meta || { page: 1, limit: pageSize, total: 0, total_pages: 1 });
    } catch (err) {
      if (version !== requestVersion.current) return;
      setError(extractErrorMessage(err, 'Gagal memuat daftar produk'));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [search, kategori, showArchived, page, pageSize]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleSaved = (savedProduct, isEdit) => {
    showToast(
      'success',
      isEdit
        ? `Produk ${savedProduct.nama_produk_standar} berhasil diperbarui.`
        : `Produk ${savedProduct.nama_produk_standar} (${savedProduct.product_id}) ditambahkan.`,
    );
    fetchProducts();
  };

  const handleConfirmAction = async () => {
    const { type, product } = confirmState;
    if (!product) return;

    setConfirmLoading(true);
    try {
      if (type === 'delete') {
        const res = await deleteProduct(product.product_id);
        showToast('success', res.message || `Produk ${product.product_id} dihapus.`);
      } else {
        const nextArchived = type === 'archive';
        await patchProduct(product.product_id, { is_archived: nextArchived });
        showToast(
          'success',
          nextArchived
            ? `Produk ${product.nama_produk_standar} diarsipkan.`
            : `Produk ${product.nama_produk_standar} dipulihkan ke daftar aktif.`,
        );
      }
      setConfirmState({ open: false, type: '', product: null });
      fetchProducts();
    } catch (err) {
      showToast('error', extractErrorMessage(err));
    } finally {
      setConfirmLoading(false);
    }
  };

  const startItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <div className={`inventory-page products-page${showArchived ? ' archived-view' : ''}`}>
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Page Header */}
      <div className="inventory-heading flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">
            {showArchived ? 'Produk diarsipkan' : 'Produk'}
          </h1>
          <p className="text-sm text-muted mt-1">
            {showArchived
              ? 'Produk yang disembunyikan dari katalog dan pilihan penjualan.'
              : 'Kelola nama, kategori, satuan, dan harga jual.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setShowArchived((prev) => !prev);
              setPage(1);
            }}
            className={`px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              showArchived
                ? 'bg-motif-green border-forest text-forest'
                : 'bg-white border-line text-forest hover:bg-soft-green'
            }`}
          >
            {showArchived ? 'Produk aktif' : 'Produk diarsipkan'}
          </button>

          {!showArchived && <button
            type="button"
            onClick={() => setFormModal({ open: true, product: null })}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-hover transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>}
        </div>
      </div>

      {/* Table Card */}
      <section className="inventory-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-forest">
            {showArchived ? 'Daftar produk arsip' : 'Daftar produk'}
          </h2>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Cari nama atau SKU"
                placeholder="Cari nama atau SKU"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-line text-sm focus:outline-none focus:border-forest"
              />
            </div>

            <select
              aria-label="Kategori produk"
              value={kategori}
              onChange={(e) => {
                setKategori(e.target.value);
                setPage(1);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-line text-sm text-forest focus:outline-none focus:border-forest"
            >
              <option value="">Semua kategori</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 className="w-5 h-5 animate-spin text-forest" />
            <span>Memuat data produk...</span>
          </div>
        ) : error ? (
          <div role="alert" className="p-5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-red-700 font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchProducts}
              className="px-3.5 py-2 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
            >
              Coba lagi
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="py-14 text-center rounded-xl bg-white border border-line space-y-2">
            <Package className="w-8 h-8 text-muted mx-auto" />
            <p className="text-sm font-semibold text-forest">
              {showArchived ? 'Belum ada produk yang diarsipkan' : 'Produk tidak ditemukan'}
            </p>
            <p className="text-xs text-muted">
              Coba ubah kata kunci pencarian atau filter kategori.
            </p>
          </div>
        ) : (
          <div className="inventory-scroll">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-muted">
                  <th className="pb-3 pr-4">Produk</th>
                  <th className="pb-3 px-4">Kategori</th>
                  <th className="pb-3 px-4">Satuan</th>
                  <th className="pb-3 px-4">Harga jual</th>
                  <th className="pb-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.map((item) => (
                  <tr key={item.product_id} className="hover:bg-white/60 transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <ProductPhoto product={item} />
                        <div className="min-w-0">
                          <p className="font-semibold text-forest truncate">
                            {item.nama_produk_standar}
                          </p>
                          <p className="text-xs text-muted">{item.product_id}{showArchived ? ' · Diarsipkan' : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-muted whitespace-nowrap">{item.kategori}</td>
                    <td className="py-3.5 px-4 text-muted whitespace-nowrap">{item.satuan}</td>
                    <td className="py-3.5 px-4 font-semibold text-forest whitespace-nowrap">
                      {formatRupiah(item.harga_jual_standar)}
                    </td>
                    <td className="py-3.5 pl-4 text-right relative">
                      {showArchived ? <button type="button" className="restore-button" onClick={() => setConfirmState({ open: true, type: 'restore', product: item })}>Pulihkan</button> : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) =>
                              prev === item.product_id ? null : item.product_id,
                            );
                          }}
                          aria-expanded={openMenuId === item.product_id}
                          className={`row-action w-9 h-9 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
                            openMenuId === item.product_id
                              ? 'bg-forest text-white border-forest'
                              : 'bg-white text-forest border-line hover:bg-motif-green'
                          }`}
                          aria-label={`Aksi ${item.nama_produk_standar}`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>)}

                      {openMenuId === item.product_id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="action-menu absolute right-0 top-12 z-20 w-48 rounded-xl bg-white border border-line shadow-lg p-1.5 text-left text-xs font-medium"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setFormModal({ open: true, product: item });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-forest hover:bg-soft-green cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit produk</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmState({
                                open: true,
                                type: showArchived ? 'restore' : 'archive',
                                product: item,
                              });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-forest hover:bg-soft-green cursor-pointer"
                          >
                            {showArchived ? (
                              <>
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                <span>Pulihkan produk</span>
                              </>
                            ) : (
                              <>
                                <Archive className="w-3.5 h-3.5" />
                                <span>Arsipkan produk</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmState({ open: true, type: 'delete', product: item });
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus produk</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="inventory-pagination flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5">
              <span>Tampilkan</span>
              <select
                aria-label="Jumlah baris per halaman"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="page-size-select focus:outline-none focus:border-forest"
              >
                {[6, 10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
            <span>
              Menampilkan {startItem}–{endItem} dari {meta.total} produk
            </span>
          </div>

          {(!showArchived || meta.total_pages > 1) && <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-line text-forest font-medium disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            {Array.from({ length: meta.total_pages }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                aria-label={`Halaman ${num}`}
                aria-current={num === page ? 'page' : undefined}
                type="button"
                onClick={() => setPage(num)}
                className={`w-8 h-8 rounded-lg font-semibold border cursor-pointer ${
                  num === page
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-line hover:bg-motif-green'
                }`}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-line text-forest font-medium disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>}
        </div>
      </section>

      <ProductFormModal
        open={formModal.open}
        onClose={() => setFormModal({ open: false, product: null })}
        product={formModal.product}
        onSaved={handleSaved}
      />

      <ConfirmModal
        open={confirmState.open}
        onClose={() => setConfirmState({ open: false, type: '', product: null })}
        onConfirm={handleConfirmAction}
        loading={confirmLoading}
        product={confirmState.product}
        danger={confirmState.type === 'delete'}
        title={
          confirmState.type === 'delete'
            ? 'Hapus Produk?'
            : confirmState.type === 'archive'
              ? 'Arsipkan Produk?'
              : 'Pulihkan Produk?'
        }
        message={
          confirmState.type === 'delete'
            ? `Produk "${confirmState.product?.nama_produk_standar}" akan dihapus permanen (atau otomatis diarsipkan jika sudah memiliki riwayat transaksi).`
            : confirmState.type === 'archive'
              ? `Produk "${confirmState.product?.nama_produk_standar}" akan disembunyikan dari katalog publik dan daftar produk aktif.`
              : `Produk "${confirmState.product?.nama_produk_standar}" akan dikembalikan ke daftar produk aktif dan katalog publik.`
        }
        confirmLabel={
          confirmState.type === 'delete'
            ? 'Hapus Produk'
            : confirmState.type === 'archive'
              ? 'Arsipkan Produk'
              : 'Pulihkan Produk'
        }
      />
    </div>
  );
}
