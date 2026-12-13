import express from 'express';
import pool from './db.js';
import { ok, run, validate } from './middleware.js';
import {
  chatHistoryParamSchema,
  chatHistoryQuerySchema,
  chatRequestSchema,
} from './schemas.js';

const DEFAULT_AI_API_URL = 'https://api-chat.dzakilabs.my.id';
const DEFAULT_WA_PHONE = '6285159785585';
const DEFAULT_WA_DISPLAY = '0851-5978-5585';
const DEFAULT_STORE_NAME = 'Silungkang Musik';

const CHAT_STOPWORDS = new Set([
  'bang',
  'kak',
  'mas',
  'mba',
  'mbak',
  'admin',
  'halo',
  'hai',
  'mau',
  'ada',
  'yang',
  'beli',
  'stok',
  'harga',
  'berapa',
  'ready',
  'masih',
  'tidak',
  'bisa',
  'toko',
  'musik',
  'silungkang',
  'untuk',
  'atau',
  'dengan',
  'dari',
  'pada',
  'saya',
  'ingin',
  'tanya',
  'dong',
  'nih',
  'info',
  'cek',
  'pesan',
  'produk',
  'barang',
  'alat',
  'padang',
  'kah',
  'harganya',
  'stoknya',
  'barangnya',
  'produknya',
  'nya',
]);

export function computeStockStatus(stokTersedia, stokMinimum) {
  const qty = Number(stokTersedia ?? 0);
  const min = Number(stokMinimum ?? 0);
  if (qty <= 0) return 'Habis';
  if (qty <= min) return 'Menipis';
  return 'Tersedia';
}

export function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return DEFAULT_WA_PHONE;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function extractSearchKeywords(message) {
  const tokens = String(message || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !CHAT_STOPWORDS.has(token));

  return [...new Set(tokens)].slice(0, 5);
}

function formatProductItem(row) {
  const stokTersedia = Number(row.stok_tersedia ?? 0);
  const stokMinimum = Number(row.stok_minimum ?? 0);
  return {
    product_id: row.product_id,
    nama_produk_standar: row.nama_produk_standar,
    alias_utama_buku: row.alias_utama_buku || null,
    kategori: row.kategori,
    satuan: row.satuan || 'Unit',
    harga_jual_standar: Number(row.harga_jual_standar ?? 0),
    stok_tersedia: stokTersedia,
    stok_minimum: stokMinimum,
    status_stok: computeStockStatus(stokTersedia, stokMinimum),
    lokasi_rak: row.lokasi_rak || null,
  };
}

function buildWhatsappCta({
  show,
  phone,
  label,
  url,
  storeName,
  intent,
  isFallback,
  products,
}) {
  const targetPhone = normalizeWaPhone(phone);
  const firstProduct = products?.[0] || null;
  let targetUrl = url;

  if (targetUrl && targetPhone !== DEFAULT_WA_PHONE) {
    targetUrl = targetUrl.replace(`https://wa.me/${DEFAULT_WA_PHONE}`, `https://wa.me/${targetPhone}`);
  }

  if (!targetUrl) {
    if (firstProduct) {
      const text = `Halo ${storeName}, saya ingin menanyakan ketersediaan dan memesan ${firstProduct.nama_produk_standar} (${firstProduct.product_id}).`;
      targetUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`;
    } else if (intent === 'pemesanan' || intent === 'keluhan') {
      const text = `Halo ${storeName}, saya ingin konfirmasi pesanan produk.`;
      targetUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`;
    } else {
      targetUrl = `https://wa.me/${targetPhone}`;
    }
  }

  let targetLabel = label;
  if (!targetLabel) {
    if (isFallback) targetLabel = 'Hubungi WA';
    else if (intent === 'pemesanan' || intent === 'keluhan') targetLabel = `Chat WhatsApp (${DEFAULT_WA_DISPLAY})`;
    else targetLabel = 'Pesan via WA';
  }

  return {
    show: Boolean(show),
    phone: targetPhone,
    label: targetLabel,
    url: targetUrl,
  };
}

export async function callAiChatService(payload) {
  const apiUrl = (process.env.AI_API_URL || DEFAULT_AI_API_URL).replace(/\/+$/, '');
  const apiKey = (process.env.AI_API_KEY || process.env.ML_API_KEY || '').trim();
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 10000;

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;

  const response = await fetch(`${apiUrl}/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const err = new Error(`AI API mengembalikan status ${response.status}: ${detail}`);
    err.statusCode = response.status;
    throw err;
  }

  return response.json();
}

async function loadStoreMeta(database) {
  try {
    const { rows } = await database.query(
      'SELECT store_name, whatsapp_number FROM store_settings WHERE id = 1 LIMIT 1',
    );
    const row = rows[0];
    return {
      storeName: row?.store_name?.trim() || DEFAULT_STORE_NAME,
      waPhone: normalizeWaPhone(row?.whatsapp_number),
    };
  } catch {
    return {
      storeName: DEFAULT_STORE_NAME,
      waPhone: DEFAULT_WA_PHONE,
    };
  }
}

async function searchFallbackProducts(database, { message, activeProductId, productMap }) {
  if (activeProductId && productMap.has(activeProductId)) {
    return [productMap.get(activeProductId)];
  }

  const keywords = extractSearchKeywords(message);
  if (keywords.length === 0) {
    return [];
  }

  try {
    const patterns = keywords.map((kw) => `%${kw}%`);
    const { rows } = await database.query(
      `SELECT
        product_id, nama_produk_standar, alias_utama_buku, kategori, satuan,
        harga_jual_standar, stok_tersedia, stok_minimum, lokasi_rak
      FROM products
      WHERE is_archived = FALSE
        AND (
          nama_produk_standar ILIKE ANY($1::text[])
          OR COALESCE(alias_utama_buku, '') ILIKE ANY($1::text[])
          OR kategori ILIKE ANY($1::text[])
          OR COALESCE(deskripsi, '') ILIKE ANY($1::text[])
        )
      ORDER BY is_featured DESC, stok_tersedia DESC, product_id ASC
      LIMIT 3`,
      [patterns],
    );
    return rows.map(formatProductItem);
  } catch {
    const matched = [...productMap.values()].filter((item) => {
      const haystack = `${item.nama_produk_standar} ${item.alias_utama_buku || ''} ${item.kategori}`.toLowerCase();
      return keywords.some((kw) => haystack.includes(kw));
    });
    return matched.slice(0, 3);
  }
}

async function saveChatHistory(database, record) {
  await database.query(
    `INSERT INTO chat_histories (
      session_id, user_message, bot_reply, intent,
      is_out_of_context, is_fallback, product_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      record.sessionId,
      record.userMessage,
      record.botReply,
      record.intent ?? null,
      Boolean(record.isOutOfContext),
      Boolean(record.isFallback),
      record.productId ?? null,
    ],
  );
}

/**
 * Gateway chat publik Express -> FastAPI AI dengan konteks stok PostgreSQL & fallback aman.
 */
export function chatHandler(database = pool, aiCaller = callAiChatService) {
  return run(async (req, res) => {
    const {
      session_id: sessionId,
      message,
      product_id: rawProductId = null,
    } = req.body;
    const requestedProductId = rawProductId ? String(rawProductId).trim() : null;

    const [{ rows: productRows }, storeMeta] = await Promise.all([
      database.query(
        `SELECT
          product_id, nama_produk_standar, alias_utama_buku, kategori, satuan,
          harga_jual_standar, stok_tersedia, stok_minimum, lokasi_rak
        FROM products
        WHERE is_archived = FALSE
        ORDER BY is_featured DESC, product_id ASC`,
      ),
      loadStoreMeta(database),
    ]);

    const productsContext = productRows.map(formatProductItem);
    const productMap = new Map(productsContext.map((item) => [item.product_id, item]));
    const activeProductId = requestedProductId && productMap.has(requestedProductId)
      ? requestedProductId
      : null;

    try {
      const aiPayload = {
        message,
        session_id: sessionId,
        top_k: 3,
        products_context: productsContext,
      };
      if (requestedProductId) aiPayload.product_id = requestedProductId;

      const aiResponse = await aiCaller(aiPayload);
      const isOutOfContext = Boolean(aiResponse?.is_out_of_context);
      const isFallback = Boolean(aiResponse?.is_fallback);
      const intent = aiResponse?.intent ?? null;
      const reply = String(aiResponse?.reply || 'Berikut informasi produk yang ditemukan.');

      const rawProducts = Array.isArray(aiResponse?.products) ? aiResponse.products : [];
      const enrichedProducts = rawProducts.map((item) => (
        item?.product_id && productMap.has(item.product_id)
          ? productMap.get(item.product_id)
          : formatProductItem(item)
      ));

      const rawCta = aiResponse?.whatsapp_cta || {};
      const whatsappCta = buildWhatsappCta({
        show: rawCta.show ?? !isOutOfContext,
        phone: storeMeta.waPhone,
        label: rawCta.label,
        url: rawCta.url,
        storeName: storeMeta.storeName,
        intent,
        isFallback,
        products: enrichedProducts,
      });

      await saveChatHistory(database, {
        sessionId,
        userMessage: message,
        botReply: reply,
        intent,
        isOutOfContext,
        isFallback,
        productId: activeProductId,
      });

      const responseData = {
        session_id: sessionId,
        intent,
        confidence: aiResponse?.confidence ?? null,
        is_out_of_context: isOutOfContext,
        is_fallback: isFallback,
        reply,
        products: enrichedProducts,
        whatsapp_cta: whatsappCta,
      };

      if (aiResponse?.fallback_reason) {
        responseData.fallback_reason = aiResponse.fallback_reason;
      }

      return ok(
        res,
        isOutOfContext ? 'Pertanyaan di luar konteks toko' : 'Pertanyaan berhasil diproses',
        responseData,
      );
    } catch (error) {
      const fallbackProducts = await searchFallbackProducts(database, {
        message,
        activeProductId,
        productMap,
      });

      const fallbackReply = fallbackProducts.length > 0
        ? 'Asisten AI sedang sibuk sementara, tetapi kami menemukan produk yang cocok di katalog toko. Cek detail stok di bawah atau hubungi WhatsApp kami:'
        : 'Tenang, kamu tetap bisa cek ketersediaan barang langsung lewat katalog manual atau hubungi admin WhatsApp.';

      const whatsappCta = buildWhatsappCta({
        show: true,
        phone: storeMeta.waPhone,
        label: 'Hubungi WA',
        url: null,
        storeName: storeMeta.storeName,
        intent: null,
        isFallback: true,
        products: fallbackProducts,
      });

      await saveChatHistory(database, {
        sessionId,
        userMessage: message,
        botReply: fallbackReply,
        intent: null,
        isOutOfContext: false,
        isFallback: true,
        productId: activeProductId,
      });

      return res.status(503).json({
        status: 'error',
        message: 'Asisten AI sedang sibuk atau mengalami batas kuota sementara',
        data: {
          session_id: sessionId,
          intent: null,
          is_out_of_context: false,
          is_fallback: true,
          fallback_reason: error.message,
          reply: fallbackReply,
          products: fallbackProducts,
          whatsapp_cta: whatsappCta,
        },
      });
    }
  });
}

/**
 * Mengambil riwayat percakapan berpasangan (user & assistant) untuk suatu session_id.
 */
export function getChatHistoryHandler(database = pool) {
  return run(async (req, res) => {
    const { session_id: sessionId } = req.params;
    const limit = Number(req.query.limit || 50);

    const { rows } = await database.query(
      `SELECT
        id, session_id, user_message, bot_reply, intent,
        is_out_of_context, is_fallback, product_id, created_at
      FROM chat_histories
      WHERE session_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2`,
      [sessionId, limit],
    );

    const chronological = [...rows].reverse();
    const messages = [];
    chronological.forEach((row) => {
      const createdAt = row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at;

      messages.push({
        id: `${row.id}-user`,
        role: 'user',
        content: row.user_message,
        intent: row.intent ?? null,
        created_at: createdAt,
      });
      messages.push({
        id: `${row.id}-assistant`,
        role: 'assistant',
        content: row.bot_reply,
        intent: row.intent ?? null,
        is_out_of_context: Boolean(row.is_out_of_context),
        is_fallback: Boolean(row.is_fallback),
        created_at: createdAt,
      });
    });

    return ok(res, 'Riwayat chat berhasil diambil', {
      session_id: sessionId,
      messages,
    });
  });
}

const router = express.Router();
router.post('/', validate(chatRequestSchema, 'body'), chatHandler());
router.get(
  '/history/:session_id',
  validate(chatHistoryParamSchema, 'params'),
  validate(chatHistoryQuerySchema, 'query'),
  getChatHistoryHandler(),
);

export default router;
