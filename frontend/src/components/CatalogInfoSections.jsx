import { ArrowUpRight, ExternalLink, Star } from 'lucide-react';
import {
  CATALOG_ASSETS,
  STORE_ADDRESS,
  STORE_MAPS_URL,
  buildGeneralWhatsAppUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsUrl,
} from '../utils/catalogAssets';

const ORDER_STEPS = [
  {
    title: 'Pilih produk',
    description: 'Lihat katalog, bandingkan harga, lalu pilih produk yang paling sesuai kebutuhanmu.',
  },
  {
    title: 'Klik tombol Pesan',
    description: 'WhatsApp akan terbuka dengan nama produk dan harganya yang sudah terisi otomatis.',
  },
  {
    title: 'Konfirmasi & ambil',
    description: 'Konfirmasi stok dan pembayaran. Pesanan bisa diambil di toko atau dikirim.',
  },
];

const FEATURED_REVIEW = {
  initials: 'RP',
  name: 'ripinpis peace',
  location: 'Local Guide · Ulasan Google Maps',
  quote: '“Good, barang oke original dan sangat lengkap — mungkin salah satu toko musik paling lengkap di Sumatra Barat menurut saya. Staff sangat ramah dan responsif, pelayanannya sudah sangat baik 10/10.”',
};

const SMALL_TESTIMONIALS = [
  {
    initials: 'HN',
    name: 'Hobi Nyetir',
    location: 'Local Guide · Ulasan Google Maps',
    quote: '“Mantaaap, pelayanan okeh dan alat2 musik mamtap.. semoga awet alat2 yg dibeli...”',
  },
  {
    initials: 'CP',
    name: 'cecep permana',
    location: 'Local Guide · Ulasan Google Maps',
    quote: '“Berkualitas. Penjualnya ramah. Da bon is the best.”',
  },
];

const ABOUT_VALUES = [
  {
    title: 'Pilih yang pas',
    description: 'Jelajahi gitar, drum, keyboard, audio, dan aksesoris musik pilihan.',
  },
  {
    title: 'Tanya langsung',
    description: 'Perlu info produk atau stok? Kami siap membantu.',
  },
  {
    title: 'Datang & temukan',
    description: 'Temukan pilihan perlengkapan di toko kami di Padang.',
  },
];

function RatingStars({ small = false }) {
  const size = small ? 16 : 19;
  const fill = small ? '#173b26' : '#a2f950';
  return (
    <div
      className={`catalog-stars ${small ? 'small' : ''}`}
      aria-label="5 dari 5 bintang"
    >
      {[1, 2, 3, 4, 5].map((index) => (
        <Star
          key={index}
          size={size}
          fill={fill}
          color={fill}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export default function CatalogInfoSections({ onScrollToCatalog, storeSettings = null }) {
  const storeName = storeSettings?.store_name?.trim() || 'Silungkang Music';
  const storeAddress = storeSettings?.store_address?.trim() || STORE_ADDRESS;
  const mapsUrl = buildGoogleMapsUrl(storeAddress);
  const mapsEmbedUrl = buildGoogleMapsEmbedUrl(storeAddress, storeName);
  return (
    <>
      <section id="cara-pesan" className="catalog-order">
        <div className="catalog-container order-grid">
          <div>
            <p className="section-eyebrow">
              <i />
              CARA PESAN
            </p>
            <h2>
              Pilih. Pesan.
              <br />
              Beres.
            </h2>
            <p className="order-description">
              Belanja jadi lebih mudah. Cari produk yang kamu suka, lalu pesan
              langsung lewat WhatsApp tanpa harus bikin akun.
            </p>
            <button
              type="button"
              className="catalog-cta"
              onClick={onScrollToCatalog}
            >
              Jelajahi Produk
              <span aria-hidden="true">
                <ArrowUpRight size={18} />
              </span>
            </button>
            <p className="order-note">Tanpa akun baru · Langsung terhubung ke toko</p>
          </div>

          <div className="order-steps">
            <p className="section-eyebrow">
              3 LANGKAH PRAKTIS
              <span />
            </p>
            <ol>
              {ORDER_STEPS.map((step, index) => (
                <li key={step.title}>
                  <img src={CATALOG_ASSETS.orderNode} alt="" />
                  <span>0{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="testimoni" className="catalog-testimonials catalog-container">
        <div className="testimonials-header">
          <div>
            <p className="section-eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              ULASAN GOOGLE MAPS
            </p>
            <h2>Mereka yang sudah berbelanja.</h2>
          </div>
          <a
            href={STORE_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="testimonials-gmaps-badge"
          >
            <Star size={15} fill="#f59e0b" color="#f59e0b" aria-hidden="true" />
            <span>4,5 · 279 ulasan Google Maps</span>
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
        <p className="testimonials-description">
          Kesan pelanggan yang berbelanja perlengkapan musik di Silungkang Music Padang.
        </p>

        <div className="testimonials-grid">
          <article className="testimonial-featured">
            <div className="quote-heading">
              <RatingStars />
              <small>ULASAN PILIHAN · 5★</small>
            </div>
            <blockquote>{FEATURED_REVIEW.quote}</blockquote>
            <div className="quote-person">
              <span className="quote-avatar">{FEATURED_REVIEW.initials}</span>
              <div>
                <strong>{FEATURED_REVIEW.name}</strong>
                <p>{FEATURED_REVIEW.location}</p>
              </div>
              <b aria-hidden="true">”</b>
            </div>
          </article>

          <div className="testimonials-small">
            {SMALL_TESTIMONIALS.map((item) => (
              <article key={item.name}>
                <RatingStars small />
                <blockquote>{item.quote}</blockquote>
                <div className="quote-person">
                  <span className="quote-avatar">{item.initials}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <p>{item.location}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="tentang-kami" className="catalog-about">
        <div className="catalog-container">
          <div className="about-eyebrow">
            <p className="section-eyebrow">
              <i />
              SEKILAS TENTANG KAMI
            </p>
            <span>SILUNGKANG MUSIK / PADANG</span>
          </div>

          <div className="about-top">
            <h2>
              Hobi punya
              <br />
              tempat <span>bertumbuh.</span>
            </h2>

            <div className="catalog-map">
              <div className="map-art">
                <iframe
                  title={`Peta lokasi ${storeName}`}
                  src={mapsEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                  className="catalog-map-iframe"
                />
                <span>LOKASI · PADANG BARAT</span>
              </div>

              <div className="map-address">
                <div>
                  <strong>{storeName}</strong>
                  <p>{storeAddress}</p>
                </div>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Lihat Maps
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="about-values">
            {ABOUT_VALUES.map((item, index) => (
              <div key={item.title}>
                <span>0{index + 1}</span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="about-visit">
            <div>
              <h3>Mampir ke toko?</h3>
              <p>Padang, Sumatera Barat</p>
            </div>
            <div className="visit-hours">
              <small>JAM KUNJUNGAN</small>
              <p>Sen–Jum 09.00–20.00 · Sabtu 09.00–21.00 · Minggu 10.00–18.00</p>
            </div>
            <a
              href={buildGeneralWhatsAppUrl(undefined, storeSettings)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Hubungi Toko
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
