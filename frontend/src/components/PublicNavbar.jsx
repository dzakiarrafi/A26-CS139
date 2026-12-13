import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, MessageCircle, Search, X } from 'lucide-react';
import { CATALOG_ASSETS } from '../utils/catalogAssets';

const NAV_LINKS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'katalog', label: 'Katalog' },
  { id: 'cara-pesan', label: 'Cara Pesan' },
  { id: 'testimoni', label: 'Testimoni' },
  { id: 'tentang-kami', label: 'Tentang Kami' },
];

function scrollToSection(id, behavior = 'smooth') {
  if (id === 'beranda') {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  const target = document.getElementById(id);
  if (target) {
    const y = target.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, y), behavior });
  }
}

export default function PublicNavbar({
  mobileSearch = '',
  onMobileSearchChange,
  onMobileSearchSubmit,
  onOpenChat,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('beranda');
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    if (!isHome || location.state?.preserveScroll) return undefined;

    const hashId = location.hash ? location.hash.slice(1) : '';
    if (!hashId) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = requestAnimationFrame(() => {
      setActiveSection(hashId);
      scrollToSection(hashId, prefersReduced ? 'instant' : 'smooth');
    });
    return () => cancelAnimationFrame(frame);
  }, [isHome, location.hash, location.key, location.state]);

  useEffect(() => {
    if (!isHome) return undefined;

    const handleScroll = () => {
      const scrollY = window.scrollY;
      if (scrollY < 160) {
        setActiveSection('beranda');
        return;
      }

      const offset = 150;
      let matched = 'beranda';
      for (const item of NAV_LINKS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop - offset <= scrollY) {
          matched = item.id;
        }
      }
      setActiveSection(matched);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  const handleLinkClick = (event, id) => {
    setMobileOpen(false);
    if (!isHome) return;

    event.preventDefault();
    setActiveSection(id);
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollToSection(id, prefersReduced ? 'instant' : 'smooth');
  };

  return (
    <div className="catalog-header-wrap">
      {/* Mobile Navbar (Fatur exact Tailwind UI) */}
      <header className="md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-line/70">
        <div className="px-4 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            onClick={(event) => handleLinkClick(event, 'beranda')}
            className="shrink-0 flex items-center"
          >
            <img
              src="/catalog/brand-logo-dark.svg"
              alt="Silungkang Music & Sports"
              className="h-9 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-2">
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
            onSubmit={(event) => {
              event.preventDefault();
              onMobileSearchSubmit?.();
            }}
            className="px-4 pb-3"
          >
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={mobileSearch}
                onChange={(event) => onMobileSearchChange(event.target.value)}
                placeholder="Cari produk, merek atau kategori..."
                className="w-full h-10 pl-10 pr-4 rounded-full bg-[#F4F6F7] border border-line/60 text-xs text-[#182C36] placeholder:text-muted/80"
              />
            </div>
          </form>
        )}

        {mobileOpen && (
          <div className="border-t border-line bg-white px-4 py-4 flex flex-col gap-2">
            {NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <Link
                  key={item.id}
                  to={`/#${item.id}`}
                  onClick={(event) => handleLinkClick(event, item.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-forest text-white font-semibold'
                      : 'text-forest hover:bg-soft-green'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Desktop Navbar (Azis exact Figma UI) */}
      <header className="hidden md:flex catalog-header">
        <Link
          to="/"
          onClick={(event) => handleLinkClick(event, 'beranda')}
          aria-label="Silungkang Musik — Beranda"
        >
          <img
            className="catalog-logo"
            src={CATALOG_ASSETS.logoDark}
            alt="Silungkang Music & Sports"
          />
        </Link>

        <nav aria-label="Navigasi utama">
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <Link
                key={item.id}
                to={`/#${item.id}`}
                className={isActive ? 'is-active' : ''}
                onClick={(event) => handleLinkClick(event, item.id)}
                aria-current={isActive ? 'location' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
    </div>
  );
}
