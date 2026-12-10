import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Heart, Loader2, Package, Search, X } from 'lucide-react';
import AsistenChatWidget from '../components/AsistenChatWidget';
import CatalogHero from '../components/CatalogHero';
import CatalogInfoSections from '../components/CatalogInfoSections';
import CatalogProductCard from '../components/CatalogProductCard';
import CatalogProductModal from '../components/CatalogProductModal';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar from '../components/PublicNavbar';
import { extractErrorMessage, formatRupiah, getProducts } from '../services/productsApi';
import { getPublicStoreSettings } from '../services/settingsApi';
import { getPublicProductImage } from '../utils/catalogAssets';
import './catalog.css';

const FILTER_CHIPS = [
  { label: 'Semua Produk', value: '' },
  { label: 'Gitar', value: 'Gitar' },
  { label: 'Keyboard', value: 'Keyboard' },
  { label: 'Drum', value: 'Drum' },
  { label: 'Audio', value: 'Audio' },
  { label: 'Aksesoris', value: 'Aksesoris' },
];

export default function CatalogPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const productMatchEn = useMatch('/products/:product_id');
  const productMatchId = useMatch('/produk/:product_id');
  const activeProductId = productMatchEn?.params.product_id || productMatchId?.params.product_id || null;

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
  const [chatProduct, setChatProduct] = useState(null);
  const [storeSettings, setStoreSettings] = useState(null);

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

  useEffect(() => {
    let active = true;
    async function loadStoreSettings() {
      try {
        const res = await getPublicStoreSettings();
        if (active && res?.data) setStoreSettings(res.data);
      } catch {
        // Safe fallback to static store defaults.
      }
    }
    loadStoreSettings();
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
      const y = target.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const openProduct = (product) => {
    const returnTo = location.state?.returnTo
      || `${location.pathname}${location.search}${location.hash}`;
    navigate(`/products/${product.product_id}`, {
      state: { returnTo, productPreview: product },
    });
  };

  const closeProduct = () => {
    const target = location.state?.returnTo;
    const fallback = target && !target.startsWith('/products/') && !target.startsWith('/produk/')
      ? target
      : '/';
    navigate(fallback, {
      replace: true,
      state: { preserveScroll: true },
    });
  };

  const initialModalProduct = activeProductId
    ? (
      location.state?.productPreview?.product_id === activeProductId
        ? location.state.productPreview
        : products.find((item) => item.product_id === activeProductId)
          || featured.find((item) => item.product_id === activeProductId)
          || null
    )
    : null;

  const activeChatProduct = activeProductId
    ? (initialModalProduct || chatProduct)
    : null;

  const hasMore = products.length < (meta.total || 0);

  return (
    <div
      className={`public-catalog ${activeProductId ? 'has-product-popup' : ''}`}
      id="beranda"
    >
      <a className="catalog-skip" href="#katalog">
        Lewati ke katalog
      </a>

      <PublicNavbar
        mobileSearch={searchInput}
        onMobileSearchChange={(val) => {
          setSearchInput(val);
          setLimit(8);
        }}
        onMobileSearchSubmit={scrollToCatalog}
        onOpenChat={() => {
          setChatProduct(initialModalProduct);
          setChatOpen(true);
        }}
      />

      <main>
        <CatalogHero
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
            setLimit(8);
            scrollToCatalog();
          }}
          onScrollToCatalog={scrollToCatalog}
          storeSettings={storeSettings}
        />

        {featured.length > 0 && (
          <>
            {/* Mobile Produk Pilihan (Fatur exact Tailwind UI) */}
            <section className="md:hidden px-4 pt-1 pb-2" aria-label="Produk Pilihan">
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
                      <button
                        key={item.product_id}
                        type="button"
                        onClick={() => openProduct(item)}
                        className="w-[132px] shrink-0 rounded-xl bg-white p-2 flex flex-col justify-between text-[#182C36] text-left cursor-pointer"
                      >
                        <div className="w-full h-24 rounded-lg bg-[#F4F6F7] flex items-center justify-center p-2">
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
                        <div className="mt-2 w-full">
                          <p className="text-[11px] font-medium text-[#182C36] truncate">
                            {item.alias_utama_buku || item.nama_produk_standar}
                          </p>
                          <p className="mt-0.5 text-xs font-bold text-forest">
                            {formatRupiah(item.harga_jual_standar)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Desktop Produk Pilihan (Azis exact Figma UI) */}
            <section className="hidden md:block catalog-featured" aria-labelledby="featured-title">
              <div className="featured-heading">
                <div>
                  <h2 id="featured-title">Produk Pilihan</h2>
                  <p>Koleksi produk unggulan yang paling diminati.</p>
                </div>
                <Link to="/#katalog" onClick={(e) => { e.preventDefault(); scrollToCatalog(); }}>
                  Lihat Semua Produk
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>

              <div
                className="featured-grid"
                style={{ '--featured-count': Math.max(1, Math.min(5, featured.length)) }}
              >
                {featured.map((item) => {
                  const imgSrc = getPublicProductImage(item);
                  const isFav = favorites.includes(item.product_id);
                  return (
                    <article className="featured-card" key={item.product_id}>
                      <button
                        type="button"
                        onClick={() => openProduct(item)}
                        aria-label={`Lihat ${item.nama_produk_standar}`}
                      >
                        <div className="featured-card-media">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={item.nama_produk_standar}
                              className="catalog-product-image"
                            />
                          ) : (
                            <div className="catalog-product-fallback">
                              <Package size={36} strokeWidth={1.6} />
                            </div>
                          )}
                        </div>
                        <span className="featured-tag">
                          {item.alias_utama_buku || item.nama_produk_standar}
                        </span>
                        <strong>{formatRupiah(item.harga_jual_standar)}</strong>
                      </button>

                      <button
                        type="button"
                        className={`catalog-heart ${isFav ? 'is-saved' : ''}`}
                        aria-label={`${isFav ? 'Hapus' : 'Simpan'} ${item.nama_produk_standar} ${isFav ? 'dari' : 'ke'} favorit`}
                        aria-pressed={isFav}
                        onClick={() => toggleFavorite(item.product_id)}
                      >
                        <Heart
                          size={18}
                          fill={isFav ? 'currentColor' : 'none'}
                          strokeWidth={2}
                        />
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        <section id="katalog" aria-labelledby="collection-title">
          {/* Mobile Katalog (Fatur exact Tailwind UI) */}
          <div className="md:hidden py-8 px-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-bold text-[#182C36] tracking-tight">Jelajahi Produk</h2>
              <span className="text-xs text-muted whitespace-nowrap">
                {meta.total} produk pilihan
              </span>
            </div>

            <div className="mt-3.5 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                        ? 'bg-forest text-white'
                        : 'bg-white border border-line text-[#182C36] hover:bg-soft-green'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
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
                <div className="grid grid-cols-2 gap-3">
                  {products.map((product) => (
                    <CatalogProductCard
                      key={product.product_id}
                      variant="mobile"
                      product={product}
                      isFavorite={favorites.includes(product.product_id)}
                      onToggleFavorite={toggleFavorite}
                      onOpenProduct={openProduct}
                    />
                  ))}
                </div>
              )}
            </div>

            {hasMore && !loadingCatalog && !catalogError && (
              <div className="mt-7 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => setLimit((prev) => prev + 8)}
                  className="inline-flex items-center justify-center gap-2 w-full px-6 h-11 rounded-full bg-forest hover:bg-forest-hover text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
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
          </div>

          {/* Desktop Katalog (Azis exact Figma UI + Search input) */}
          <div className="hidden md:block catalog-collection catalog-container">
            <p className="collection-eyebrow">JELAJAHI KOLEKSI</p>
            <p className="handwritten">Pilihan buat kamu</p>
            <h2 id="collection-title">
              Alat musik pilihan untuk setiap <span>nada.</span>
            </h2>
            <p className="collection-description">
              Temukan instrumen, perlengkapan audio, dan aksesori yang pas untuk kebutuhan musikmu.
            </p>

            <div className="catalog-filter-row">
              <div className="catalog-filters" role="group" aria-label="Filter kategori">
                {FILTER_CHIPS.map((chip) => {
                  const isActive = selectedCategory === chip.value;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      className={isActive ? 'is-active' : ''}
                      aria-pressed={isActive}
                      onClick={() => {
                        setSelectedCategory(chip.value);
                        setLimit(8);
                      }}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="catalog-filter-tools">
                <div className="catalog-search-box catalog-search-desktop">
                  <Search size={16} className="catalog-search-icon" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(event) => {
                      setSearchInput(event.target.value);
                      setLimit(8);
                    }}
                    placeholder="Cari produk atau merek..."
                    aria-label="Cari produk di katalog"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setLimit(8);
                      }}
                      className="catalog-search-clear"
                      aria-label="Hapus pencarian"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <p className="catalog-count" role="status">
                  {meta.total} produk pilihan
                </p>
              </div>
            </div>

            {loadingCatalog ? (
              <div className="catalog-state-box">
                <Loader2 size={26} className="animate-spin" />
                <strong>Memuat katalog produk...</strong>
              </div>
            ) : catalogError ? (
              <div className="catalog-state-box">
                <strong>{catalogError}</strong>
                <button
                  type="button"
                  onClick={fetchCatalog}
                  className="catalog-state-retry"
                >
                  Coba Lagi
                </button>
              </div>
            ) : products.length === 0 ? (
              <div className="catalog-state-box">
                <Package size={32} />
                <strong>Produk tidak ditemukan</strong>
                <p>Coba ubah kata kunci pencarian atau pilih kategori lain.</p>
              </div>
            ) : (
              <div className="catalog-product-grid">
                {products.map((product) => (
                  <CatalogProductCard
                    key={product.product_id}
                    variant="desktop"
                    product={product}
                    isFavorite={favorites.includes(product.product_id)}
                    onToggleFavorite={toggleFavorite}
                    onOpenProduct={openProduct}
                  />
                ))}
              </div>
            )}

            {hasMore && !loadingCatalog && !catalogError && (
              <div className="catalog-load-more-wrap">
                <button
                  type="button"
                  className="catalog-load-more"
                  disabled={loadingMore}
                  onClick={() => setLimit((prev) => prev + 8)}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Memuat...</span>
                    </>
                  ) : (
                    'Muat lebih banyak +'
                  )}
                </button>
              </div>
            )}
          </div>
        </section>

        <CatalogInfoSections
          onScrollToCatalog={scrollToCatalog}
          storeSettings={storeSettings}
        />
      </main>

      <PublicFooter storeSettings={storeSettings} />

      <AsistenChatWidget
        open={chatOpen}
        onOpenChange={setChatOpen}
        product={activeChatProduct}
        hideMobileLauncher
        storeSettings={storeSettings}
      />

      {activeProductId && (
        <CatalogProductModal
          productId={activeProductId}
          initialProduct={initialModalProduct}
          onClose={closeProduct}
          onSelectProduct={openProduct}
          onOpenChat={(loadedProduct) => {
            setChatProduct(loadedProduct);
            setChatOpen(true);
          }}
          storeSettings={storeSettings}
        />
      )}
    </div>
  );
}
