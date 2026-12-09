export const STORE_WHATSAPP_NUMBER = '6285159785585';
export const STORE_WHATSAPP_DISPLAY = '0851-5978-5585';
export const STORE_ADDRESS = 'Jl. Permindo No. 36, Padang Barat, Padang, Sumatera Barat';
export const STORE_MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Jl.+Permindo+No.+36,+Padang+Barat,+Padang';

export const CATALOG_ASSETS = {
  logoDark: '/catalog/brand-logo-dark.svg',
  logoLight: '/catalog/brand-logo-light.svg',
  heroOrbit: '/catalog/hero-orbit.svg',
  heroGuitar: '/catalog/hero-guitar-cutout.png',
  heroShoe: '/catalog/hero-shoe-cutout.png',
  heroShadowAmbient: '/catalog/hero-shadow-ambient.svg',
  heroShadowGuitar: '/catalog/hero-shadow-guitar.svg',
  heroShadowShoeSoft: '/catalog/hero-shadow-shoe-soft.svg',
  heroShadowShoeClose: '/catalog/hero-shadow-shoe-close.svg',
  badgeShield: '/catalog/badge-shield.svg',
  badgeLayers: '/catalog/badge-layers.svg',
  orderNode: '/catalog/order-node.svg',
  mapPadangRoads: '/catalog/map-padang-roads.svg',
  mapPin: '/catalog/map-pin.svg',
  detailArcs: '/catalog/detail-arcs.svg',
  detailGoldDisk: '/catalog/detail-gold-disk.svg',
  detailMotif: '/catalog/detail-motif.png',
  detailCtaArrow: '/catalog/detail-cta-arrow.svg',
  detailSpecCircle: '/catalog/detail-spec-circle.svg',
  detailRelatedBackdrop: '/catalog/detail-related-backdrop.svg',
  chatClose: '/catalog/chat-close.svg',
  chatAiIcon: '/catalog/chat-ai-icon.svg',
  chatOnlineDot: '/catalog/chat-online-dot.svg',
};

const INVENTORY_PHOTOS = new Set([
  'PRD-001',
  'PRD-002',
  'PRD-003',
  'PRD-004',
  'PRD-005',
  'PRD-006',
  'PRD-009',
  'PRD-010',
  'PRD-011',
  'PRD-012',
  'PRD-016',
  'PRD-018',
]);

const CATALOG_PHOTOS = new Set(['PRD-001', 'PRD-006', 'PRD-011', 'PRD-017']);

export function getPublicProductImage(product) {
  if (!product) return null;
  if (product.image_url) return product.image_url;
  if (CATALOG_PHOTOS.has(product.product_id)) {
    return `/catalog/${product.product_id}.png`;
  }
  if (INVENTORY_PHOTOS.has(product.product_id)) {
    return `/inventory/${product.product_id}.png`;
  }
  return null;
}

export function getCatalogCategoryLabel(kategori) {
  if (kategori === 'Speaker' || kategori === 'Kabel & Konektor') return 'Audio';
  if (kategori === 'Aksesoris & Part') return 'Aksesoris';
  return kategori;
}

export function getPublicStockLabel(product) {
  const qty = Number(product?.stok_tersedia ?? 0);
  const min = Number(product?.stok_minimum ?? 1);
  if (qty <= 0) {
    return { text: 'Stok habis', tone: 'text-red-600' };
  }
  if (qty <= min) {
    return { text: `Stok menipis (${qty})`, tone: 'text-amber-700' };
  }
  return { text: 'Stok tersedia', tone: 'text-emerald-700' };
}

export function buildProductWhatsAppUrl(product) {
  const name = product?.nama_produk_standar || 'produk di katalog';
  const id = product?.product_id ? ` (${product.product_id})` : '';
  const price = product?.harga_jual_standar
    ? ` dengan harga Rp ${Number(product.harga_jual_standar).toLocaleString('id-ID')}`
    : '';
  const text = `Halo Silungkang Musik, saya ingin menanyakan ketersediaan dan memesan ${name}${id}${price}.`;
  return `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function buildGeneralWhatsAppUrl(message = 'Halo Silungkang Musik, saya ingin bertanya tentang ketersediaan produk di toko.') {
  return `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
