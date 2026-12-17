import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, Loader2 } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { extractErrorMessage } from '../services/productsApi';
import { buildGeneralWhatsAppUrl } from '../utils/catalogAssets';
import './login.css';

const DEMO_USERNAME = 'demo_silungkang';
const DEMO_PASSWORD = 'DemoSilungkang2026!';

export default function LoginPage() {
  const {
    isAuthenticated,
    checking,
    sessionExpired,
    clearSessionExpired,
    login,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleFillDemoAccount = () => {
    setUsername(DEMO_USERNAME);
    setPassword(DEMO_PASSWORD);
    setErrorMessage('');
  };

  const fromPath = location.state?.from?.pathname;
  const redirectTarget = fromPath
    && fromPath.startsWith('/admin')
    && fromPath !== '/admin/login'
    ? `${fromPath}${location.state?.from?.search || ''}`
    : '/admin/analytics/sales';

  useEffect(() => {
    if (sessionExpired) {
      setErrorMessage('Sesi login Anda telah berakhir. Silakan masuk kembali.');
    }
  }, [sessionExpired]);

  if (!checking && isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 3) {
      setErrorMessage('Username minimal 3 karakter.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    clearSessionExpired();

    try {
      await login({ username: trimmedUsername, password });
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Username atau password salah'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-page">
      {/* Left dark-forest brand hero (Figma 630:7664) */}
      <section className="admin-login-hero" aria-label="Portal Admin Silungkang Musik">
        <div className="login-eyebrow">
          <span className="login-eyebrow-rule" aria-hidden="true" />
          <span>PANEL ADMIN SILUNGKANG MUSIK</span>
        </div>

        <div className="login-hero-copy">
          <h1>
            Kelola toko,
            <br />
            lebih{' '}
            <span className="login-hero-underline-word">
              mudah.
              <span className="login-hero-underline" aria-hidden="true" />
            </span>
          </h1>
          <p>
            Pantau stok, kelola produk, dan catat transaksi dalam satu dashboard.
          </p>
        </div>

        <div className="login-hero-art-stage" aria-hidden="true">
          <img className="login-art-orbit-fine" src="/auth/orbit-fine.svg" alt="" />
          <div className="login-art-orbit-large-wrap">
            <img className="login-art-orbit-large" src="/auth/orbit-lime-large.svg" alt="" />
          </div>
          <div className="login-art-orbit-inner-wrap">
            <img className="login-art-orbit-inner" src="/auth/orbit-lime-inner.svg" alt="" />
          </div>
          <div className="login-art-guitar-wrap">
            <img className="login-art-guitar" src="/auth/hero-guitar.png" alt="" />
          </div>
          <img className="login-art-drum-shadow" src="/auth/hero-drum-shadow.svg" alt="" />
          <img className="login-art-drum" src="/auth/hero-drum.png" alt="" />
        </div>

        <p className="login-hero-caption">
          <span>{'PORTAL ADMIN  /  SILUNGKANG '}</span>
          <span className="login-hero-caption-dark">MUSIC</span>
        </p>
      </section>

      {/* Right white overlapping form panel (Figma 630:7678) */}
      <main className="admin-login-panel">
        <header className="login-panel-header">
          <Link
            to="/"
            className="login-brand-link"
            aria-label="Kembali ke katalog Silungkang Musik"
          >
            <img src="/auth/brand-logo-dark.svg" alt="Silungkang Musik" />
          </Link>

          <div className="login-portal-badge">
            <img src="/auth/user-icon.svg" alt="" />
            <span>Portal Admin</span>
          </div>
        </header>

        <div className="login-form-wrap">
          <h2>Login Admin</h2>
          <p className="login-form-subtitle">
            Masuk untuk mengelola operasional toko.
          </p>

          {errorMessage && (
            <div role="alert" className="login-error-alert">
              <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="login-pill-field">
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Email atau Username"
                aria-label="Email atau Username"
                className="login-pill-input"
                required
              />
            </div>

            <div className="login-pill-field">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                aria-label="Password"
                className="login-pill-input has-toggle"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                className="login-visibility-btn"
              >
                {showPassword ? (
                  <Eye size={20} color="#6d8076" aria-hidden="true" />
                ) : (
                  <img
                    src="/auth/password-visibility.svg"
                    alt=""
                    width="22"
                    height="22"
                  />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowForgotHint((prev) => !prev)}
              className="login-forgot-btn"
            >
              Lupa kata sandi?
            </button>

            {showForgotHint && (
              <div className="login-forgot-hint">
                Hubungi admin utama toko di{' '}
                <a
                  href={buildGeneralWhatsAppUrl('Halo Admin Silungkang Musik, saya butuh bantuan reset kata sandi akun portal admin.')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp Silungkang Musik
                </a>{' '}
                untuk mereset akses staf.
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="login-submit-btn"
            >
              {submitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <>
                  <img
                    src="/auth/login-arrow.svg"
                    alt=""
                    width="20"
                    height="20"
                  />
                  <span>Masuk</span>
                </>
              )}
            </button>
          </form>

          <div className="login-demo-card">
            <div className="login-demo-header">
              <span>Akun Demo (Uji Coba)</span>
              <button
                type="button"
                onClick={handleFillDemoAccount}
                disabled={submitting}
                className="login-demo-btn"
              >
                Isi Akun Demo
              </button>
            </div>
            <p className="login-demo-creds">
              Username: <code>{DEMO_USERNAME}</code> · Password: <code>{DEMO_PASSWORD}</code>
            </p>
          </div>
        </div>

        <footer className="login-panel-footer">
          <span>© 2026 Silungkang Musik</span>
          <div className="login-footer-right">
            <a
              href={buildGeneralWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="login-footer-contact"
            >
              Hubungi Toko
            </a>
            <span className="login-footer-divider" aria-hidden="true" />
            <span className="login-footer-lang">
              <span>Bahasa Indonesia</span>
              <img src="/auth/chevron-down.svg" alt="" />
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}
