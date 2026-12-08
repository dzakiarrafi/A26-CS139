import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ChevronRight, Loader2, Package } from 'lucide-react';
import AsistenChatWidget from '../components/AsistenChatWidget';
import MobileProductDetail from '../components/MobileProductDetail';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar from '../components/PublicNavbar';
import {
  extractErrorMessage,
  formatRupiah,
  getProductById,
  getProducts,
} from '../services/productsApi';
import {
  getCatalogCategoryLabel,
  getPublicProductImage,
} from '../utils/catalogAssets';

export default function ProductDetailPage() {
  const { product_id: productId } = useParams();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      setLoading(true);
      setError('');
      try {
        const [detailRes, listRes] = await Promise.all([
          getProductById(productId),
          getProducts({ is_archived: false, limit: 8 }),
        ]);
        if (!active) return;
        setProduct(detailRes.data);
        const others = (listRes.data || [])
          .filter((item) => item.product_id !== productId)
          .slice(0, 3);
        setRelated(others);
      } catch (err) {
        if (!active) return;
        setError(extractErrorMessage(err, 'Produk tidak ditemukan'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDetail();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      active = false;
    };
  }, [productId]);

  const imageSrc = getPublicProductImage(product);
  const availabilityText = product
    ? product.stok_tersedia > 0
      ? `Tersedia · ${product.stok_tersedia} ${product.satuan}`
      : 'Stok habis · Konfirmasi stok ke toko'
    : '';

  return (
    <div className="min-h-screen bg-white text-[#182C36] flex flex-col">
      <div className="hidden md:block">
        <PublicNavbar activeSection="katalog" />
      </div>

      {loading ? (
        <div className="flex-1 py-24 flex flex-col items-center justify-center text-muted gap-2">
          <Loader2 className="w-7 h-7 animate-spin text-forest" />
          <span className="text-sm">Memuat detail produk...</span>
        </div>
      ) : error || !product ? (
        <div className="flex-1 py-24 max-w-xl mx-auto px-4 text-center">
          <Package className="w-12 h-12 mx-auto text-muted/60" />
          <h1 className="text-xl font-bold text-forest mt-3">Produk tidak ditemukan</h1>
          <p className="text-sm text-muted mt-1">{error}</p>
          <Link
            to="/#katalog"
            className="mt-6 inline-flex items-center gap-2 px-5 h-11 rounded-full bg-forest text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Katalog</span>
          </Link>
        </div>
      ) : (
        <>
          <MobileProductDetail
            product={product}
            related={related}
            onOpenChat={() => setChatOpen(true)}
          />

          <main className="hidden md:flex flex-1 flex-col">
            <section className="relative overflow-hidden pt-8 pb-28 sm:pt-12 sm:pb-36">
              <svg
                viewBox="0 0 1200 600"
                className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="-180" cy="180" r="560" fill="none" stroke="#DFEED6" strokeWidth="2" />
                <circle cx="-180" cy="180" r="760" fill="none" stroke="#DFEED6" strokeWidth="1.5" />
              </svg>

              <div
                className="hidden xl:flex items-center justify-center absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none select-none z-0"
                aria-hidden="true"
              >
                <span
                  className="rotate-180 text-5xl text-forest/15 whitespace-nowrap tracking-wide"
                  style={{ fontFamily: 'var(--font-handwriting)', writingMode: 'vertical-rl' }}
                >
                  {product.nama_produk_standar}
                </span>
              </div>

              <div className="relative max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center z-10">
                <div className="lg:col-span-4 relative">
                  <p
                    className="text-3xl sm:text-4xl text-emerald-700"
                    style={{ fontFamily: 'var(--font-handwriting)' }}
                  >
                  Detail Produk
                  </p>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-forest leading-tight mt-1">
                    {product.nama_produk_standar}
                  </h1>
                  <div className="w-16 h-1 rounded-full bg-lime-brand mt-3 mb-4" />

                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    {product.deskripsi || 'Pilihan alat musik dan suku cadang berkualitas untuk melengkapi perjalanan musikmu.'}
                  </p>

                  <p className="text-2xl sm:text-3xl font-extrabold text-forest mt-4">
                    {formatRupiah(product.harga_jual_standar)}
                  </p>

                  <div className="relative mt-6 flex items-center gap-3">
                    <img
                      src="/catalog/arrow-decor.png"
                      alt=""
                      aria-hidden="true"
                      className="hidden sm:block absolute -left-24 lg:-left-30 -top-48 lg:-top-52 w-28 lg:w-32 h-auto pointer-events-none select-none"
                    />
                    <button
                      type="button"
                      onClick={() => setChatOpen(true)}
                      className="inline-flex items-center gap-4 pl-7 pr-2 h-12 rounded-full bg-forest hover:bg-forest-hover text-white text-xs sm:text-sm font-semibold transition-colors shadow-md cursor-pointer"
                    >
                      <span>Tanya Produk</span>
                      <span className="w-8 h-8 rounded-full bg-lime-brand text-forest flex items-center justify-center">
                        <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 flex items-center justify-center">
                  <div className="relative w-72 sm:w-[370px] xl:w-[410px] aspect-square shrink-0 rounded-full bg-motif-green/80 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none select-none">
                      <img
                        src="/catalog/circle-decor.png"
                        alt=""
                        aria-hidden="true"
                        className="w-full h-full object-contain p-3 opacity-15 mix-blend-multiply"
                      />
                    </div>

                    {imageSrc ? (
                      <img
                        src={imageSrc}
                        alt={product.nama_produk_standar}
                        className="relative z-10 w-[95%] h-[95%] object-contain drop-shadow-[0_18px_24px_rgba(23,59,38,0.18)]"
                      />
                    ) : (
                      <Package className="relative z-10 w-24 h-24 text-forest/35" />
                    )}
                  </div>
                </div>

                <div className="lg:col-span-3 flex flex-col gap-9">
                  {[
                    {
                      num: '01',
                      title: 'Kategori',
                      detail: getCatalogCategoryLabel(product.kategori),
                      offsetClass: 'lg:-ml-14',
                    },
                    {
                      num: '02',
                      title: 'Ketersediaan',
                      detail: availabilityText,
                      offsetClass: 'lg:-ml-5',
                    },
                    {
                      num: '03',
                      title: 'Informasi',
                      detail: `SKU ${product.product_id} · Satuan ${product.satuan}${
                        product.lokasi_rak ? ` · ${product.lokasi_rak}` : ''
                      }`,
                      offsetClass: 'lg:-ml-14',
                    },
                  ].map((spec) => (
                    <div key={spec.num} className={`flex items-start gap-4 ${spec.offsetClass}`}>
                      <span className="w-12 h-12 rounded-full border-2 border-forest/30 bg-white text-forest text-xs font-bold flex items-center justify-center shrink-0">
                        {spec.num}
                      </span>
                      <div>
                        <p
                          className="text-2xl text-forest leading-none"
                          style={{ fontFamily: 'var(--font-handwriting)' }}
                        >
                          {spec.title}
                        </p>
                        <p className="text-xs sm:text-sm text-muted mt-1">{spec.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {related.length > 0 && (
              <section className="relative bg-[#0B0F0E] text-white pt-6 pb-14 mt-auto">
                <div
                  className="absolute -top-10 sm:-top-14 left-0 right-0 h-11 sm:h-15 bg-[#0B0F0E]"
                  style={{ clipPath: 'polygon(0 100%, 100% 0, 100% 100%, 0% 100%)' }}
                  aria-hidden="true"
                />

                <div className="relative z-10 -mt-24 sm:-mt-28 max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 sm:grid-cols-3 gap-8">
                  {related.map((item) => {
                    const relImg = getPublicProductImage(item);
                    return (
                      <Link
                        key={item.product_id}
                        to={`/products/${item.product_id}`}
                        className="group flex flex-col items-center text-center"
                      >
                        <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#F4F6F7] p-5 flex items-center justify-center shadow-[0_12px_30px_rgba(0,0,0,0.28)] group-hover:scale-105 transition-transform">
                          {relImg ? (
                            <img
                              src={relImg}
                              alt={item.nama_produk_standar}
                              className="w-24 h-24 sm:w-32 sm:h-32 object-contain mix-blend-multiply"
                            />
                          ) : (
                            <Package className="w-12 h-12 text-forest/40" />
                          )}
                        </div>
                        <h3 className="text-xs sm:text-sm font-medium text-white/90 mt-4">
                          {item.nama_produk_standar}
                        </h3>
                        <p className="text-sm sm:text-base font-bold text-white mt-1">
                          {formatRupiah(item.harga_jual_standar)}
                        </p>
                        <span className="mt-1.5 inline-flex items-center gap-0.5 text-xs font-medium text-lime-brand group-hover:underline">
                          <span>Lihat Detail</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}
          </main>
        </>
      )}

      <div className="hidden md:block">
        <PublicFooter />
      </div>
      <AsistenChatWidget
        open={chatOpen}
        onOpenChange={setChatOpen}
        product={product}
        hideMobileLauncher
      />
    </div>
  );
}
