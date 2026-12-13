import { ArrowUpRight, Layers, ShieldCheck } from 'lucide-react';
import { CATALOG_ASSETS } from '../utils/catalogAssets';

const MOBILE_CATEGORIES = [
  { label: 'Gitar', category: 'Gitar', img: '/catalog/PRD-017.png' },
  { label: 'Keyboard', category: 'Keyboard', img: '/inventory/PRD-018.png' },
  { label: 'Drum', category: 'Drum', img: '/catalog/PRD-001.png' },
  { label: 'Audio', category: 'Audio', img: '/inventory/PRD-002.png' },
  { label: 'Aksesoris', category: 'Aksesoris', img: '/catalog/PRD-011.png' },
  { label: 'Semua', category: '', img: null },
];

export default function CatalogHero({
  onSelectCategory,
  onScrollToCatalog,
  storeSettings = null,
}) {
  return (
    <>
      {/* Mobile Hero (Fatur exact Tailwind UI) */}
      <div className="md:hidden pt-2 pb-6 px-4">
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
              onClick={onScrollToCatalog}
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

        <div className="mt-4 grid grid-cols-6 gap-1">
          {MOBILE_CATEGORIES.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => onSelectCategory(cat.category)}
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
              <span className="text-[10px] font-medium text-[#182C36] tracking-tight whitespace-nowrap">
                {cat.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Hero (Azis exact Figma UI) */}
      <section className="hidden md:block catalog-hero" aria-labelledby="hero-title">
        <div className="hero-art" aria-hidden="true">
          <img className="hero-orbit" src={CATALOG_ASSETS.heroOrbit} alt="" />
          <img className="hero-shadow hero-shadow-one" src={CATALOG_ASSETS.heroShadowAmbient} alt="" />
          <img className="hero-shadow hero-shadow-two" src={CATALOG_ASSETS.heroShadowGuitar} alt="" />
          <img className="hero-shadow hero-shadow-three" src={CATALOG_ASSETS.heroShadowShoeSoft} alt="" />
          <img className="hero-shadow hero-shadow-four" src={CATALOG_ASSETS.heroShadowShoeClose} alt="" />
          <img className="hero-guitar" src={CATALOG_ASSETS.heroGuitar} alt="" />
          <img className="hero-drum" src={CATALOG_ASSETS.heroDrum} alt="" />
        </div>

        <div className="hero-copy">
          <p className="hero-eyebrow">PERLENGKAPAN MUSIK &amp; OLAHRAGA</p>
          <h1 id="hero-title">
            Dua Passion,
            <br />
            Satu Tempat.
          </h1>
          <p className="hero-description">
            {storeSettings?.store_description?.trim() ? (
              storeSettings.store_description.trim()
            ) : (
              <>
                Temukan beragam perlengkapan musik
                <br className="desktop-break" />
                {' '}dan olahraga berkualitas dalam satu toko.
              </>
            )}
          </p>
          <button
            type="button"
            className="catalog-cta"
            onClick={onScrollToCatalog}
          >
            Jelajahi Produk
            <span aria-hidden="true">
              <ArrowUpRight size={20} />
            </span>
          </button>
        </div>

        <div className="hero-proof">
          <div className="hero-badges">
            <div>
              <img src={CATALOG_ASSETS.badgeShield} alt="" />
              <strong>500+</strong>
              <p>
                Pelanggan
                <br />
                Puas
              </p>
            </div>
            <div>
              <img src={CATALOG_ASSETS.badgeLayers} alt="" />
              <strong>100%</strong>
              <p>
                Produk
                <br />
                Original
              </p>
            </div>
          </div>
          <p>
            Kualitas Terbaik
            <br />
            untuk Hobi &amp; Passion-mu.
          </p>
        </div>
      </section>
    </>
  );
}
