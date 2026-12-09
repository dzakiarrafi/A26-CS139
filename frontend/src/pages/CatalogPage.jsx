import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUpRight,
  Heart,
  Layers,
  Loader2,
  MapPin,
  Package,
  ShieldCheck,
  Star,
} from 'lucide-react';
import AsistenChatWidget from '../components/AsistenChatWidget';
import CatalogProductCard from '../components/CatalogProductCard';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar from '../components/PublicNavbar';
import { extractErrorMessage, formatRupiah, getProducts } from '../services/productsApi';
import {
  STORE_MAPS_URL,
  buildGeneralWhatsAppUrl,
  getPublicProductImage,
} from '../utils/catalogAssets';

const FILTER_CHIPS = [
  { label: 'Semua Produk', value: '' },
  { label: 'Gitar', value: 'Gitar' },
  { label: 'Keyboard', value: 'Keyboard' },
  { label: 'Drum', value: 'Drum' },
  { label: 'Audio', value: 'Audio' },
  { label: 'Aksesoris', value: 'Aksesoris' },
];

const TESTIMONIALS = [
  {
    initials: 'DA',
    name: 'Dewi A.',
    role: 'Pelanggan, Padang Barat',
    quote: 'Butuh perlengkapan mendadak, chat WA langsung dibalas cepat dan barang bisa diambil hari itu juga.',
  },
  {
    initials: 'FH',
    name: 'Fajar H.',
    role: 'Pelanggan tetap',
    quote: 'Stoknya lengkap, dari alat musik sampai perlengkapan pendukung ada. Jadi favorit langganan keluarga kami.',
  },
];

export default function CatalogPage() {
  const catalogReqVersion = useRef(0);
  const hasLoadedCatalog = useRef(false);
  const [featured, setFeatured] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, total_pages: 1 });
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [catalogError, setCatalogError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(8);
  const [chatOpen, setChatOpen] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem('silungkang_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    async function loadFeatured() {
      try {
        const res = await getProducts({ is_featured: true, is_archived: false, limit: 5 });
        if (active) setFeatured(res.data || []);
      } catch {
        if (active) setFeatured([]);
      }
    }
    loadFeatured();
    return () => {
      active = false;
    };
  }, []);

  const fetchCatalog = useCallback(async () => {
    const version = ++catalogReqVersion.current;
    if (!hasLoadedCatalog.current) setLoadingCatalog(true);
    else setLoadingMore(true);
    setCatalogError('');
    try {
      const res = await getProducts({
        kategori: selectedCategory,
        search,
        is_archived: false,
        page: 1,
        limit,
      });
      if (version !== catalogReqVersion.current) return;
      hasLoadedCatalog.current = true;
      setProducts(res.data || []);
      setMeta(res.meta || { total: 0, page: 1, total_pages: 1 });
    } catch (err) {
      if (version !== catalogReqVersion.current) return;
      setCatalogError(extractErrorMessage(err, 'Gagal memuat katalog produk'));
    } finally {
      if (version === catalogReqVersion.current) {
        setLoadingCatalog(false);
        setLoadingMore(false);
      }
    }
  }, [selectedCategory, search, limit]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const toggleFavorite = (productId) => {
    setFavorites((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        localStorage.setItem('silungkang_favorites', JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
  };

  const scrollToCatalog = () => {
    const target = document.getElementById('katalog');
    if (target) {
      const y = target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const hasMore = products.length < (meta.total || 0);

  return (
    <div className="min-h-screen bg-white text-[#182C36]">
      <PublicNavbar
        activeSection="beranda"
        mobileSearch={searchInput}
        onMobileSearchChange={setSearchInput}
        onMobileSearchSubmit={scrollToCatalog}
        onOpenChat={() => setChatOpen(true)}
      />

      <section id="beranda" className="relative overflow-hidden pt-2 pb-6 md:pt-4 md:pb-14">
        <div className="md:hidden px-4 pt-1">
          <div className="relative overflow-hidden rounded-3xl bg-forest text-white px-5 py-5 min-h-[214px] flex items-center shadow-[0_12px_28px_rgba(23,59,38,0.18)]">
            <svg
              viewBox="0 0 220 220"
              preserveAspectRatio="none"
              className="pointer-events-none absolute right-0 inset-y-0 h-full w-64"
              aria-hidden="true"
            >
              <circle cx="164" cy="212" r="108" fill="rgba(255,255,255,0.07)" />
              <path
                d="M86,0 C66,68 78,132 146,174 C98,124 88,66 106,0 Z"
                fill="#A5F951"
              />
            </svg>

            <div className="relative z-10 w-[56%]">
              <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-white/80">
                MUSIK &amp; OLAHRAGA
              </p>
              <h1 className="mt-1.5 text-[24px] leading-[1.12] font-extrabold tracking-tight">
                Dua Passion,
                <span className="block text-lime-brand">Satu Tempat.</span>
              </h1>
              <p className="mt-2 text-[11px] leading-relaxed text-white/80 max-w-[185px]">
                Temukan produk pilihan untuk hobi dan passion-mu.
              </p>
              <button
                type="button"
                onClick={scrollToCatalog}
                className="mt-4 inline-flex items-center gap-2 px-4 h-9 rounded-full bg-lime-brand hover:bg-[#92ea40] text-forest text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                <span>Jelajahi Produk</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pointer-events-none select-none absolute right-0 top-0 bottom-0 w-[54%]">
              <img
                src="/catalog/hero-guitar.png"
                alt="Gitar Akustik"
                className="absolute -right-2 -top-1 w-[205px] h-auto object-contain rotate-[4deg] drop-shadow-md"
              />
              <img
                src="/catalog/hero-drum.png"
                alt="Snare Drum"
                className="relative z-10 ml-auto mt-[114px] mr-2 w-[116px] h-auto object-contain drop-shadow-lg"
              />
            </div>
          </div>

          <div className="mt-3 rounded-2xl bg-white border border-line px-3 py-3 grid grid-cols-2 divide-x divide-line shadow-[0_2px_10px_rgba(23,59,38,0.04)]">
            <div className="flex items-center gap-2.5 pr-2">
              <ShieldCheck className="w-5 h-5 text-forest shrink-0" />
              <div>
                <p className="text-xs font-bold text-[#182C36] leading-tight">100% Original</p>
                <p className="text-[11px] text-muted leading-tight mt-0.5">Produk pilihan</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 pl-3">
              <Layers className="w-5 h-5 text-forest shrink-0" />
              <div>
                <p className="text-xs font-bold text-[#182C36] leading-tight">500+ Pelanggan</p>
                <p className="text-[11px] text-muted leading-tight mt-0.5">Puas berbelanja</p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-6 gap-1.5">
            {[
              { label: 'Gitar', category: 'Gitar', img: '/catalog/PRD-017.png' },
              { label: 'Keyboard', category: 'Keyboard', img: '/inventory/PRD-018.png' },
              { label: 'Drum', category: 'Drum', img: '/catalog/PRD-001.png' },
              { label: 'Audio', category: 'Audio', img: '/inventory/PRD-002.png' },
              { label: 'Aksesoris', category: 'Aksesoris', img: '/catalog/PRD-011.png' },
              { label: 'Semua', category: '', img: null },
            ].map((cat) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.category);
                  setLimit(8);
                  scrollToCatalog();
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center p-2 transition-transform group-active:scale-95 ${
                    cat.img ? 'bg-[#F4F6F7] border border-line/60' : 'bg-[#EBF4EE] text-forest'
                  }`}
                >
                  {cat.img ? (
                    <img
                      src={cat.img}
                      alt={cat.label}
                      className="w-full h-full object-contain mix-blend-multiply"
                    />
                  ) : (
                    <svg viewBox="0 0 24 24" className="w-5 h-5 stroke-current fill-none" strokeWidth="1.9" aria-hidden="true">
                      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
                      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
                      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
                      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
                    </svg>
                  )}
                </span>
                <span className="text-[11px] font-medium text-[#182C36] truncate max-w-full">
                  {cat.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="hidden md:block">
          <div className="relative max-w-7xl mx-auto px-4 sm:px-8 md:min-h-[420px] lg:min-h-[560px] flex flex-col md:flex-row items-center">
            <svg
              viewBox="0 0 1200 560"
              className="hidden md:block absolute inset-0 w-full h-full pointer-events-none z-0"
              aria-hidden="true"
            >
              <defs>
                <filter id="limeGlowSoft" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="10" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="limeTrailMain" x1="12%" y1="85%" x2="86%" y2="28%">
                  <stop offset="0%" stopColor="#A2F950" stopOpacity="0" />
                  <stop offset="22%" stopColor="#A2F950" stopOpacity="0.55" />
                  <stop offset="55%" stopColor="#84F52C" stopOpacity="0.8" />
                  <stop offset="85%" stopColor="#A2F950" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#A2F950" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="limeTrailSub" x1="20%" y1="68%" x2="72%" y2="90%">
                  <stop offset="0%" stopColor="#A2F950" stopOpacity="0" />
                  <stop offset="35%" stopColor="#A2F950" stopOpacity="0.65" />
                  <stop offset="75%" stopColor="#84F52C" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#A2F950" stopOpacity="0" />
                </linearGradient>
              </defs>

              <path
                d="M 110 470 C 170 320, 520 180, 880 185 C 940 186, 910 250, 770 305 C 580 380, 290 480, 145 485 Z"
                fill="none"
                stroke="url(#limeTrailMain)"
                strokeWidth="8"
                filter="url(#limeGlowSoft)"
              />
              <path
                d="M 160 445 C 240 315, 560 200, 860 205"
                fill="none"
                stroke="url(#limeTrailMain)"
                strokeWidth="2.5"
                filter="url(#limeGlowSoft)"
              />

              <path
                d="M 255 470 C 260 540, 490 548, 635 475 C 700 442, 665 380, 565 388"
                fill="none"
                stroke="url(#limeTrailSub)"
                strokeWidth="6"
                filter="url(#limeGlowSoft)"
              />
            </svg>

            <div className="relative w-full md:w-[56%] lg:w-[63%] flex flex-col items-center md:block md:min-h-[410px] lg:min-h-[550px]">
              <div className="relative flex items-center justify-center md:block">
                <img
                  src="/catalog/hero-guitar.png"
                  alt="Gitar Akustik Yamaha F310"
                  className="relative z-10 w-[320px] sm:w-[400px] md:w-[390px] lg:w-[650px] md:ml-10 lg:ml-16 xl:ml-20 lg:-mt-4 h-auto object-contain select-none"
                />

                <img
                  src="/catalog/hero-drum.png"
                  alt="Snare Drum Silungkang Musik"
                  className="hidden sm:block absolute right-2 bottom-2 md:right-0 md:bottom-2 lg:-right-8 lg:bottom-0 z-20 w-48 sm:w-52 md:w-[190px] lg:w-[295px] h-auto object-contain drop-shadow-[0_18px_24px_rgba(23,59,38,0.25)]"
                />
              </div>

              <div className="mt-4 md:mt-0 md:absolute md:left-0 md:bottom-1 lg:bottom-2 z-20 flex flex-col items-start gap-2.5">
                <div className="flex items-stretch gap-2.5 lg:gap-3">
                  <div className="w-[92px] lg:w-[106px] rounded-2xl bg-lime-brand p-2.5 lg:p-3.5 text-forest shadow-sm">
                    <ShieldCheck className="w-4 h-4 lg:w-5 lg:h-5 mb-1.5 lg:mb-2" />
                    <p className="text-lg lg:text-xl font-extrabold leading-none">500+</p>
                    <p className="text-[10px] lg:text-[11px] font-medium mt-1 leading-tight">Pelanggan Puas</p>
                  </div>
                  <div className="w-[92px] lg:w-[106px] rounded-2xl bg-lime-brand p-2.5 lg:p-3.5 text-forest shadow-sm">
                    <Layers className="w-4 h-4 lg:w-5 lg:h-5 mb-1.5 lg:mb-2" />
                    <p className="text-lg lg:text-xl font-extrabold leading-none">100%</p>
                    <p className="text-[10px] lg:text-[11px] font-medium mt-1 leading-tight">Produk Original</p>
                  </div>
                </div>
                <div className="pt-1">
                  <p className="text-sm lg:text-base font-bold text-forest leading-snug">Kualitas Terbaik</p>
                  <p className="text-sm lg:text-base font-bold text-forest leading-snug">
                    untuk Hobi &amp; Passion-
                    <span className="relative inline-block">
                      <span className="relative z-10">mu.</span>
                      <span
                        className="absolute left-0 right-0 bottom-0.5 h-2 rounded-full bg-lime-brand/80 z-0"
                        aria-hidden="true"
                      />
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="relative z-20 w-full md:w-[42%] lg:w-auto md:ml-auto lg:max-w-[430px] mt-8 md:mt-0 text-left md:text-right flex flex-col items-start md:items-end">
              <div className="flex items-center gap-3 mb-3 lg:mb-4">
                <span className="text-[10px] lg:text-[11px] font-semibold tracking-[0.2em] text-muted uppercase">
                  PERLENGKAPAN MUSIK &amp; OLAHRAGA
                </span>
                <span className="h-1 w-8 lg:w-10 rounded-full bg-lime-brand shrink-0" aria-hidden="true" />
              </div>

              <h1 className="text-4xl md:text-[40px] lg:text-[54px] font-extrabold text-forest leading-[1.06] tracking-tight">
                Dua Passion,
                <br />
                Satu Tempat.
              </h1>

              <p className="mt-3 lg:mt-4 text-sm lg:text-base text-muted leading-relaxed max-w-xs lg:max-w-sm">
                Temukan beragam perlengkapan musik dan olahraga berkualitas dalam satu toko.
              </p>

              <div className="mt-6 lg:mt-7 w-full flex justify-start md:justify-end">
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="w-full max-w-[230px] lg:max-w-[270px] inline-flex items-center justify-between pl-6 lg:pl-7 pr-2 lg:pr-2.5 h-12 lg:h-14 rounded-full bg-forest hover:bg-forest-hover text-white text-xs lg:text-sm font-semibold transition-colors shadow-md cursor-pointer"
                >
                  <span>Jelajahi Produk</span>
                  <span className="w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-lime-brand text-forest flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <>
          <section className="md:hidden px-4 pt-1 pb-2">
            <div className="rounded-2xl bg-forest overflow-hidden shadow-[0_6px_18px_rgba(23,59,38,0.08)]">
              <div className="px-4 py-3 text-white flex items-center justify-between gap-3">
                <h2 className="text-base font-bold tracking-tight">Produk Pilihan</h2>
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-white/90 hover:text-lime-brand cursor-pointer"
                >
                  <span>Lihat semua</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#F7F9F7] p-3 flex gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {featured.map((item) => {
                  const imgSrc = getPublicProductImage(item);
                  return (
                    <Link
                      key={item.product_id}
                      to={`/products/${item.product_id}`}
                      className="w-[132px] shrink-0 rounded-xl bg-white p-2 flex flex-col justify-between text-[#182C36]"
                    >
                      <div className="h-24 rounded-lg bg-[#F4F6F7] flex items-center justify-center p-2">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.nama_produk_standar}
                            className="max-h-20 w-auto object-contain mix-blend-multiply"
                          />
                        ) : (
                          <Package className="w-8 h-8 text-muted/50" />
                        )}
                      </div>
                      <div className="mt-2">
                        <p className="text-[11px] font-medium text-[#182C36] truncate">
                          {item.alias_utama_buku || item.nama_produk_standar}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-forest">
                          {formatRupiah(item.harga_jual_standar)}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="hidden md:block py-8 max-w-7xl mx-auto px-4 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-forest">Produk Pilihan</h2>
                <p className="text-xs sm:text-sm text-muted mt-1">
                Koleksi produk unggulan yang paling diminati.
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest border-b border-forest pb-0.5 hover:text-forest-hover cursor-pointer"
              >
                <span>Lihat Semua Produk</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {featured.map((item) => {
                const imgSrc = getPublicProductImage(item);
                const isFav = favorites.includes(item.product_id);
                return (
                  <div
                    key={item.product_id}
                    className="rounded-2xl bg-white border border-line/80 p-3 shadow-[0_6px_20px_rgba(23,59,38,0.05)] hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-1 rounded-full bg-forest text-white text-[10px] font-semibold truncate max-w-[75%]">
                        {item.alias_utama_buku || item.kategori}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(item.product_id)}
                        aria-label="Simpan produk unggulan"
                        className="cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isFav ? 'fill-favorite text-favorite' : 'text-favorite/70'
                          }`}
                        />
                      </button>
                    </div>

                    <Link
                      to={`/products/${item.product_id}`}
                      className="flex-1 flex flex-col justify-between"
                    >
                      <div className="h-28 flex items-center justify-center p-2">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.nama_produk_standar}
                            className="max-h-24 w-auto object-contain"
                          />
                        ) : (
                          <Package className="w-10 h-10 text-muted/50" />
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#182C36] mt-2">
                        {formatRupiah(item.harga_jual_standar)}
                      </p>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      <section id="katalog" className="py-8 md:py-14 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="md:hidden flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-bold text-[#182C36] tracking-tight">Jelajahi Produk</h2>
          <span className="text-xs text-muted whitespace-nowrap">
            {meta.total} produk pilihan
          </span>
        </div>

        <div className="hidden md:block">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase">
            JELAJAHI KOLEKSI
          </p>
          <p
            className="text-2xl sm:text-3xl text-emerald-700 mt-1"
            style={{ fontFamily: 'var(--font-handwriting)' }}
          >
            Pilihan buat kamu
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-[#182C36] mt-1 tracking-tight">
            Alat musik pilihan untuk setiap{' '}
            <span className="border-b-4 border-lime-brand">nada.</span>
          </h2>
          <p className="text-sm text-muted mt-2">
            Temukan instrumen, perlengkapan audio, dan aksesori yang pas untuk kebutuhan musikmu.
          </p>
        </div>

        <div className="mt-3.5 md:mt-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap pb-1 md:pb-0 w-full md:w-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTER_CHIPS.map((chip) => {
              const active = selectedCategory === chip.value;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(chip.value);
                    setLimit(8);
                  }}
                  className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-forest md:bg-[#182C36] text-white'
                      : 'bg-white border border-line text-[#182C36] hover:bg-soft-green'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center justify-end">
            <span className="text-xs text-muted whitespace-nowrap">
              {meta.total} produk pilihan
            </span>
          </div>
        </div>

        <div className="mt-7">
          {loadingCatalog ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-forest" />
              <span className="text-sm">Memuat katalog produk...</span>
            </div>
          ) : catalogError ? (
            <div className="py-14 text-center rounded-3xl bg-soft-green">
              <p className="text-sm text-red-600 font-medium">{catalogError}</p>
              <button
                type="button"
                onClick={fetchCatalog}
                className="mt-3 px-4 py-2 rounded-full bg-forest text-white text-xs font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="py-16 text-center rounded-3xl bg-soft-green">
              <Package className="w-8 h-8 mx-auto text-muted/60" />
              <p className="text-sm font-semibold text-forest mt-2">
                Produk tidak ditemukan
              </p>
              <p className="text-xs text-muted mt-1">
                Coba ubah kata kunci atau pilih kategori lain.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              {products.map((product) => (
                <CatalogProductCard
                  key={product.product_id}
                  product={product}
                  isFavorite={favorites.includes(product.product_id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          )}
        </div>

        {hasMore && !loadingCatalog && (
          <div className="mt-7 sm:mt-10 flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => setLimit((prev) => prev + 8)}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 h-11 rounded-full bg-forest hover:bg-forest-hover text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{loadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}</span>
              {loadingMore ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </section>

      <section id="cara-pesan" className="bg-[#F6FAF6] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase mb-3">
              CARA PESAN
            </p>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-forest leading-tight tracking-tight">
              Pilih. Pesan.
              <br />
              Beres.
            </h2>
            <p className="mt-4 text-sm text-muted leading-relaxed max-w-sm">
              Belanja jadi lebih mudah. Cari produk yang kamu suka, lalu pesan langsung lewat WhatsApp tanpa harus bikin akun.
            </p>
          </div>

          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase mb-6">
              3 LANGKAH PRAKTIS
            </p>
            <div className="flex flex-col gap-6">
              {[
                {
                  num: '01',
                  title: 'Pilih produk',
                  desc: 'Lihat katalog, cek ketersediaan stok aktual, lalu pilih produk yang paling sesuai kebutuhanmu.',
                },
                {
                  num: '02',
                  title: 'Klik tombol Pesan',
                  desc: 'WhatsApp akan terbuka dengan nama produk dan harganya yang sudah terisi otomatis.',
                },
                {
                  num: '03',
                  title: 'Konfirmasi & ambil',
                  desc: 'Konfirmasi stok dan pembayaran (tunai atau transfer). Pesanan bisa diambil langsung di toko Padang.',
                },
              ].map((step) => (
                <div key={step.num} className="flex items-start gap-6 sm:gap-8">
                  <span className="text-2xl sm:text-3xl font-extrabold text-forest shrink-0 w-10 tabular-nums leading-none pt-0.5">
                    {step.num}
                  </span>
                  <div className="pb-6 border-b border-line/70 flex-1">
                    <h3 className="text-base font-bold text-[#182C36]">{step.title}</h3>
                    <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="testimoni" className="py-16 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase mb-2">
              CERITA PELANGGAN
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#182C36] leading-tight tracking-tight">
              Mereka yang sudah
              <br className="sm:hidden" />{' '}
              berbelanja.
            </h2>
          </div>
          <p className="text-xs text-muted">
            Kesan pelanggan saat memilih perlengkapan musik di Silungkang Musik.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 rounded-3xl bg-forest text-white p-7 sm:p-9 flex flex-col justify-between min-h-[260px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1 text-lime-brand">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star key={idx} className="w-4 h-4 fill-lime-brand" />
                ))}
              </div>
              <span className="text-[10px] tracking-[0.18em] text-white/60 uppercase">
                CERITA PILIHAN
              </span>
            </div>

            <blockquote className="text-lg sm:text-xl font-medium leading-relaxed my-6">
              &ldquo;Belanja gitar akustik di sini, harga masuk akal dan pelayanannya ramah banget, kayak beli ke saudara sendiri.&rdquo;
            </blockquote>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-lime-brand text-forest text-xs font-bold flex items-center justify-center">
                  RS
                </span>
                <div>
                  <p className="text-sm font-semibold">Rian S.</p>
                  <p className="text-xs text-white/65">Pelanggan, Padang</p>
                </div>
              </div>
              <span className="text-3xl font-serif text-white/25" aria-hidden="true">
                &rdquo;
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between divide-y divide-line">
            {TESTIMONIALS.map((item) => (
              <div key={item.name} className="py-5 first:pt-1 last:pb-1">
                <div className="flex items-center gap-1 text-lime-brand mb-2.5">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-lime-brand" />
                  ))}
                </div>
                <p className="text-sm text-[#182C36] leading-relaxed">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <div className="flex items-center gap-3 mt-3.5">
                  <span className="w-8 h-8 rounded-full bg-soft-green text-forest text-xs font-bold flex items-center justify-center">
                    {item.initials}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#182C36]">{item.name}</p>
                    <p className="text-[11px] text-muted">{item.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="tentang-kami" className="bg-[#F6FAF6] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase mb-3">
                SEKILAS TENTANG KAMI
              </p>
              <h2 className="text-3xl sm:text-5xl font-extrabold text-forest leading-tight tracking-tight">
                Hobi punya
                <br />
                tempat bertumbuh.
              </h2>
            </div>

            <div className="lg:col-span-5">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-muted uppercase text-right mb-2">
                SILUNGKANG MUSIK / PADANG
              </p>
              <div className="rounded-2xl bg-white border border-line overflow-hidden shadow-xs">
                <div className="relative h-36 bg-[#DFEED6]/55 overflow-hidden">
                  <img
                    src="/catalog/map-padang.png"
                    alt="Peta lokasi Silungkang Musik Padang"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white text-[10px] font-semibold tracking-wider text-forest shadow-xs">
                    LOKASI · PADANG BARAT
                  </span>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex items-center gap-1.5">
                      <span className="w-9 h-9 rounded-full bg-forest text-lime-brand flex items-center justify-center shadow-md">
                        <MapPin className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-medium text-forest bg-white/85 px-2 py-0.5 rounded-md">
                        Jl. Permindo
                      </span>
                    </div>
                  </div>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-forest">Silungkang Music</p>
                    <p className="text-xs text-muted">Jl. Permindo No.36, Padang Barat, Padang</p>
                  </div>
                  <a
                    href={STORE_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-forest hover:bg-forest-hover text-white text-xs font-semibold shrink-0"
                  >
                    <span>Lihat Maps</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                num: '01',
                title: 'Pilih yang pas',
                desc: 'Jelajahi gitar, drum, keyboard, audio, dan suku cadang pilihan.',
              },
              {
                num: '02',
                title: 'Tanya langsung',
                desc: 'Perlu info produk atau stok? Kami siap membantu lewat WhatsApp.',
              },
              {
                num: '03',
                title: 'Datang & temukan',
                desc: 'Temukan pilihan perlengkapan musik di toko kami di Padang.',
              },
            ].map((item) => (
              <div key={item.num} className="flex items-start gap-4">
                <span className="w-10 h-10 rounded-full bg-motif-green text-forest text-xs font-bold flex items-center justify-center shrink-0">
                  {item.num}
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#182C36]">{item.title}</h3>
                  <p className="text-xs text-muted mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-2xl bg-forest text-white px-6 py-5 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <p className="text-base font-bold">Mampir ke toko?</p>
              <p className="text-xs text-white/70 mt-0.5">Padang, Sumatera Barat</p>
            </div>

            <div className="lg:border-l lg:border-white/20 lg:pl-6">
              <p className="text-[10px] tracking-[0.18em] text-white/60 uppercase">
                JAM KUNJUNGAN
              </p>
              <p className="text-xs sm:text-sm text-white/95 mt-1">
                Sen–Jum 09.00–20.00 · Sabtu 09.00–21.00 · Minggu 10.00–18.00
              </p>
            </div>

            <a
              href={buildGeneralWhatsAppUrl('Halo Silungkang Musik, saya ingin mengunjungi toko dan menanyakan stok produk.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full lg:w-auto px-5 h-11 rounded-full bg-lime-brand hover:bg-[#92ea40] text-forest text-xs font-bold transition-colors shrink-0"
            >
              <span>Hubungi Toko</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      <PublicFooter />
      <AsistenChatWidget
        open={chatOpen}
        onOpenChange={setChatOpen}
        hideMobileLauncher
      />
    </div>
  );
}
