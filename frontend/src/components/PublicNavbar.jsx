import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, MessageCircle, Search, X } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Beranda', hash: '#beranda', id: 'beranda' },
  { label: 'Katalog', hash: '#katalog', id: 'katalog' },
  { label: 'Cara Pesan', hash: '#cara-pesan', id: 'cara-pesan' },
  { label: 'Testimoni', hash: '#testimoni', id: 'testimoni' },
  { label: 'Tentang Kami', hash: '#tentang-kami', id: 'tentang-kami' },
];

export default function PublicNavbar({
  activeSection = 'beranda',
  mobileSearch = '',
  onMobileSearchChange,
  onMobileSearchSubmit,
  onOpenChat,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [currentSection, setCurrentSection] = useState(activeSection);
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    setCurrentSection(activeSection);
  }, [activeSection]);

  useEffect(() => {
    if (!isHome) return undefined;

    const handleScroll = () => {
      const scrollY = window.scrollY;
      if (scrollY < 160) {
        setCurrentSection('beranda');
        return;
      }

      const offset = 140;
      let matched = 'beranda';
      for (const item of NAV_LINKS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop - offset <= scrollY) {
          matched = item.id;
        }
      }
      setCurrentSection(matched);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  const handleLinkClick = (e, id) => {
    setMobileOpen(false);
    if (!isHome) return;

    e.preventDefault();
    setCurrentSection(id);
    if (id === 'beranda') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const target = document.getElementById(id);
    if (target) {
      const y = target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-line/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 md:h-20 flex items-center justify-between gap-4">
        <Link
          to="/"
          onClick={(e) => handleLinkClick(e, 'beranda')}
          className="shrink-0 flex items-center"
        >
          <img
            src="/inventory/brand.png"
            alt="Silungkang Music & Sports"
            className="h-9 sm:h-11 w-auto object-contain"
          />
        </Link>

        <nav className="hidden md:flex items-center gap-8" aria-label="Navigasi utama">
          {NAV_LINKS.map((item) => {
            const isActive = currentSection === item.id;
            return (
              <a
                key={item.id}
                href={`/${item.hash}`}
                onClick={(e) => handleLinkClick(e, item.id)}
                className={`relative py-2 text-sm font-medium transition-colors ${
                  isActive ? 'text-forest font-semibold' : 'text-muted hover:text-forest'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute left-0 right-0 -bottom-0.5 h-[3px] rounded-full bg-lime-brand"
                    aria-hidden="true"
                  />
                )}
              </a>
            );
          })}
        </nav>

        <div className="md:hidden flex items-center gap-2">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              aria-label="Buka Asisten Silungkang AI"
              className="w-10 h-10 rounded-full bg-forest text-lime-brand border-2 border-lime-brand flex items-center justify-center shadow-sm cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2 rounded-xl text-forest hover:bg-soft-green cursor-pointer"
            aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {isHome && onMobileSearchChange && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onMobileSearchSubmit?.();
          }}
          className="md:hidden px-4 pb-3"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mobileSearch}
              onChange={(e) => onMobileSearchChange(e.target.value)}
              placeholder="Cari produk, merek atau kategori..."
              className="w-full h-10 pl-10 pr-4 rounded-full bg-[#F4F6F7] border border-line/60 text-xs text-[#182C36] placeholder:text-muted/80"
            />
          </div>
        </form>
      )}

      {mobileOpen && (
        <div className="md:hidden border-t border-line bg-white px-4 py-4 flex flex-col gap-2">
          {NAV_LINKS.map((item) => {
            const isActive = currentSection === item.id;
            return (
              <a
                key={item.id}
                href={`/${item.hash}`}
                onClick={(e) => handleLinkClick(e, item.id)}
                className={`px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                  isActive
                    ? 'bg-forest text-white font-semibold'
                    : 'text-forest hover:bg-soft-green'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      )}
    </header>
  );
}
