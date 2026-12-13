import { Link } from 'react-router-dom';
import { CATALOG_ASSETS } from '../utils/catalogAssets';

const FOOTER_LINKS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'katalog', label: 'Katalog' },
  { id: 'cara-pesan', label: 'Cara Pesan' },
  { id: 'tentang-kami', label: 'Tentang Kami' },
];

export default function PublicFooter({ storeSettings = null }) {
  const storeName = storeSettings?.store_name?.trim() || 'Silungkang Musik';
  return (
    <footer className="catalog-footer">
      <div className="catalog-container">
        <div className="footer-top">
          <Link to="/#beranda" aria-label="Kembali ke beranda">
            <img
              src={CATALOG_ASSETS.logoLight}
              alt="Silungkang Music & Sports"
            />
          </Link>
          <nav aria-label="Navigasi footer">
            {FOOTER_LINKS.map((item) => (
              <Link key={item.id} to={`/#${item.id}`}>
                {item.label}
              </Link>
            ))}
            <Link to="/admin/analytics/sales">Portal Staf</Link>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© 2026 {storeName}. Hak cipta dilindungi.</span>
          <span>Padang, Indonesia</span>
        </div>
      </div>
    </footer>
  );
}
