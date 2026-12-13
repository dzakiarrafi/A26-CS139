-- Skema Database PostgreSQL Neon — Silungkang Musik (A26-CS139)
-- Diselaraskan dengan docs-qa/api-contract.md (v2) & ml-restock/Dataset/

CREATE TABLE IF NOT EXISTS products (
  product_id VARCHAR(20) PRIMARY KEY,
  nama_produk_standar VARCHAR(150) NOT NULL,
  alias_utama_buku VARCHAR(100),
  kategori VARCHAR(50) NOT NULL,
  satuan VARCHAR(30) NOT NULL DEFAULT 'Unit',
  harga_jual_standar INTEGER NOT NULL CHECK (harga_jual_standar >= 0),
  stok_tersedia INTEGER NOT NULL DEFAULT 0 CHECK (stok_tersedia >= 0),
  stok_minimum INTEGER NOT NULL DEFAULT 1 CHECK (stok_minimum >= 0),
  lokasi_rak VARCHAR(50),
  deskripsi TEXT,
  sumber_data VARCHAR(50) NOT NULL DEFAULT 'Input_Admin',
  image_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_kategori ON products (kategori);
CREATE INDEX IF NOT EXISTS idx_products_archived ON products (is_archived);

CREATE TABLE IF NOT EXISTS stock_movements (
  id SERIAL PRIMARY KEY,
  product_id VARCHAR(20) NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('masuk', 'keluar', 'penyesuaian')),
  jumlah INTEGER NOT NULL,
  stok_sesudah INTEGER NOT NULL CHECK (stok_sesudah >= 0),
  keterangan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements (product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS transactions (
  transaction_id VARCHAR(40) PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  product_id VARCHAR(20) NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
  qty_terjual INTEGER NOT NULL CHECK (qty_terjual >= 1),
  harga_satuan NUMERIC(14, 2) NOT NULL CHECK (harga_satuan >= 0),
  uang_masuk NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (uang_masuk >= 0),
  uang_keluar NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (uang_keluar >= 0),
  metode_bayar VARCHAR(40) NOT NULL DEFAULT 'Tunai',
  status_pembayaran VARCHAR(20) NOT NULL DEFAULT 'Lunas' CHECK (status_pembayaran IN ('Lunas', 'DP', 'Belum Bayar')),
  customer_name VARCHAR(100),
  customer_whatsapp VARCHAR(20),
  due_date DATE,
  notes TEXT,
  sumber_data VARCHAR(50) NOT NULL DEFAULT 'Input_Aplikasi',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_tanggal ON transactions (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_product ON transactions (product_id);

CREATE TABLE IF NOT EXISTS transaction_payments (
  id SERIAL PRIMARY KEY,
  transaction_id VARCHAR(40) NOT NULL REFERENCES transactions(transaction_id) ON DELETE CASCADE,
  jumlah_bayar NUMERIC(14, 2) NOT NULL CHECK (jumlah_bayar > 0),
  metode_bayar VARCHAR(40) NOT NULL,
  tanggal_bayar DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tx_payments_trx ON transaction_payments (transaction_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_histories (
  id SERIAL PRIMARY KEY,
  session_id VARCHAR(100) NOT NULL,
  user_message TEXT NOT NULL,
  bot_reply TEXT NOT NULL,
  intent VARCHAR(30),
  is_out_of_context BOOLEAN NOT NULL DEFAULT FALSE,
  is_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  product_id VARCHAR(20) REFERENCES products(product_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE chat_histories
  ADD COLUMN IF NOT EXISTS is_fallback BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_chat_histories_session ON chat_histories (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  nama VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'staff')),
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name VARCHAR(150) NOT NULL DEFAULT 'Silungkang Music & Sports',
  whatsapp_number VARCHAR(30) NOT NULL DEFAULT '',
  store_address TEXT NOT NULL DEFAULT '',
  store_description TEXT NOT NULL DEFAULT '',
  notify_low_stock BOOLEAN NOT NULL DEFAULT TRUE,
  notify_new_transaction BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
