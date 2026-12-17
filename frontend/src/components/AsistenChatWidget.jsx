import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { formatRupiah } from '../services/productsApi';
import {
  getChatHistory,
  getOrCreateSessionId,
  getSessionRemainingMs,
  isSessionExpired,
  resetSessionId,
  sendChatMessage,
  touchChatSession,
} from '../services/chatApi';
import {
  CATALOG_ASSETS,
  STORE_WHATSAPP_DISPLAY,
  buildGeneralWhatsAppUrl,
  buildProductWhatsAppUrl,
  getCatalogCategoryLabel,
} from '../utils/catalogAssets';

const QUICK_PROMPTS = [
  'Cek stok Yamaha DTX452K Electronic Drum',
  'Speaker aktif Baretone 15 inch harganya berapa?',
  'Cara pesan & konfirmasi via WhatsApp',
  'Alamat toko & jam operasional Padang',
];

function renderInlineFormatting(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function createWelcomeMessage(product) {
  if (product) {
    return {
      id: `welcome-${product.product_id}`,
      role: 'assistant',
      badge: 'Konteks Produk',
      content: `Halo! Kamu sedang melihat ${product.nama_produk_standar}. Mau cek stok aktual, spesifikasi, atau langsung pesan?`,
      products: [],
    };
  }
  return {
    id: 'welcome-general',
    role: 'assistant',
    badge: 'Asisten Katalog',
    content: 'Halo! Saya Asisten AI Silungkang Musik Padang. Tanyakan ketersediaan stok, harga alat musik, atau cara pemesanan — saya langsung cek dari data toko.',
    products: [],
  };
}

export default function AsistenChatWidget({
  open: controlledOpen,
  onOpenChange,
  product = null,
  hideMobileLauncher = false,
  storeSettings = null,
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [greeting, setGreeting] = useState(true);
  const [sessionId, setSessionId] = useState(() => getOrCreateSessionId());
  const [messages, setMessages] = useState(() => [createWelcomeMessage(product)]);
  const [lastActivityAt, setLastActivityAt] = useState(() => Date.now());
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [fallbackState, setFallbackState] = useState(false);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const requestVersionRef = useRef(0);
  const currentProductId = product?.product_id || null;

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  useEffect(() => {
    requestVersionRef.current += 1;
    setMessages([createWelcomeMessage(product)]);
    setFallbackState(false);
    setSending(false);
  }, [currentProductId, product]);

  useEffect(() => {
    if (isOpen) {
      if (isSessionExpired()) {
        requestVersionRef.current += 1;
        setSessionId(resetSessionId());
        setMessages([createWelcomeMessage(product)]);
        setFallbackState(false);
        setSending(false);
        setLastActivityAt(Date.now());
      }
      inputRef.current?.focus();
    }
  }, [isOpen, product]);

  useEffect(() => {
    if (messages.length <= 1) return undefined;
    const remaining = getSessionRemainingMs();
    if (remaining <= 0) {
      requestVersionRef.current += 1;
      setSessionId(resetSessionId());
      setMessages([createWelcomeMessage(product)]);
      setFallbackState(false);
      setSending(false);
      setLastActivityAt(Date.now());
      return undefined;
    }

    const timer = setTimeout(() => {
      requestVersionRef.current += 1;
      setSessionId(resetSessionId());
      setMessages([createWelcomeMessage(product)]);
      setFallbackState(false);
      setSending(false);
      setLastActivityAt(Date.now());
    }, remaining);

    return () => clearTimeout(timer);
  }, [messages.length, lastActivityAt, product]);

  useEffect(() => {
    if (!isOpen || currentProductId) return undefined;
    let active = true;
    const reqVersion = requestVersionRef.current;

    async function hydrateHistory() {
      try {
        const res = await getChatHistory(sessionId, 30);
        if (!active || reqVersion !== requestVersionRef.current) return;
        const rows = Array.isArray(res?.data?.messages) ? res.data.messages : [];
        if (rows.length === 0) return;
        const mapped = rows.map((row) => ({
          id: `hist-${row.id}`,
          role: row.role,
          intent: row.intent || null,
          badge: row.role === 'assistant' && row.is_out_of_context
            ? 'Di Luar Konteks'
            : undefined,
          isOutOfContext: Boolean(row.is_out_of_context),
          isFallbackReply: Boolean(row.is_fallback),
          content: row.content,
          products: [],
          whatsappCta: row.is_fallback ? { show: true } : null,
        }));
        setMessages((prev) => (prev.length <= 1 ? [prev[0], ...mapped] : prev));
      } catch {
        // Ignore history hydration errors on initial load.
      }
    }

    hydrateHistory();
    return () => {
      active = false;
    };
  }, [isOpen, currentProductId, sessionId]);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [isOpen, messages, sending, fallbackState]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleReset = () => {
    requestVersionRef.current += 1;
    setSessionId(resetSessionId());
    setMessages([createWelcomeMessage(product)]);
    setFallbackState(false);
    setSending(false);
    setInputValue('');
    setLastActivityAt(Date.now());
  };

  const handleSend = async (rawText) => {
    const text = (rawText ?? inputValue).trim();
    if (!text || sending) return;

    const expired = isSessionExpired();
    const activeSessionId = expired ? resetSessionId() : touchChatSession();
    if (expired) {
      setSessionId(activeSessionId);
    }

    const reqVersion = requestVersionRef.current;
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => (expired ? [createWelcomeMessage(product), userMsg] : [...prev, userMsg]));
    if (!rawText) setInputValue('');
    setSending(true);
    setFallbackState(false);
    setLastActivityAt(Date.now());

    try {
      const res = await sendChatMessage({
        session_id: activeSessionId,
        message: text,
        product_id: product?.product_id,
      });
      if (reqVersion !== requestVersionRef.current) return;
      touchChatSession();
      setLastActivityAt(Date.now());
      const payload = res.data || {};
      const badge = payload.is_out_of_context ? 'Di Luar Konteks' : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          intent: payload.intent || null,
          badge,
          isOutOfContext: Boolean(payload.is_out_of_context),
          isFallbackReply: Boolean(payload.is_fallback),
          content: payload.reply || 'Berikut informasi yang ditemukan.',
          products: payload.products || [],
          whatsappCta: payload.whatsapp_cta || null,
        },
      ]);
      if (payload.is_fallback && !payload.reply) {
        setFallbackState(true);
      }
    } catch (err) {
      if (reqVersion !== requestVersionRef.current) return;
      const fallbackData = err?.response?.data?.data;
      if (fallbackData?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            badge: 'Asisten Katalog',
            isFallbackReply: true,
            content: fallbackData.reply,
            products: fallbackData.products || [],
            whatsappCta: fallbackData.whatsapp_cta || { show: true },
          },
        ]);
      } else {
        setFallbackState(true);
      }
    } finally {
      if (reqVersion === requestVersionRef.current) {
        setSending(false);
      }
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    handleSend();
  };

  const prompts = product
    ? [
      `Tanya stok ${product.nama_produk_standar}`,
      `Spesifikasi & harga ${product.nama_produk_standar}`,
      'Cara pesan & konfirmasi via WhatsApp',
      'Alamat toko & jam operasional Padang',
    ]
    : QUICK_PROMPTS;

  return (
    <aside className="catalog-chat" aria-label="Asisten katalog">
      {isOpen && (
        <section
          className="catalog-chat-panel"
          role="dialog"
          aria-label="Asisten Silungkang AI"
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        >
          <header>
            <span className="chat-avatar">
              <Sparkles size={19} aria-hidden="true" />
            </span>
            <div>
              <strong>Asisten Silungkang AI</strong>
              <small>
                {product ? 'Terhubung ke stok toko' : 'Siap bantu cek stok & harga'}
              </small>
            </div>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Mulai percakapan baru"
              title="Mulai percakapan baru"
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Tutup asisten"
            >
              <X size={15} />
            </button>
          </header>

          <div ref={listRef} className="catalog-chat-body" aria-live="polite">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <p key={msg.id} className="chat-user">
                    {msg.content}
                  </p>
                );
              }

              const visibleProducts = msg.intent === 'keluhan' ? [] : (msg.products || []);

              return (
                <div
                  key={msg.id}
                  className={`chat-answer ${msg.isOutOfContext ? 'is-ooc' : ''}`}
                >
                  {msg.badge && <small>{msg.badge}</small>}
                  <p>{renderInlineFormatting(msg.content)}</p>

                  {visibleProducts.length > 0 && (
                    <div className="chat-product-list">
                      {visibleProducts.map((item) => {
                        const qty = Number(item.stok_tersedia ?? 0);
                        return (
                          <div key={item.product_id} className="chat-product-card">
                            <div className="chat-product-top">
                              <div>
                                <strong>{item.nama_produk_standar}</strong>
                                <p className="chat-product-price">
                                  {formatRupiah(item.harga_jual_standar)}
                                </p>
                              </div>
                              <span className={`chat-product-stock ${qty <= 0 ? 'is-empty' : ''}`}>
                                {qty > 0 ? `Ready · ${qty} ${item.satuan || 'unit'}` : 'Habis'}
                              </span>
                            </div>
                            <p className="chat-product-meta">
                              Kategori {getCatalogCategoryLabel(item.kategori)}
                              {item.lokasi_rak ? ` · ${item.lokasi_rak}` : ''}
                            </p>
                            <div className="chat-fallback">
                              <Link
                                to={`/products/${item.product_id}`}
                                onClick={close}
                                className="is-secondary"
                              >
                                Lihat Detail
                              </Link>
                              <a
                                href={buildProductWhatsAppUrl(item, storeSettings)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Pesan via WA ↗
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.whatsappCta?.show && visibleProducts.length === 0 && (
                    <div className="chat-fallback">
                      {msg.isFallbackReply && (
                        <Link
                          to="/#katalog"
                          onClick={close}
                          className="is-secondary"
                        >
                          Cek Katalog
                        </Link>
                      )}
                      <a
                        href={
                          msg.whatsappCta.url
                          || (product
                            ? buildProductWhatsAppUrl(product, storeSettings)
                            : buildGeneralWhatsAppUrl(undefined, storeSettings))
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {msg.whatsappCta.label || (msg.isFallbackReply
                          ? 'Hubungi WA ↗'
                          : `Chat WhatsApp (${storeSettings?.whatsapp_number?.trim() || STORE_WHATSAPP_DISPLAY}) ↗`)}
                      </a>
                    </div>
                  )}
                </div>
              );
            })}

            {messages.length === 1 && !sending && (
              <div className="chat-prompts">
                <p>Pertanyaan cepat:</p>
                {prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <p className="chat-answer">Mengecek stok di database…</p>
            )}

            {fallbackState && (
              <div className="chat-answer">
                <strong>Asisten AI sedang sibuk / timeout</strong>
                <p>
                  Untuk stok dan harga terbaru, cek katalog langsung atau hubungi toko
                  melalui WhatsApp.
                </p>
                <div className="chat-fallback">
                  <Link
                    to="/#katalog"
                    onClick={close}
                    className="is-secondary"
                  >
                    Cek Katalog
                  </Link>
                  <a
                    href={product
                      ? buildProductWhatsAppUrl(product, storeSettings)
                      : buildGeneralWhatsAppUrl(undefined, storeSettings)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Hubungi WA ↗
                  </a>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleFormSubmit}>
            <div>
              <input
                ref={inputRef}
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                placeholder="Tanya stok, harga, atau rekomendasi..."
                aria-label="Pesan untuk asisten"
                maxLength={500}
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || sending}
                aria-label="Kirim pesan"
              >
                <Send size={18} />
              </button>
            </div>
            <small>
              Konfirmasi stok dan harga langsung ke {storeSettings?.store_name?.trim() || 'Silungkang Musik Padang'}
            </small>
          </form>
        </section>
      )}

      {!isOpen && (
        <div
          className={`catalog-chat-launcher ${hideMobileLauncher ? 'is-mobile-hidden' : ''}`}
        >
          {greeting && (
            <div className="chat-greeting">
              <button type="button" onClick={() => setOpen(true)}>
                <strong>Butuh cek stok cepat?</strong>
                <span>Tanya Asisten AI Silungkang</span>
              </button>
              <button
                type="button"
                aria-label="Tutup sapaan"
                onClick={() => setGreeting(false)}
              >
                <img src={CATALOG_ASSETS.chatClose} alt="" />
              </button>
            </div>
          )}
          <button
            ref={triggerRef}
            type="button"
            className="chat-trigger"
            onClick={() => setOpen(true)}
            aria-label="Buka Asisten Silungkang AI"
          >
            <img src={CATALOG_ASSETS.chatAiIcon} alt="" />
            <img className="chat-online-dot" src={CATALOG_ASSETS.chatOnlineDot} alt="" />
          </button>
        </div>
      )}
    </aside>
  );
}
