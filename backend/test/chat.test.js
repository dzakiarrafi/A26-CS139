import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chatHandler,
  computeStockStatus,
  extractSearchKeywords,
  getChatHistoryHandler,
} from '../src/chat.js';

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

const SAMPLE_PRODUCTS = [
  {
    product_id: 'PRD-002',
    nama_produk_standar: 'Speaker Aktif Baretone 15 Inch',
    alias_utama_buku: 'Baretone',
    kategori: 'Speaker',
    satuan: 'Unit',
    harga_jual_standar: 2450000,
    stok_tersedia: 4,
    stok_minimum: 2,
    lokasi_rak: 'Rak-A2',
  },
  {
    product_id: 'PRD-017',
    nama_produk_standar: 'Gitar Akustik Yamaha F310',
    alias_utama_buku: 'Gitar F310',
    kategori: 'Gitar',
    satuan: 'Unit',
    harga_jual_standar: 1550000,
    stok_tersedia: 1,
    stok_minimum: 2,
    lokasi_rak: 'Rak-G1',
  },
];

test('computeStockStatus & extractSearchKeywords memformat status stok dan menyaring stopword', () => {
  assert.equal(computeStockStatus(0, 2), 'Habis');
  assert.equal(computeStockStatus(2, 2), 'Menipis');
  assert.equal(computeStockStatus(5, 2), 'Tersedia');

  const keywords = extractSearchKeywords('Bang, Speaker Baretone 15 inch masih ready? Harganya berapa?');
  assert.deepEqual(keywords, ['speaker', 'baretone', 'inch']);
});

test('chatHandler meneruskan products_context live, menyimpan chat_histories, dan mengembalikan 200', async () => {
  const insertedRows = [];
  let capturedAiPayload = null;

  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM products') && !sql.includes('ILIKE')) {
        return { rows: SAMPLE_PRODUCTS };
      }
      if (sql.includes('FROM store_settings')) {
        return {
          rows: [{ store_name: 'Silungkang Musik', whatsapp_number: '0851-5978-5585' }],
        };
      }
      if (sql.includes('INSERT INTO chat_histories')) {
        insertedRows.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };

  const mockAiCaller = async (payload) => {
    capturedAiPayload = payload;
    return {
      session_id: payload.session_id,
      intent: 'tanya_produk',
      confidence: 0.94,
      is_out_of_context: false,
      is_fallback: false,
      reply: 'Speaker Aktif Baretone 15 Inch masih ready ya, stok 4 Unit.',
      products: [{ ...SAMPLE_PRODUCTS[0], status_stok: 'Tersedia' }],
      whatsapp_cta: {
        show: true,
        phone: '6285159785585',
        label: 'Pesan via WA',
        url: 'https://wa.me/6285159785585?text=Halo',
      },
    };
  };

  const res = createResponse();
  await chatHandler(mockDb, mockAiCaller)(
    {
      body: {
        session_id: 'sess-12345678',
        message: 'Bang, Speaker Baretone 15 inch masih ready?',
        product_id: 'PRD-002',
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.intent, 'tanya_produk');
  assert.equal(res.body.data.is_fallback, false);
  assert.equal(capturedAiPayload.products_context.length, 2);
  assert.equal(capturedAiPayload.products_context[1].status_stok, 'Menipis');
  assert.equal(insertedRows.length, 1);
  assert.equal(insertedRows[0][0], 'sess-12345678');
  assert.equal(insertedRows[0][5], false);
  assert.equal(insertedRows[0][6], 'PRD-002');
});

test('chatHandler mencatat pertanyaan out-of-context dan mengembalikan guardrail 200', async () => {
  const insertedRows = [];
  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM products')) return { rows: SAMPLE_PRODUCTS };
      if (sql.includes('FROM store_settings')) return { rows: [] };
      if (sql.includes('INSERT INTO chat_histories')) {
        insertedRows.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };

  const mockAiCaller = async () => ({
    intent: 'lainnya',
    confidence: 0.45,
    is_out_of_context: true,
    is_fallback: false,
    reply: 'Maaf, saya khusus membantu informasi produk di Silungkang Musik Padang.',
    products: [],
    whatsapp_cta: { show: false, phone: '6285159785585', label: 'Hubungi WA', url: 'https://wa.me/6285159785585' },
  });

  const res = createResponse();
  await chatHandler(mockDb, mockAiCaller)(
    {
      body: {
        session_id: 'sess-ooc-1234',
        message: 'Siapa presiden Indonesia sekarang?',
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.message, 'Pertanyaan di luar konteks toko');
  assert.equal(res.body.data.is_out_of_context, true);
  assert.equal(res.body.data.whatsapp_cta.show, false);
  assert.equal(insertedRows[0][4], true);
});

test('chatHandler fallback ke pencarian katalog PostgreSQL ILIKE saat AI timeout/error dan mengembalikan 503', async () => {
  const insertedRows = [];
  const mockDb = {
    async query(sql, params) {
      if (sql.includes('ILIKE ANY')) {
        return { rows: [SAMPLE_PRODUCTS[0]] };
      }
      if (sql.includes('FROM products')) {
        return { rows: SAMPLE_PRODUCTS };
      }
      if (sql.includes('FROM store_settings')) {
        return { rows: [{ store_name: 'Silungkang Musik', whatsapp_number: '0812-3333-4444' }] };
      }
      if (sql.includes('INSERT INTO chat_histories')) {
        insertedRows.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };

  const timeoutCaller = async () => {
    throw new Error('The operation was aborted due to timeout');
  };

  const res = createResponse();
  await chatHandler(mockDb, timeoutCaller)(
    {
      body: {
        session_id: 'sess-timeout-1',
        message: 'Apakah speaker baretone tersedia?',
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.status, 'error');
  assert.equal(res.body.data.is_fallback, true);
  assert.equal(res.body.data.products.length, 1);
  assert.equal(res.body.data.products[0].product_id, 'PRD-002');
  assert.equal(res.body.data.whatsapp_cta.show, true);
  assert.equal(res.body.data.whatsapp_cta.phone, '6281233334444');
  assert.equal(insertedRows[0][5], true);
});

test('getChatHistoryHandler mengembalikan riwayat percakapan kronologis berpasangan', async () => {
  const mockDb = {
    async query() {
      return {
        rows: [
          {
            id: 2,
            session_id: 'sess-hist-1',
            user_message: 'Cek gitar F310',
            bot_reply: 'Tersisa 1 unit di Rak-G1',
            intent: 'tanya_produk',
            is_out_of_context: false,
            is_fallback: false,
            created_at: new Date('2026-12-13T09:10:00.000Z'),
          },
          {
            id: 1,
            session_id: 'sess-hist-1',
            user_message: 'Halo kak',
            bot_reply: 'Halo! Ada yang bisa dibantu?',
            intent: 'lainnya',
            is_out_of_context: false,
            is_fallback: false,
            created_at: new Date('2026-12-13T09:05:00.000Z'),
          },
        ],
      };
    },
  };

  const res = createResponse();
  await getChatHistoryHandler(mockDb)(
    { params: { session_id: 'sess-hist-1' }, query: { limit: 50 } },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.session_id, 'sess-hist-1');
  assert.equal(res.body.data.messages.length, 4);
  assert.equal(res.body.data.messages[0].role, 'user');
  assert.equal(res.body.data.messages[0].content, 'Halo kak');
  assert.equal(res.body.data.messages[3].role, 'assistant');
  assert.equal(res.body.data.messages[3].content, 'Tersisa 1 unit di Rak-G1');
});

test('chatHandler mengosongkan products dan menampilkan CTA WhatsApp saat intent keluhan', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products')) return { rows: SAMPLE_PRODUCTS };
      if (sql.includes('FROM store_settings')) return { rows: [] };
      return { rows: [] };
    },
  };

  const mockAiCaller = async () => ({
    intent: 'keluhan',
    confidence: 0.96,
    is_out_of_context: false,
    is_fallback: false,
    reply: 'Mohon maaf atas kendala yang Anda alami. Hubungi admin kami via WhatsApp:',
    products: [{ ...SAMPLE_PRODUCTS[1], status_stok: 'Menipis' }],
    whatsapp_cta: {
      show: true,
      phone: '6285159785585',
      label: 'Laporkan via WhatsApp',
      url: 'https://wa.me/6285159785585?text=Keluhan',
    },
  });

  const res = createResponse();
  await chatHandler(mockDb, mockAiCaller)(
    {
      body: {
        session_id: 'sess-keluhan-1',
        message: 'Gitar yang saya beli bermasalah',
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.intent, 'keluhan');
  assert.deepEqual(res.body.data.products, []);
  assert.equal(res.body.data.whatsapp_cta.show, true);
  assert.equal(res.body.data.whatsapp_cta.label, 'Laporkan via WhatsApp');
});

test('chatHandler mengoreksi keluhan singkat (drum rusak), sapaan, dan penolakan OOC agar tidak bocor kartu produk', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products')) return { rows: SAMPLE_PRODUCTS };
      if (sql.includes('FROM store_settings')) {
        return { rows: [{ store_name: 'Silungkang Musik', whatsapp_number: '0851-5978-5585', store_address: 'Jl. Permindo No. 36, Padang' }] };
      }
      return { rows: [] };
    },
  };

  // Case 1: "drum saya rusak" misclassified as pemesanan -> forced to keluhan + products=[]
  const resComplaint = createResponse();
  await chatHandler(mockDb, async () => ({
    intent: 'pemesanan',
    is_out_of_context: false,
    reply: 'Silakan pesan ke WhatsApp:',
    products: [{ ...SAMPLE_PRODUCTS[0], status_stok: 'Tersedia' }],
    whatsapp_cta: { show: true },
  }))(
    { body: { session_id: 'sess-g1', message: 'drum saya rusak' } },
    resComplaint,
    (err) => { throw err; },
  );
  assert.equal(resComplaint.body.data.intent, 'keluhan');
  assert.deepEqual(resComplaint.body.data.products, []);
  assert.equal(resComplaint.body.data.whatsapp_cta.label, 'Laporkan via WhatsApp');

  // Case 2: "selamat malam" misclassified as OOC -> forced to greeting
  const resGreet = createResponse();
  await chatHandler(mockDb, async () => ({
    intent: 'lainnya',
    is_out_of_context: true,
    reply: 'Maaf, saya khusus membantu informasi produk.',
    products: [],
    whatsapp_cta: { show: false },
  }))(
    { body: { session_id: 'sess-g2', message: 'selamat malam' } },
    resGreet,
    (err) => { throw err; },
  );
  assert.equal(resGreet.body.data.is_out_of_context, false);
  assert.match(resGreet.body.data.reply, /Selamat datang di Silungkang Musik/);
  assert.equal(resGreet.body.data.whatsapp_cta.show, true);

  // Case 3: "ada kompor ga" returns OOC refusal phrase + random products -> stripped to products=[] & is_out_of_context=true
  const resKompor = createResponse();
  await chatHandler(mockDb, async () => ({
    intent: 'tanya_produk',
    is_out_of_context: false,
    reply: 'Maaf, saya khusus membantu informasi produk, stok, dan pemesanan alat musik di Silungkang Musik Padang.',
    products: SAMPLE_PRODUCTS,
    whatsapp_cta: { show: true },
  }))(
    { body: { session_id: 'sess-g3', message: 'ada kompor ga' } },
    resKompor,
    (err) => { throw err; },
  );
  assert.equal(resKompor.body.data.is_out_of_context, true);
  assert.deepEqual(resKompor.body.data.products, []);
  assert.equal(resKompor.body.data.whatsapp_cta.show, false);

  // Case 4: "Speaker Baretone 15 inch" mentions only PRD-002 -> filters out unmentioned PRD-017
  const resBaretone = createResponse();
  await chatHandler(mockDb, async () => ({
    intent: 'tanya_produk',
    is_out_of_context: false,
    reply: 'Halo! Speaker Aktif Baretone 15 Inch masih ready ya. Hubungi [WhatsApp PIC Silungkang Musik].',
    products: SAMPLE_PRODUCTS,
    whatsapp_cta: { show: true },
  }))(
    { body: { session_id: 'sess-g4', message: 'Speaker Baretone 15 inch ready?' } },
    resBaretone,
    (err) => { throw err; },
  );
  assert.equal(resBaretone.body.data.products.length, 1);
  assert.equal(resBaretone.body.data.products[0].product_id, 'PRD-002');
  assert.equal(resBaretone.body.data.reply.includes('[WhatsApp'), false);
});
