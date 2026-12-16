import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Loader2, MessageCircle, Package, X } from 'lucide-react';
import MobileProductDetail from './MobileProductDetail';
import {
  extractErrorMessage,
  formatRupiah,
  getProductById,
  getProducts,
} from '../services/productsApi';
import {
  CATALOG_ASSETS,
  buildProductWhatsAppUrl,
  getCatalogCategoryLabel,
  getPublicProductImage,
} from '../utils/catalogAssets';

function DesktopProductModal({
  productId,
  product,
  related,
  loading,
  error,
  onClose,
  onSelectProduct,
  onOpenChat,
  storeSettings = null,
}) {
  const dialogRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const closeButtonRef = useRef(null);
  const closingRef = useRef(false);
  const mountedRef = useRef(false);
  const previousProductIdRef = useRef(productId);

  const requestClose = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    const element = dialogRef.current;
    const shell = element?.parentElement?.closest('.public-catalog');
    shell?.classList.add('is-closing-product-popup');

    if (element && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        await element.animate(
          [
            { opacity: 1, transform: 'translateY(0)' },
            { opacity: 0, transform: 'translateY(28px)' },
          ],
          { duration: 240, easing: 'cubic-bezier(.55, 0, 1, .45)', fill: 'forwards' },
        ).finished;
      } catch {
        // Unmount cancels transition cleanly.
      }
    }

    if (mountedRef.current) onClose();
  }, [onClose]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    const element = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const shell = element.parentElement.closest('.public-catalog');
    const background = [...shell.children].filter((node) => (
      node.matches('.catalog-header-wrap, main, footer')
    ));

    background.forEach((node) => {
      node.inert = true;
    });
    document.body.style.overflow = 'hidden';
    element.show();
    closeButtonRef.current?.focus({ preventScroll: true });

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.animate(
        [
          { opacity: 0, transform: 'translateY(32px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' },
      );
    }

    return () => {
      mountedRef.current = false;
      element.getAnimations().forEach((animation) => animation.cancel());
      if (element.open) element.close();
      shell.classList.remove('is-closing-product-popup');
      background.forEach((node) => {
        node.inert = false;
      });
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [requestClose]);

  useEffect(() => {
    scrollAreaRef.current?.scrollTo(0, 0);
    if (previousProductIdRef.current !== productId) {
      previousProductIdRef.current = productId;
      dialogRef.current?.querySelector('h1')?.focus({ preventScroll: true });
      if (
        scrollAreaRef.current
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        scrollAreaRef.current.animate(
          [{ opacity: 0.35 }, { opacity: 1 }],
          { duration: 180 },
        );
      }
    }
  }, [productId]);

  const imageSrc = getPublicProductImage(product);
  const availabilityText = product
    ? product.stok_tersedia > 0
      ? `Tersedia · ${product.stok_tersedia} ${product.satuan || 'unit'}`
      : 'Stok habis · Konfirmasi ke toko'
    : '';
  const specs = product
    ? [
      ['Kategori', getCatalogCategoryLabel(product.kategori) || product.kategori],
      ['Ketersediaan', availabilityText],
      ['Lokasi Rak', product.lokasi_rak || 'Konfirmasi langsung ke toko'],
    ]
    : [];
  const desktopRelated = related.slice(0, 3);

  return (
    <>
      <button
        ref={closeButtonRef}
        type="button"
        className="product-popup-close"
        onClick={requestClose}
        aria-label="Tutup detail produk"
      >
        <X size={22} />
      </button>

      <dialog
        ref={dialogRef}
        className="catalog-product-modal public-catalog"
        aria-labelledby="product-popup-title"
      >
        <div className="product-popup-scroll" ref={scrollAreaRef}>
          <div className="popup-figma-detail">
            <img
              className="detail-arcs"
              src={CATALOG_ASSETS.detailArcs}
              alt=""
            />

            {loading ? (
              <div className="catalog-state-box" style={{ margin: '96px auto', maxWidth: 420 }}>
                <Loader2 size={28} className="animate-spin" />
                <strong>Memuat detail produk...</strong>
              </div>
            ) : error || !product ? (
              <div className="catalog-state-box" style={{ margin: '96px auto', maxWidth: 480 }}>
                <Package size={36} />
                <h1 id="product-popup-title" tabIndex={-1} style={{ fontSize: 22 }}>
                  Produk tidak ditemukan
                </h1>
                <p>{error || 'Pilih produk lain dari koleksi kami.'}</p>
                <button
                  type="button"
                  className="catalog-state-retry"
                  onClick={requestClose}
                >
                  Kembali ke Katalog
                </button>
              </div>
            ) : (
              <>
                <section className="detail-main">
                  <div className="detail-copy">
                    <p className="handwritten">Detail Produk</p>
                    <h1 id="product-popup-title" tabIndex={-1}>
                      {product.nama_produk_standar}
                    </h1>
                    <span className="detail-underline" />
                    <p className="detail-description">
                      {product.deskripsi
                        || 'Pilihan alat musik dan perlengkapan berkualitas untuk melengkapi perjalanan musikmu.'}
                    </p>
                    <p className="detail-price">
                      {product.harga_jual_standar
                        ? formatRupiah(product.harga_jual_standar)
                        : 'Tanya harga'}
                    </p>

                    <div className="detail-cta">
                      <img
                        className="detail-cta-arrow"
                        src={CATALOG_ASSETS.detailCtaArrow}
                        alt=""
                      />
                      <a
                        href={buildProductWhatsAppUrl(product, storeSettings)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="catalog-cta"
                      >
                        Tanya Produk
                        <span aria-hidden="true">
                          <ArrowUpRight size={17} />
                        </span>
                      </a>

                      {onOpenChat && (
                        <button
                          type="button"
                          onClick={() => onOpenChat(product)}
                          aria-label={`Tanya Asisten AI tentang ${product.nama_produk_standar}`}
                          className="detail-ai-cta"
                        >
                          <MessageCircle size={16} aria-hidden="true" />
                          <span>Tanya Asisten AI</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="detail-product-art">
                    <img
                      className="detail-disk"
                      src={CATALOG_ASSETS.detailGoldDisk}
                      alt=""
                    />
                    <img
                      className="detail-motif"
                      src={CATALOG_ASSETS.detailMotif}
                      alt=""
                    />
                    {imageSrc ? (
                      <img
                        src={imageSrc}
                        alt={product.nama_produk_standar}
                        className="catalog-product-image"
                      />
                    ) : (
                      <div className="catalog-product-fallback">
                        <Package size={64} strokeWidth={1.5} />
                        <span>{product.product_id}</span>
                      </div>
                    )}
                  </div>

                  <dl className="detail-specs">
                    {specs.map(([title, description], index) => (
                      <div key={title}>
                        <span style={{ backgroundImage: `url(${CATALOG_ASSETS.detailSpecCircle})` }}>
                          0{index + 1}
                        </span>
                        <div>
                          <dt>{title}</dt>
                          <dd>{description}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  <p
                    className="detail-vertical"
                    style={{ '--label-length': Math.max(8, product.nama_produk_standar.length) }}
                    aria-hidden="true"
                  >
                    {product.nama_produk_standar}
                  </p>
                </section>

                {desktopRelated.length > 0 && (
                  <section className="detail-related" aria-label="Produk lainnya">
                    <div className="related-grid">
                      {desktopRelated.map((item) => {
                        const relImg = getPublicProductImage(item);
                        return (
                          <article key={item.product_id}>
                            <button
                              type="button"
                              onClick={() => onSelectProduct(item)}
                              className="related-art"
                              aria-label={`Lihat ${item.nama_produk_standar}`}
                            >
                              <img
                                className="related-circle"
                                src={CATALOG_ASSETS.detailRelatedBackdrop}
                                alt=""
                              />
                              {relImg ? (
                                <img
                                  src={relImg}
                                  alt={item.nama_produk_standar}
                                  className="catalog-product-image"
                                />
                              ) : (
                                <Package
                                  size={48}
                                  color="#173b26"
                                  style={{ position: 'relative', zIndex: 1 }}
                                />
                              )}
                            </button>
                            <h2>{item.nama_produk_standar}</h2>
                            <strong>{formatRupiah(item.harga_jual_standar)}</strong>
                            <button
                              type="button"
                              className="related-link"
                              onClick={() => onSelectProduct(item)}
                            >
                              Lihat Detail ›
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

export default function CatalogProductModal({
  productId,
  initialProduct = null,
  onClose,
  onSelectProduct,
  onOpenChat,
  storeSettings = null,
}) {
  const [isDesktop, setIsDesktop] = useState(() => (
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  ));
  const [product, setProduct] = useState(initialProduct);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(!initialProduct);
  const [error, setError] = useState('');

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = (event) => setIsDesktop(event.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    let active = true;
    setError('');
    if (initialProduct && initialProduct.product_id === productId) {
      setProduct(initialProduct);
      setLoading(false);
    } else {
      setProduct(null);
      setLoading(true);
    }

    async function loadDetail() {
      try {
        const [detailRes, listRes] = await Promise.all([
          getProductById(productId),
          getProducts({ is_archived: false, limit: 12 }),
        ]);
        if (!active) return;
        const fetchedProduct = detailRes.data;
        setProduct(fetchedProduct);
        const candidates = (listRes.data || []).filter(
          (item) => item.product_id !== productId,
        );
        const sameCategory = candidates.filter(
          (item) => item.kategori === fetchedProduct?.kategori,
        );
        const others = candidates.filter(
          (item) => item.kategori !== fetchedProduct?.kategori,
        );
        setRelated([...sameCategory, ...others].slice(0, 4));
      } catch (err) {
        if (!active) return;
        setError(extractErrorMessage(err, 'Produk tidak ditemukan'));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
    };
  }, [productId, initialProduct]);

  if (!isDesktop) {
    return (
      <MobileProductDetail
        product={product}
        related={related}
        loading={loading}
        error={error}
        onClose={onClose}
        onSelectProduct={onSelectProduct}
        onOpenChat={onOpenChat}
        storeSettings={storeSettings}
      />
    );
  }

  return (
    <DesktopProductModal
      productId={productId}
      product={product}
      related={related}
      loading={loading}
      error={error}
      onClose={onClose}
      onSelectProduct={onSelectProduct}
      onOpenChat={onOpenChat}
      storeSettings={storeSettings}
    />
  );
}
