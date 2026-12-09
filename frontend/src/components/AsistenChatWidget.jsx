import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  MessageCircle,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { formatRupiah } from '../services/productsApi';
import {
  getOrCreateSessionId,
  resetSessionId,
  sendChatMessage,
} from '../services/chatApi';
import {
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
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [showTip, setShowTip] = useState(true);
  const [sessionId, setSessionId] = useState(() => getOrCreateSessionId());
  const [messages, setMessages] = useState(() => [createWelcomeMessage(product)]);
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [fallbackState, setFallbackState] = useState(false);
  const listRef = useRef(null);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  useEffect(() => {
    setMessages([createWelcomeMessage(product)]);
    setFallbackState(false);
  }, [product]);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [isOpen, messages, sending, fallbackState]);

  const handleReset = () => {
    setSessionId(resetSessionId());
    setMessages([createWelcomeMessage(product)]);
    setFallbackState(false);
    setInputValue('');
  };

  const handleSend = async (rawText) => {
    const text = (rawText ?? inputValue).trim();
    if (!text || sending) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInputValue('');
    setSending(true);
    setFallbackState(false);

    try {
      const res = await sendChatMessage({
        session_id: sessionId,
        message: text,
        product_id: product?.product_id,
      });
      const payload = res.data || {};
      const badge = payload.is_out_of_context
        ? 'Di Luar Konteks'
        : payload.intent
          ? `Intent: ${payload.intent}`
          : 'Asisten Katalog';

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          badge,
          isOutOfContext: Boolean(payload.is_out_of_context),
          content: payload.reply || 'Berikut informasi yang ditemukan.',
          products: payload.products || [],
          whatsappCta: payload.whatsapp_cta || null,
        },
      ]);
      if (payload.is_fallback) {
        setFallbackState(true);
      }
    } catch (err) {
      const fallbackData = err?.response?.data?.data;
      if (fallbackData?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            badge: 'Asisten Katalog',
            content: fallbackData.reply,
            products: fallbackData.products || [],
            whatsappCta: fallbackData.whatsapp_cta || null,
          },
        ]);
      }
      setFallbackState(true);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <div className="fixed inset-x-3 bottom-3 sm:inset-auto sm:bottom-5 sm:right-5 z-50 flex flex-col items-end gap-3 pointer-events-none">
      {isOpen && (
        <section
          role="dialog"
          aria-label="Asisten Silungkang AI"
          className="pointer-events-auto w-full sm:w-[375px] h-[78dvh] sm:h-[540px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-6rem)] rounded-2xl bg-white border border-line shadow-[0_20px_50px_rgba(23,59,38,0.22)] flex flex-col overflow-hidden"
        >
          <header className="bg-forest text-white px-4 py-3.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-lime-brand text-forest flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-forest" aria-hidden="true">
                  <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight truncate">
                  Asisten Silungkang AI
                </p>
                <p className="text-[11px] text-white/80 flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-lime-brand shrink-0" />
                  <span className="truncate">
                    {product ? 'Online · Terhubung ke stok toko' : 'Online · Siap bantu 24/7'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="Reset percakapan"
                aria-label="Reset percakapan"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup asisten chat"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          <div
            ref={listRef}
            className="flex-1 overflow-y-auto bg-[#F8FAF8] p-4 flex flex-col gap-3.5"
          >
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-forest text-white px-4 py-2.5 text-xs leading-relaxed shadow-xs">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col gap-2 max-w-[92%]">
                  <div className="rounded-2xl rounded-tl-sm bg-white border border-line/80 p-3.5 shadow-xs">
                    {msg.badge && (
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold mb-2 ${
                          msg.isOutOfContext
                            ? 'bg-soft-green text-muted'
                            : 'bg-motif-green text-forest'
                        }`}
                      >
                        {msg.badge}
                      </span>
                    )}

                    <p className="text-xs text-[#182C36] leading-relaxed">{msg.content}</p>

                    {msg.products?.length > 0 && (
                      <div className="mt-3 flex flex-col gap-2.5">
                        {msg.products.map((item) => {
                          const qty = Number(item.stok_tersedia ?? 0);
                          return (
                            <div
                              key={item.product_id}
                              className="rounded-xl border border-line bg-[#FAFBF9] p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-forest leading-snug">
                                    {item.nama_produk_standar}
                                  </p>
                                  <p className="text-xs font-extrabold text-forest mt-0.5">
                                    {formatRupiah(item.harga_jual_standar)}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    qty > 0
                                      ? 'bg-motif-green text-forest'
                                      : 'bg-red-100 text-red-700'
                                  }`}
                                >
                                  {qty > 0 ? `Ready · ${qty} ${item.satuan || 'unit'}` : 'Habis'}
                                </span>
                              </div>
                              <p className="text-[11px] text-muted mt-1">
                                Kategori {getCatalogCategoryLabel(item.kategori)}
                                {item.lokasi_rak ? ` · ${item.lokasi_rak}` : ''}
                              </p>
                              <div className="mt-2.5 grid grid-cols-2 gap-2">
                                <Link
                                  to={`/products/${item.product_id}`}
                                  onClick={() => setOpen(false)}
                                  className="h-8 rounded-full border border-line bg-white hover:bg-soft-green text-[11px] font-semibold text-forest flex items-center justify-center"
                                >
                                  Lihat Detail
                                </Link>
                                <a
                                  href={buildProductWhatsAppUrl(item)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-8 rounded-full bg-forest hover:bg-forest-hover text-white text-[11px] font-semibold flex items-center justify-center gap-1"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>Pesan via WA</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {msg.whatsappCta?.show && msg.products?.length === 0 && (
                      <a
                        href={msg.whatsappCta.url || buildGeneralWhatsAppUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 w-full h-9 rounded-full bg-forest hover:bg-forest-hover text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>
                          {msg.whatsappCta.label || `Chat WhatsApp (${STORE_WHATSAPP_DISPLAY})`}
                        </span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !sending && (
              <div className="flex flex-col gap-2 mt-1">
                <p className="text-[11px] text-muted font-medium px-1">Pertanyaan cepat:</p>
                {(product
                  ? [
                    `Cek stok ${product.nama_produk_standar}`,
                    `Spesifikasi & harga ${product.nama_produk_standar}`,
                    'Cara pesan & konfirmasi via WhatsApp',
                    'Alamat toko & jam operasional Padang',
                  ]
                  : QUICK_PROMPTS
                ).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="text-left rounded-xl border border-line bg-white hover:bg-soft-green px-3.5 py-2.5 text-xs text-forest transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-2 rounded-2xl bg-white border border-line px-3.5 py-2.5 text-xs text-muted w-fit">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-forest animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-forest/60 animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-forest/40 animate-bounce [animation-delay:240ms]" />
                </span>
                <span>Mengecek stok di database...</span>
              </div>
            )}

            {fallbackState && (
              <div className="rounded-2xl border border-red-200 bg-red-50/90 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Asisten AI sedang sibuk / timeout</span>
                </div>
                <p className="text-red-700/90 mt-1 leading-relaxed">
                  Tenang, kamu tetap bisa cek ketersediaan barang langsung lewat katalog manual atau hubungi admin WhatsApp.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <a
                    href="/#katalog"
                    onClick={() => setOpen(false)}
                    className="h-8 rounded-full border border-line bg-white hover:bg-soft-green text-[11px] font-semibold text-forest flex items-center justify-center"
                  >
                    Cek Katalog
                  </a>
                  <a
                    href={product ? buildProductWhatsAppUrl(product) : buildGeneralWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 rounded-full bg-forest hover:bg-forest-hover text-white text-[11px] font-semibold flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Hubungi WA</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="border-t border-line bg-white px-3.5 py-2.5 shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputValue}
                maxLength={500}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Tanya stok, harga, atau rekomendasi..."
                className="flex-1 h-10 rounded-full border border-line bg-[#F8FAF8] px-4 text-xs text-forest placeholder:text-muted/70"
              />
              <button
                type="submit"
                disabled={sending || !inputValue.trim()}
                aria-label="Kirim pesan"
                className="w-10 h-10 rounded-full bg-forest hover:bg-forest-hover text-white flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] text-muted text-center mt-1.5">
              Data stok terhubung langsung ke katalog Silungkang Musik Padang
            </p>
          </form>
        </section>
      )}

      <div className={`${hideMobileLauncher ? 'hidden md:flex' : 'flex'} pointer-events-auto items-center gap-3`}>
        {!isOpen && showTip && (
          <div className="hidden sm:flex items-center gap-2.5 rounded-2xl bg-white border border-line shadow-lg px-4 py-2.5 text-xs">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="text-left cursor-pointer"
            >
              <p className="font-semibold text-forest">Butuh cek stok cepat?</p>
              <p className="text-muted">Tanya Asisten AI Silungkang</p>
            </button>
            <button
              type="button"
              onClick={() => setShowTip(false)}
              className="text-muted hover:text-forest p-0.5 cursor-pointer"
              aria-label="Tutup pesan cepat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen(!isOpen)}
          aria-label="Buka Asisten Silungkang AI"
          className="w-13 h-13 rounded-full bg-forest hover:bg-forest-hover text-lime-brand border-2 border-lime-brand shadow-xl flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        >
          <MessageCircle className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
