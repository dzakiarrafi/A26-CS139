import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  MessageCircle,
  Package,
} from 'lucide-react';
import { formatRupiah } from '../services/productsApi';
import {
  buildProductWhatsAppUrl,
  getCatalogCategoryLabel,
  getPublicProductImage,
  getPublicStockLabel,
} from '../utils/catalogAssets';

const FAVORITES_STORAGE_KEY = 'silungkang_favorites';

function readStoredFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export default function MobileProductDetail({
  product,
  related = [],
  loading = false,
  error = '',
  onClose,
  onSelectProduct,
  onOpenChat,
  storeSettings = null,
}) {
  const [favorites, setFavorites] = useState(readStoredFavorites);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const toggleFavorite = (productId) => {
    setFavorites((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="md:hidden fixed inset-0 z-50 bg-white text-[#182C36] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-7 h-7 animate-spin text-forest" />
        <span className="text-sm text-muted">Memuat detail produk...</span>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="md:hidden fixed inset-0 z-50 bg-white text-[#182C36] flex flex-col items-center justify-center px-6 text-center">
        <Package className="w-12 h-12 text-muted/60" />
        <h1 className="text-xl font-bold text-forest mt-3">Produk tidak ditemukan</h1>
        <p className="text-sm text-muted mt-1">{error || 'Pilih produk lain dari koleksi kami.'}</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 px-5 h-11 rounded-full bg-forest text-white text-xs font-semibold cursor-pointer"
        >
          Kembali ke Katalog
        </button>
      </div>
    );
  }

  const imgSrc = getPublicProductImage(product);
  const stockInfo = getPublicStockLabel(product);
  const isFav = favorites.includes(product.product_id);
  const relatedItems = related.slice(0, 4);

  return (
    <div
      role="dialog"
      aria-label={`Detail ${product.nama_produk_standar}`}
      className="md:hidden fixed inset-0 z-50 bg-white text-[#182C36] overflow-y-auto flex flex-col"
    >
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-line/70 px-4 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Kembali ke katalog"
          className="w-9 h-9 -ml-1.5 rounded-full flex items-center justify-center text-[#182C36] hover:bg-soft-green cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <Link to="/" onClick={onClose} aria-label="Silungkang Music & Sports">
          <img
            src="/inventory/brand.png"
            alt="Silungkang Music & Sports"
            className="h-8 w-auto object-contain"
          />
        </Link>

        <div className="flex items-center gap-1 -mr-1.5">
          {onOpenChat && (
            <button
              type="button"
              onClick={() => onOpenChat(product)}
              aria-label={`Tanya Asisten AI tentang ${product.nama_produk_standar}`}
              className="w-9 h-9 rounded-full flex items-center justify-center text-forest hover:bg-soft-green cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleFavorite(product.product_id)}
            aria-label={isFav ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
          >
            <Heart
              className={`w-5 h-5 transition-colors ${
                isFav ? 'fill-favorite text-favorite' : 'text-favorite'
              }`}
            />
          </button>
        </div>
      </header>

      <div className="bg-[#F4F6F7] h-[300px] flex items-center justify-center p-6 shrink-0">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={product.nama_produk_standar}
            className="max-h-64 w-auto object-contain mix-blend-multiply"
          />
        ) : (
          <Package className="w-16 h-16 text-muted/45" />
        )}
      </div>

      <div className="px-4 pt-5 pb-28 flex-1">
        <p className="text-xs font-bold tracking-[0.06em] uppercase text-emerald-800">
          {getCatalogCategoryLabel(product.kategori)}
        </p>

        <p className="mt-1.5 text-[28px] leading-tight font-extrabold text-forest tracking-tight">
          {product.harga_jual_standar
            ? formatRupiah(product.harga_jual_standar)
            : 'Tanya Harga'}
        </p>

        <h1 className="mt-1.5 text-[22px] leading-snug font-bold text-[#182C36]">
          {product.nama_produk_standar}
        </h1>

        <p className="mt-2.5 text-sm leading-relaxed text-[#52656E]">
          {product.deskripsi
            || product.alias_utama_buku
            || 'Pilihan alat musik dan perlengkapan berkualitas untuk melengkapi kebutuhanmu.'}
        </p>

        <hr className="my-6 border-line" />

        <section>
          <h2 className="text-base font-bold text-[#182C36]">Detail produk</h2>
          <dl className="mt-3 divide-y divide-line/60 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-muted">Kategori</dt>
              <dd className="font-semibold text-[#182C36] text-right">
                {getCatalogCategoryLabel(product.kategori)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-muted">Ketersediaan</dt>
              <dd className={`font-semibold text-right ${stockInfo.tone}`}>
                {stockInfo.text}
              </dd>
            </div>
            {product.lokasi_rak && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-muted">Lokasi Rak</dt>
                <dd className="font-semibold text-[#182C36] text-right">
                  {product.lokasi_rak}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {relatedItems.length > 0 && (
          <>
            <hr className="my-6 border-line" />

            <section>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-base font-bold text-[#182C36]">Produk terkait</h2>
                <Link
                  to="/#katalog"
                  onClick={onClose}
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-muted hover:text-forest"
                >
                  <span>Lihat semua</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {relatedItems.map((rel) => {
                  const relImg = getPublicProductImage(rel);
                  return (
                    <button
                      key={rel.product_id}
                      type="button"
                      onClick={() => onSelectProduct(rel)}
                      className="rounded-2xl bg-white border border-line p-2.5 flex flex-col justify-between text-left cursor-pointer"
                    >
                      <div className="w-full h-28 rounded-xl bg-[#F4F6F7] flex items-center justify-center p-2.5">
                        {relImg ? (
                          <img
                            src={relImg}
                            alt={rel.nama_produk_standar}
                            className="max-h-24 w-auto object-contain mix-blend-multiply"
                          />
                        ) : (
                          <Package className="w-9 h-9 text-muted/50" />
                        )}
                      </div>
                      <div className="mt-2.5 w-full">
                        <p className="text-xs font-semibold text-[#182C36] line-clamp-2 min-h-[2rem]">
                          {rel.nama_produk_standar}
                        </p>
                        <p className="mt-1.5 text-sm font-extrabold text-[#182C36]">
                          {rel.harga_jual_standar
                            ? formatRupiah(rel.harga_jual_standar)
                            : 'Tanya Harga'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-line px-4 pt-3 pb-4">
        <a
          href={buildProductWhatsAppUrl(product, storeSettings)}
          target="_blank"
          rel="noopener noreferrer"
          className="relative w-full h-12 rounded-full bg-forest hover:bg-forest-hover text-white flex items-center justify-center shadow-lg transition-colors"
        >
          <span className="text-sm font-semibold">Tanya Produk</span>
          <span className="w-8 h-8 rounded-full bg-lime-brand text-forest flex items-center justify-center absolute right-2">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </a>
        <p className="mt-2 text-center text-[11px] text-muted">
          Tanyakan stok dan informasi langsung ke toko via WhatsApp.
        </p>
      </div>
    </div>
  );
}
