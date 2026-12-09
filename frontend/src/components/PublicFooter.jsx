import { Link } from 'react-router-dom';

export default function PublicFooter() {
  return (
    <footer className="bg-forest text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-white/15">
          <Link to="/" className="inline-flex items-center">
            <img
              src="/inventory/brand.png"
              alt="Silungkang Music & Sports"
              className="h-9 w-auto object-contain brightness-0 invert"
            />
          </Link>

          <nav className="sm:hidden flex flex-col gap-3 text-sm text-white/90" aria-label="Footer">
            <div className="flex items-center gap-6">
              <a href="/#beranda" className="hover:text-lime-brand transition-colors">
                Beranda
              </a>
              <a href="/#katalog" className="hover:text-lime-brand transition-colors">
                Katalog
              </a>
              <a href="/#cara-pesan" className="hover:text-lime-brand transition-colors">
                Cara Pesan
              </a>
            </div>
            <div className="flex items-center gap-6">
              <a href="/#testimoni" className="hover:text-lime-brand transition-colors">
                Testimoni
              </a>
              <a href="/#tentang-kami" className="hover:text-lime-brand transition-colors">
                Tentang Kami
              </a>
            </div>
          </nav>

          <nav className="hidden sm:flex flex-wrap items-center gap-6 text-sm text-white/85" aria-label="Footer">
            <a href="/#beranda" className="hover:text-lime-brand transition-colors">
              Beranda
            </a>
            <a href="/#katalog" className="hover:text-lime-brand transition-colors">
              Katalog
            </a>
            <a href="/#cara-pesan" className="hover:text-lime-brand transition-colors">
              Cara Pesan
            </a>
            <a href="/#testimoni" className="hover:text-lime-brand transition-colors">
              Testimoni
            </a>
            <a href="/#tentang-kami" className="hover:text-lime-brand transition-colors">
              Tentang Kami
            </a>
            <Link to="/admin/products" className="text-white/65 hover:text-lime-brand transition-colors">
              Portal Staf
            </Link>
          </nav>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-white/65">
          <p>&copy; 2026 Silungkang Musik. Hak cipta dilindungi.</p>
          <p>Padang, Indonesia</p>
        </div>
      </div>
    </footer>
  );
}
