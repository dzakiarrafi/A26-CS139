export const STORE_WHATSAPP_NUMBER = '6285159785585';
export const STORE_WHATSAPP_DISPLAY = '0851-5978-5585';
export const STORE_ADDRESS = 'Jl. Permindo No. 36, Padang Barat, Padang, Sumatera Barat';
export const STORE_MAPS_URL = 'https://www.google.com/maps/place/Silungkang+Music/@-0.9473919,100.3595206,19z/data=!3m1!4b1!4m6!3m5!1s0x2fd4b9483966da13:0x9fb5ac3653978096!8m2!3d-0.9473919!4d100.3595206!16s%2Fg%2F1hd_bgw6c';

export const CATALOG_ASSETS = {
  logoDark: '/catalog/brand-logo-dark.svg',
  logoLight: '/catalog/brand-logo-light.svg',
  heroOrbit: '/catalog/hero-orbit.svg',
  heroGuitar: '/catalog/hero-guitar-cutout.png',
  heroDrum: '/catalog/hero-drum.png',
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

export function normalizeWhatsAppNumber(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return STORE_WHATSAPP_NUMBER;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildGoogleMapsUrl(address) {
  const cleanAddress = String(address || '').trim();
  if (!cleanAddress || /permindo/i.test(cleanAddress)) return STORE_MAPS_URL;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanAddress)}`;
}

export function buildGoogleMapsEmbedUrl(address, storeName = '') {
  const cleanAddress = String(address || '').trim();
  if (!cleanAddress || /permindo/i.test(cleanAddress)) {
    return 'https://maps.google.com/maps?q=Silungkang+Music,+Jl.+Permindo+No.36,+Padang&t=&z=17&ie=UTF8&iwloc=&output=embed';
  }
  const query = storeName?.trim() ? `${storeName.trim()}, ${cleanAddress}` : cleanAddress;
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
}

export function buildProductWhatsAppUrl(product, storeSettings = null) {
  const name = product?.nama_produk_standar || 'produk di katalog';
  const id = product?.product_id ? ` (${product.product_id})` : '';
  const price = product?.harga_jual_standar
    ? ` dengan harga Rp ${Number(product.harga_jual_standar).toLocaleString('id-ID')}`
    : '';
  const storeName = storeSettings?.store_name?.trim() || 'Silungkang Musik';
  const waNumber = normalizeWhatsAppNumber(storeSettings?.whatsapp_number);
  const text = `Halo ${storeName}, saya ingin menanyakan ketersediaan dan memesan ${name}${id}${price}.`;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}

export function buildGeneralWhatsAppUrl(message, storeSettings = null) {
  const storeName = storeSettings?.store_name?.trim() || 'Silungkang Musik';
  const waNumber = normalizeWhatsAppNumber(storeSettings?.whatsapp_number);
  const body = message || `Halo ${storeName}, saya ingin bertanya tentang ketersediaan produk di toko.`;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(body)}`;
}
