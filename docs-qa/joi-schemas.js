/**
 * Skema Validasi Joi untuk REST API (/api/v1/*) — Silungkang Musik (A26-CS139)
 *
 * File referensi siap pakai untuk backend Express (ESM).
 * Catatan: Untuk menggunakan file ini di backend/, pastikan dependensi `joi` sudah terpasang:
 *   npm install joi
 */
import Joi from 'joi';

export const PRODUCT_CATEGORIES = [
  'Gitar',
  'Keyboard',
  'Drum',
  'Speaker',
  'Kabel & Konektor',
  'Aksesoris & Part',
];

export const PRODUCT_CATEGORY_QUERY_VALUES = [
  ...PRODUCT_CATEGORIES,
  'Audio',
  'Aksesoris',
];

export const PRODUCT_UNITS = ['Unit', 'Roll', 'Set', 'Pcs', 'Pasang'];
export const STOCK_STATUSES = ['Tersedia', 'Menipis', 'Habis'];
export const PAYMENT_METHODS = ['Tunai', 'Transfer Mandiri', 'Tidak Tercatat'];
export const PAYMENT_STATUSES = ['Lunas', 'DP', 'Belum Bayar'];
export const RESTOCK_PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];

const PRODUCT_ID_PATTERN = /^PRD-\d{3,}$/;
const TRANSACTION_ID_PATTERN = /^[A-Za-z0-9_-]{3,40}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 1. Auth (Opsional untuk akses Admin)
 */
export const loginSchema = Joi.object({
  username: Joi.string().trim().min(3).max(50).required(),
  password: Joi.string().min(6).max(100).required(),
});

/**
 * 2. Products (/api/v1/products)
 */
export const productParamSchema = Joi.object({
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).required().messages({
    'string.pattern.base': '"product_id" harus berformat seperti PRD-001',
  }),
});

export const productQuerySchema = Joi.object({
  search: Joi.string().trim().max(100).allow('').optional(),
  kategori: Joi.string().valid(...PRODUCT_CATEGORY_QUERY_VALUES).optional(),
  status_stok: Joi.string().valid(...STOCK_STATUSES).optional(),
  is_featured: Joi.boolean().optional(),
  is_archived: Joi.boolean().optional(),
  sort_by: Joi.string()
    .valid('product_id', 'nama_produk_standar', 'harga_jual_standar', 'stok_tersedia')
    .default('product_id'),
  order: Joi.string().valid('asc', 'desc').default('asc'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(12),
});

export const createProductSchema = Joi.object({
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).optional().messages({
    'string.pattern.base': '"product_id" harus berformat seperti PRD-001',
  }),
  nama_produk_standar: Joi.string().trim().min(2).max(150).required(),
  alias_utama_buku: Joi.string().trim().max(100).allow('', null).optional(),
  kategori: Joi.string().valid(...PRODUCT_CATEGORIES).required(),
  satuan: Joi.string().valid(...PRODUCT_UNITS).required(),
  harga_jual_standar: Joi.number().integer().min(0).required(),
  stok_tersedia: Joi.number().integer().min(0).required(),
  stok_minimum: Joi.number().integer().min(0).default(1),
  lokasi_rak: Joi.string().trim().max(50).allow('', null).optional(),
  deskripsi: Joi.string().trim().max(1000).allow('', null).optional(),
  sumber_data: Joi.string()
    .valid('Primer_UMKM', 'Sintetis_Tim', 'Input_Admin')
    .default('Input_Admin'),
  image_url: Joi.string().uri().allow('', null).optional(),
  is_featured: Joi.boolean().default(false),
  is_archived: Joi.boolean().default(false),
});

export const updateProductSchema = Joi.object({
  expected_stok: Joi.number().integer().min(0).optional(),
  nama_produk_standar: Joi.string().trim().min(2).max(150).required(),
  alias_utama_buku: Joi.string().trim().max(100).allow('', null).optional(),
  kategori: Joi.string().valid(...PRODUCT_CATEGORIES).required(),
  satuan: Joi.string().valid(...PRODUCT_UNITS).required(),
  harga_jual_standar: Joi.number().integer().min(0).required(),
  stok_tersedia: Joi.number().integer().min(0).required(),
  stok_minimum: Joi.number().integer().min(0).required(),
  lokasi_rak: Joi.string().trim().max(50).allow('', null).optional(),
  deskripsi: Joi.string().trim().max(1000).allow('', null).optional(),
  image_url: Joi.string().uri().allow('', null).optional(),
  is_featured: Joi.boolean().optional(),
  is_archived: Joi.boolean().optional(),
  keterangan: Joi.string().trim().max(250).allow('', null).optional(),
});

export const patchProductSchema = Joi.object({
  expected_stok: Joi.number().integer().min(0).optional(),
  nama_produk_standar: Joi.string().trim().min(2).max(150),
  alias_utama_buku: Joi.string().trim().max(100).allow('', null),
  kategori: Joi.string().valid(...PRODUCT_CATEGORIES),
  satuan: Joi.string().valid(...PRODUCT_UNITS),
  harga_jual_standar: Joi.number().integer().min(0),
  stok_tersedia: Joi.number().integer().min(0),
  stok_minimum: Joi.number().integer().min(0),
  lokasi_rak: Joi.string().trim().max(50).allow('', null),
  deskripsi: Joi.string().trim().max(1000).allow('', null),
  image_url: Joi.string().uri().allow('', null),
  is_featured: Joi.boolean(),
  is_archived: Joi.boolean(),
  keterangan: Joi.string().trim().max(250).allow('', null),
}).min(1);

/**
 * 3. Transactions (/api/v1/transactions) — 1 transaksi = 1 item produk
 */
export const transactionParamSchema = Joi.object({
  transaction_id: Joi.string().trim().pattern(TRANSACTION_ID_PATTERN).required().messages({
    'string.pattern.base': '"transaction_id" harus berformat seperti TRX-20261127-0001',
  }),
});

export const transactionQuerySchema = Joi.object({
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).optional(),
  metode_bayar: Joi.string().valid(...PAYMENT_METHODS).optional(),
  status_pembayaran: Joi.string().valid(...PAYMENT_STATUSES).optional(),
  start_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  end_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
}).custom((value, helpers) => {
  if (value.start_date && value.end_date && value.end_date < value.start_date) {
    return helpers.message('"end_date" tidak boleh lebih awal dari "start_date"');
  }
  return value;
});

export const createTransactionSchema = Joi.object({
  tanggal: Joi.string().pattern(ISO_DATE_PATTERN).optional().messages({
    'string.pattern.base': '"tanggal" harus berformat YYYY-MM-DD',
  }),
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).required().messages({
    'string.pattern.base': '"product_id" harus berformat seperti PRD-001',
  }),
  qty_terjual: Joi.number().integer().min(1).required(),
  harga_satuan: Joi.number().min(0).optional(),
  uang_masuk: Joi.number().min(0).optional(),
  uang_keluar: Joi.number().min(0).default(0),
  metode_bayar: Joi.string().valid('Tunai', 'Transfer Mandiri').required(),
  status_pembayaran: Joi.string().valid(...PAYMENT_STATUSES).default('Lunas'),
  customer_name: Joi.string().trim().max(100).allow('', null).optional(),
  customer_whatsapp: Joi.string().trim().max(20).allow('', null).optional(),
  due_date: Joi.string().pattern(ISO_DATE_PATTERN).allow(null).optional().messages({
    'string.pattern.base': '"due_date" harus berformat YYYY-MM-DD',
  }),
  notes: Joi.string().trim().max(500).allow('', null).optional(),
});

export const createPaymentSchema = Joi.object({
  jumlah_bayar: Joi.number().min(1).required(),
  metode_bayar: Joi.string().valid('Tunai', 'Transfer Mandiri').required(),
  tanggal_bayar: Joi.string().pattern(ISO_DATE_PATTERN).optional().messages({
    'string.pattern.base': '"tanggal_bayar" harus berformat YYYY-MM-DD',
  }),
  notes: Joi.string().trim().max(500).allow('', null).optional(),
});

export const stockMovementQuerySchema = Joi.object({
  jenis: Joi.string().valid('masuk', 'keluar', 'penyesuaian').optional(),
  start_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  end_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
}).custom((value, helpers) => {
  if (value.start_date && value.end_date && value.end_date < value.start_date) {
    return helpers.message('"end_date" tidak boleh lebih awal dari "start_date"');
  }
  return value;
});

/**
 * 4. Chat AI (/api/v1/chat)
 */
export const chatRequestSchema = Joi.object({
  session_id: Joi.string().trim().min(8).max(100).required(),
  message: Joi.string().trim().min(1).max(500).required().messages({
    'string.empty': 'Pesan tidak boleh kosong',
    'string.max': 'Pesan maksimal 500 karakter',
  }),
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).optional().allow(null, ''),
});

export const chatHistoryParamSchema = Joi.object({
  session_id: Joi.string().trim().min(8).max(100).required(),
});

export const chatHistoryQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(50),
});

/**
 * 5. Analytics & Restock DS (/api/v1/analytics)
 */
export const analyticsSummaryQuerySchema = Joi.object({
  start_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  end_date: Joi.string().pattern(ISO_DATE_PATTERN).optional(),
  kategori: Joi.string().valid(...PRODUCT_CATEGORY_QUERY_VALUES).optional(),
}).custom((value, helpers) => {
  if (value.start_date && value.end_date && value.end_date < value.start_date) {
    return helpers.message('"end_date" tidak boleh lebih awal dari "start_date"');
  }
  return value;
});

export const restockPriorityQuerySchema = Joi.object({
  prioritas: Joi.string().valid(...RESTOCK_PRIORITIES).optional(),
  kategori: Joi.string().valid(...PRODUCT_CATEGORY_QUERY_VALUES).optional(),
  sort_by: Joi.string()
    .valid('days_of_supply', 'stok_tersedia', 'sales_velocity')
    .default('days_of_supply'),
  order: Joi.string().valid('asc', 'desc').default('asc'),
});

export const csvTransactionRowSchema = Joi.object({
  transaction_id: Joi.string().trim().pattern(TRANSACTION_ID_PATTERN).required(),
  tanggal: Joi.string().pattern(ISO_DATE_PATTERN).required(),
  product_id: Joi.string().trim().pattern(PRODUCT_ID_PATTERN).required(),
  qty_terjual: Joi.number().integer().min(1).required(),
  harga_satuan: Joi.number().min(0).required(),
  uang_masuk: Joi.number().min(0).required(),
  uang_keluar: Joi.number().min(0).required(),
  metode_bayar: Joi.string().valid(...PAYMENT_METHODS).required(),
  status_pembayaran: Joi.string().valid(...PAYMENT_STATUSES).required(),
  sumber_data: Joi.string().trim().max(50).default('Upload_CSV'),
});
