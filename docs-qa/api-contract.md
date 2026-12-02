# Kontrak REST API (`/api/v1/*`) & Skema Validasi Joi — Silungkang Musik (A26-CS139)

> **Referensi Issue:** `A26-25` — *[Fatur] Susun & sepakati dokumen Kontrak API (/api/v1/*) dan validasi skema Joi*  
> **Sub-issue dari:** `A26-5` — *[Azis] Desain mockup antarmuka web & katalog publik di Figma*  
> **Target Implementasi:** Backend Express (`backend/`) ↔ Frontend React (`frontend/`), AI Service FastAPI (`ai-chatbot/`), & Modul Analitik DS (`ml-restock/`)  
> **File Terkait:** [`docs-qa/joi-schemas.js`](./joi-schemas.js)

---

## Daftar Isi
1. [Konvensi Umum & Base URL](#1-konvensi-umum--base-url)
2. [Standar Envelope JSON & Kode HTTP](#2-standar-envelope-json--kode-http)
3. [Akses Publik vs Admin & Autentikasi](#3-akses-publik-vs-admin--autentikasi)
4. [Endpoint 1: `/api/v1/products`](#4-endpoint-1-apiv1products)
5. [Endpoint 2: `/api/v1/transactions`](#5-endpoint-2-apiv1transactions)
6. [Endpoint 3: `/api/v1/chat`](#6-endpoint-3-apiv1chat)
7. [Endpoint 4: `/api/v1/analytics`](#7-endpoint-4-apiv1analytics)
8. [Ringkasan Skema Validasi Joi](#8-ringkasan-skema-validasi-joi)

> **Changelog v2 (30 Nov 2026):** Penambahan berdasarkan review ketua kelompok — `deskripsi` & `is_archived` di `/products`; `Belum Bayar` di `PAYMENT_STATUSES`; field `customer_name`, `customer_whatsapp`, `due_date`, `notes` di `/transactions`; endpoint `POST /transactions/:id/payments` (cicilan/pelunasan); endpoint `GET /products/:id/stock-movements` (modal riwayat stok).  
> **Changelog v3 (1 Des 2026):** Penyelarasan Bagian 7 (`/api/v1/analytics/restock-priorities`) dengan layanan ML Restock FastAPI (`ml-restock/API/main.py` di `https://api-ml.dzakilabs.my.id/`): penambahan kontrak internal `Express → ML FastAPI` (12 fitur `POST /predict` & `POST /predict-batch` dengan batas `max_length=100`), proteksi header `X-API-Key` (`ML_API_KEY`), spesifikasi agregasi mingguan 4 minggu untuk `std_qty_30d` & fitur rolling, penyeragaman field response `stok_tersedia`, skala `probabilitas` menjadi persen `0–100`, serta penanganan *fallback*/error jika ML API tidak tersedia.

---

## 1. Konvensi Umum & Base URL

- **Base Path:** `/api/v1`
  - Lokal Development: `http://localhost:5000/api/v1`
  - Production (Render): `https://<backend-domain>/api/v1`
- **Format Body:** `application/json` (kecuali unggah CSV pada `/api/v1/analytics/import-csv` yang menggunakan `multipart/form-data`).
- **Penamaan Field:** `snake_case` agar konsisten dengan struktur kolom PostgreSQL (Neon) dan dataset bersih di [`ml-restock/Dataset/`](../ml-restock/Dataset/) serta knowledge base RAG di [`ai-chatbot/CYCLE 1/`](../ai-chatbot/CYCLE%201/).
- **Format Tanggal & Waktu:**
  - Tanggal transaksi / filter query: `YYYY-MM-DD` (ISO 8601 date, mis. `2026-11-27`).
  - Timestamp record: ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **Zona Kontak WhatsApp Toko (PIC UMKM):**
  - Nomor PIC (Bapak Abiyyul Aziz): `085159785585` / format internasional `6285159785585`.

---

## 2. Standar Envelope JSON & Kode HTTP

Seluruh endpoint `/api/v1/*` menggunakan struktur response seragam agar interceptor Axios di Frontend dan middleware error di Express dapat menanganinya secara konsisten.

### 2.1 Response Sukses (`200 OK` / `201 Created`)

```json
{
  "status": "success",
  "message": "Daftar produk berhasil diambil",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 12,
    "total": 18,
    "total_pages": 2
  }
}
```
*(Properti `meta` bersifat opsional dan disertakan pada endpoint bertipe daftar/paginasi).*

### 2.2 Response Gagal Validasi / Client Error (`4xx`)

```json
{
  "status": "fail",
  "message": "Validasi input gagal",
  "errors": [
    {
      "field": "stok_tersedia",
      "message": "\"stok_tersedia\" harus berupa bilangan bulat minimal 0"
    }
  ]
}
```

### 2.3 Response Server / Downstream Error (`5xx`)

```json
{
  "status": "error",
  "message": "Terjadi kesalahan internal pada server"
}
```

### 2.4 Daftar Status Code HTTP yang Disepakati

| Kode HTTP | Nilai `status` | Kapan Digunakan |
| :---: | :---: | :--- |
| `200` | `"success"` | Permintaan `GET`, `PUT`, `PATCH`, `DELETE`, atau `POST /chat` berhasil diproses. |
| `201` | `"success"` | Resource baru berhasil dibuat (`POST /products`, `POST /transactions`). |
| `400` | `"fail"` | Validasi skema **Joi** gagal (input kosong, tipe salah, angka negatif, format tanggal invalid) atau file CSV invalid. |
| `401` | `"fail"` | Token `Authorization: Bearer <token>` tidak ada, tidak valid, atau kedaluwarsa pada endpoint Admin. |
| `403` | `"fail"` | Token valid namun role bukan `admin`/`staff`. |
| `404` | `"fail"` | Resource (`product_id`, `transaction_id`, `session_id`) tidak ditemukan. |
| `409` | `"fail"` | Konflik bisnis: misal `qty_terjual` melebihi `stok_tersedia`, atau duplikasi `product_id`. |
| `503` | `"error"` | Layanan AI (FastAPI/Gemini API) timeout atau mencapai rate limit (*disertai fallback jika relevan*). |
| `500` | `"error"` | Kesalahan tak terduga pada server atau database PostgreSQL. |

---

## 3. Akses Publik vs Admin & Autentikasi

Sesuai alur pengguna pada Project Plan:
- **Akses Publik (tanpa login):** Katalog produk & Asisten Cerdas AI untuk calon pelanggan.
  - `GET /api/v1/products`
  - `GET /api/v1/products/:product_id`
  - `POST /api/v1/chat`
  - `GET /api/v1/chat/history/:session_id`
- **Akses Admin / Staf UMKM (wajib header `Authorization: Bearer <token>`):**
  - `POST /api/v1/products`, `PUT /api/v1/products/:product_id`, `PATCH /api/v1/products/:product_id`, `DELETE /api/v1/products/:product_id`
  - `GET /api/v1/transactions`, `GET /api/v1/transactions/:transaction_id`, `POST /api/v1/transactions`
  - `GET /api/v1/analytics/summary`, `GET /api/v1/analytics/restock-priorities`, `POST /api/v1/analytics/import-csv`

### Opsional Endpoint Login Admin (`POST /api/v1/auth/login`)
Untuk mendukung mode pengembangan & demo cepat, middleware autentikasi dapat memiliki *feature flag* di `.env` (mis. `AUTH_ENABLED=true|false` saat tahap integrasi awal Minggu 2).

- **Request Body:**
```json
{
  "username": "admin_silungkang",
  "password": "password123"
}
```
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Login berhasil",
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "token_type": "Bearer",
    "expires_in": "12h",
    "user": {
      "username": "admin_silungkang",
      "nama": "Staf Operasional Silungkang Musik",
      "role": "admin"
    }
  }
}
```

---

## 4. Endpoint 1: `/api/v1/products`

Mengelola data inventaris produk alat musik & suku cadang (`clean_master_produk.csv`) serta melayani katalog publik pada Figma.

### 4.1 Penyelarasan Kategori Dataset vs Mockup Figma

Kategori baku pada dataset & database menggunakan 6 nilai resmi:
- `Gitar`
- `Keyboard`
- `Drum`
- `Speaker`
- `Kabel & Konektor`
- `Aksesoris & Part`

Pada mockup Figma, chip filter katalog menampilkan `Semua Produk`, `Gitar`, `Keyboard`, `Drum`, `Audio`, `Aksesoris`. Oleh karena itu, parameter query `?kategori=` mendukung:
- Nama kategori baku dataset (`Speaker`, `Kabel & Konektor`, `Aksesoris & Part`, dll.), **atau**
- Alias grup UI Figma: `Audio` (dipetakan backend ke `Speaker` + `Kabel & Konektor`) dan `Aksesoris` (dipetakan ke `Aksesoris & Part`).

### 4.2 Nilai Enum & Atribut Produk

- **`satuan`:** `Unit`, `Roll`, `Set`, `Pcs`, `Pasang`
- **`sumber_data`:** `Primer_UMKM`, `Sintetis_Tim` (default untuk input baru dari admin: `Primer_UMKM` atau `Input_Admin`)
- **`status_stok` (computed field di response):**
  - `"Habis"` jika `stok_tersedia === 0`
  - `"Menipis"` jika `stok_tersedia > 0 && stok_tersedia <= stok_minimum`
  - `"Tersedia"` jika `stok_tersedia > stok_minimum`
- **Field Opsional Tambahan (sesuai review Figma):**
  - `deskripsi` (string | null): Deskripsi panjang produk untuk halaman detail di Figma.
  - `is_archived` (boolean, default `false`): Produk yang diarsipkan tidak muncul di katalog publik tetapi riwayat transaksinya tetap terjaga. Filter `?is_archived=false` otomatis diterapkan pada `GET /api/v1/products` untuk akses publik.

### 4.3 `GET /api/v1/products` (Publik)

Mengambil daftar produk dengan filter, pencarian, pengurutan, dan paginasi.

- **Query Parameters (divalidasi Joi):**
  - `search` (string, opsional): Cari pada `nama_produk_standar`, `alias_utama_buku`, atau `product_id` (case-insensitive).
  - `kategori` (string, opsional): Salah satu dari `Gitar`, `Keyboard`, `Drum`, `Speaker`, `Kabel & Konektor`, `Aksesoris & Part`, `Audio`, `Aksesoris`.
  - `status_stok` (string, opsional): `Tersedia` | `Menipis` | `Habis`.
  - `is_featured` (boolean, opsional): `true` | `false` (untuk section *Produk Pilihan* di Beranda Figma).
  - `is_archived` (boolean, opsional): `true` | `false` (default `false` untuk akses publik; admin dapat mengirim `?is_archived=true` untuk melihat produk yang diarsipkan).
  - `sort_by` (string, opsional, default `product_id`): `product_id` | `nama_produk_standar` | `harga_jual_standar` | `stok_tersedia`.
  - `order` (string, opsional, default `asc`): `asc` | `desc`.
  - `page` (integer, opsional, default `1`, min `1`).
  - `limit` (integer, opsional, default `12`, min `1`, max `100`).

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Daftar produk berhasil diambil",
  "data": [
    {
      "product_id": "PRD-002",
      "nama_produk_standar": "Speaker Aktif Baretone 15 Inch",
      "alias_utama_buku": "Baretone",
      "kategori": "Speaker",
      "satuan": "Unit",
      "harga_jual_standar": 2450000,
      "stok_tersedia": 4,
      "stok_minimum": 2,
      "status_stok": "Tersedia",
      "lokasi_rak": "Rak-A2",
      "deskripsi": null,
      "sumber_data": "Primer_UMKM",
      "image_url": null,
      "is_featured": true,
      "is_archived": false,
      "updated_at": "2026-11-27T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 12,
    "total": 18,
    "total_pages": 2
  }
}
```

### 4.4 `GET /api/v1/products/:product_id` (Publik)

Mengambil detail 1 produk (termasuk `product_id` berpola `PRD-XXX`) untuk halaman Detail Produk di Figma.

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Detail produk berhasil diambil",
  "data": {
    "product_id": "PRD-017",
    "nama_produk_standar": "Gitar Akustik Yamaha F310",
    "alias_utama_buku": "Gitar",
    "kategori": "Gitar",
    "satuan": "Unit",
    "harga_jual_standar": 1550000,
    "stok_tersedia": 3,
    "stok_minimum": 2,
    "status_stok": "Tersedia",
    "lokasi_rak": "Rak-G1",
    "deskripsi": "Gitar akustik entry-level berkualitas tinggi dari Yamaha, cocok untuk pemula maupun penggemar musik.",
    "sumber_data": "Sintetis_Tim",
    "image_url": null,
    "is_featured": true,
    "is_archived": false,
    "whatsapp_url": "https://wa.me/6285159785585?text=Halo%20Silungkang%20Musik%2C%20saya%20ingin%20tanya%20produk%20Gitar%20Akustik%20Yamaha%20F310%20(PRD-017)",
    "created_at": "2026-11-20T08:00:00.000Z",
    "updated_at": "2026-11-27T10:00:00.000Z"
  }
}
```

### 4.5 `POST /api/v1/products` (Admin)

Menambahkan produk baru ke database PostgreSQL. Jika `product_id` tidak dikirim oleh client, backend otomatis men-generate kode berurutan berikutnya (mis. `PRD-019`).

- **Request Body (divalidasi Joi):**
```json
{
  "product_id": "PRD-019",
  "nama_produk_standar": "Gitar Yamaha F310 Natural",
  "alias_utama_buku": "F310",
  "kategori": "Gitar",
  "satuan": "Unit",
  "harga_jual_standar": 1500000,
  "stok_tersedia": 5,
  "stok_minimum": 2,
  "lokasi_rak": "Rak-G1",
  "image_url": "https://example.com/images/f310.png",
  "is_featured": false,
  "deskripsi": "Gitar akustik natural dengan finishing elegan.",
  "is_archived": false
}
```
- **Response (`201 Created`):** Mengembalikan objek produk baru dengan `status_stok`.
- **Error Validasi (`400 Bad Request`):** Misal `nama_produk_standar` kosong atau `stok_tersedia: -3` (sesuai skenario uji di Project Plan).

### 4.6 `PUT /api/v1/products/:product_id` & `PATCH /api/v1/products/:product_id` (Admin)

- `PUT`: Pembaruan data lengkap produk (wajib menyertakan seluruh field utama produk kecuali `product_id`).
- `PATCH`: Pembaruan parsial (misal hanya mengubah `stok_tersedia`, `harga_jual_standar`, `stok_minimum`, `lokasi_rak`, `is_featured`, `is_archived`, atau `deskripsi` — minimal 1 field dikirim).
- Field opsional `keterangan` (string | null, maks 250 karakter): dicatat ke riwayat `stock_movements` apabila `stok_tersedia` ikut diperbarui.
- **Response (`200 OK`):** Mengembalikan objek produk yang telah diperbarui.
- **Kontrol konflik stok:** `expected_stok` opsional (integer >= 0) berisi stok saat formulir dibuka. Jika berbeda dari stok database saat penyimpanan, API mengembalikan `409 Conflict` tanpa mengubah produk atau riwayat. UI harus memuat ulang data sebelum mencoba lagi.

### 4.8 `GET /api/v1/products/:product_id/stock-movements` (Admin)

Mengambil riwayat pergerakan stok suatu produk (stok masuk dari restock, penyesuaian manual, atau pemotongan dari transaksi) untuk ditampilkan pada modal riwayat stok di Figma.

- **Query Parameters (opsional):**
  - `start_date`, `end_date` (`YYYY-MM-DD`)
  - `jenis` (`masuk` | `keluar` | `penyesuaian`, opsional)
  - `page` (integer, default `1`), `limit` (integer, default `20`, max `100`)

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Riwayat stok berhasil diambil",
  "data": {
    "product_id": "PRD-002",
    "nama_produk_standar": "Speaker Aktif Baretone 15 Inch",
    "stok_tersedia": 4,
    "movements": [
      {
        "id": 12,
        "tanggal": "2026-11-28",
        "jenis": "keluar",
        "jumlah": 1,
        "stok_sesudah": 4,
        "keterangan": "Terjual — TRX-20261128-0045",
        "created_at": "2026-11-28T14:30:00.000Z"
      },
      {
        "id": 11,
        "tanggal": "2026-11-25",
        "jenis": "masuk",
        "jumlah": 3,
        "stok_sesudah": 5,
        "keterangan": "Restock dari supplier",
        "created_at": "2026-11-25T09:00:00.000Z"
      }
    ]
  },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 2,
    "total_pages": 1
  }
}
```

### 4.7 `DELETE /api/v1/products/:product_id` (Admin)

Menghapus produk (atau melakukan soft-delete jika produk sudah memiliki riwayat transaksi agar integritas FK `transactions.product_id` tetap terjaga).

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Produk PRD-019 berhasil dihapus",
  "data": {
    "product_id": "PRD-019"
  }
}
```

---

## 5. Endpoint 2: `/api/v1/transactions`

Mengelola pencatatan transaksi penjualan dan pemotongan stok otomatis. Berdasarkan **kesepakatan tim**, satu record transaksi merepresentasikan **1 item produk (`1 trx = 1 item`)** agar selaras 1-to-1 dengan struktur tabel `transactions` dan dataset [`clean_transaksi_penjualan.csv`](../ml-restock/Dataset/clean_transaksi_penjualan.csv) yang dipakai modul analitik & prediksi *restock* Data Science. Penambahan stok masuk (*restock*) dilakukan melalui pembaruan stok pada `/api/v1/products/:product_id` (`PATCH`).

### 5.1 `GET /api/v1/transactions` (Admin)

Mengambil daftar riwayat pembukuan transaksi penjualan dengan filter & paginasi.

- **Query Parameters (divalidasi Joi):**
  - `product_id` (`PRD-XXX`, opsional)
  - `metode_bayar` (`Tunai` | `Transfer Mandiri` | `Tidak Tercatat`, opsional)
  - `status_pembayaran` (`Lunas` | `DP` | `Belum Bayar`, opsional)
  - `start_date`, `end_date` (`YYYY-MM-DD`, opsional; `end_date >= start_date`)
  - `page` (integer, default `1`, min `1`), `limit` (integer, default `20`, min `1`, max `100`)

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Riwayat transaksi berhasil diambil",
  "data": [
    {
      "transaction_id": "TRX-20261127-0001",
      "tanggal": "2026-11-27",
      "product_id": "PRD-017",
      "nama_produk_standar": "Gitar Akustik Yamaha F310",
      "qty_terjual": 2,
      "harga_satuan": 1550000,
      "uang_masuk": 1000000,
      "uang_keluar": 0,
      "metode_bayar": "Transfer Mandiri",
      "status_pembayaran": "DP",
      "customer_name": "Rian S.",
      "customer_whatsapp": "08123456789",
      "due_date": "2026-12-10",
      "notes": "DP 1 juta, sisa Rp 2.100.000",
      "sumber_data": "Input_Aplikasi"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 5024,
    "total_pages": 252
  }
}
```

### 5.2 `GET /api/v1/transactions/:transaction_id` (Admin)

Mengambil detail 1 transaksi berdasarkan `transaction_id` (mis. `TRX-20261127-0001`).

- **Response (`200 OK`):** Mengembalikan 1 objek transaksi lengkap beserta nama & kategori produk terkait.
- **Error (`404 Not Found`):** Jika `transaction_id` tidak ditemukan.

### 5.3 `POST /api/v1/transactions` (Admin)

Mencatat transaksi penjualan baru (`1 trx = 1 item`) dan **otomatis memotong `stok_tersedia` produk di dalam satu transaksi database atomik (`BEGIN ... COMMIT`)** menggunakan `SELECT ... FOR UPDATE`.

- **Request Body (divalidasi Joi):**
```json
{
  "tanggal": "2026-11-27",
  "product_id": "PRD-017",
  "qty_terjual": 2,
  "harga_satuan": 1550000,
  "uang_masuk": 1000000,
  "uang_keluar": 0,
  "metode_bayar": "Transfer Mandiri",
  "status_pembayaran": "DP",
  "customer_name": "Rian S.",
  "customer_whatsapp": "08123456789",
  "due_date": "2026-12-10",
  "notes": "DP 1 juta, sisa Rp 2.100.000"
}
```
  - `tanggal` (`YYYY-MM-DD`, opsional): Jika tidak diisi, default tanggal hari ini.
  - `product_id` (wajib, `PRD-XXX`).
  - `qty_terjual` (wajib, integer `>= 1`).
  - `harga_satuan` (opsional, `>= 0`): Jika tidak diisi, diambil otomatis dari `products.harga_jual_standar`.
  - `uang_masuk` (opsional, `>= 0`): Jika `status_pembayaran === "Lunas"` dan tidak diisi, dihitung otomatis `qty_terjual * harga_satuan`. Untuk `DP` / `Belum Bayar`, nominal uang muka dikirim eksplisit (boleh `0` untuk `Belum Bayar`).
  - `uang_keluar` (opsional, default `0`).
  - `metode_bayar` (wajib): `Tunai` | `Transfer Mandiri`.
  - `status_pembayaran` (opsional, default `Lunas`): `Lunas` | `DP` | `Belum Bayar`.
  - `customer_name` (string | null, opsional): Nama pembeli — diisi untuk transaksi `DP` atau `Belum Bayar`, `null` untuk data lama CSV.
  - `customer_whatsapp` (string | null, opsional): Nomor WA pembeli untuk follow-up pelunasan.
  - `due_date` (`YYYY-MM-DD` | null, opsional): Tanggal jatuh tempo pelunasan, wajib diisi jika `status_pembayaran === "DP"` atau `"Belum Bayar"`.
  - `notes` (string | null, opsional, max 500 karakter): Catatan bebas staf (sisa tagihan, kondisi barang, dll.).

- **Response (`201 Created`):**
```json
{
  "status": "success",
  "message": "Transaksi berhasil dicatat dan stok produk diperbarui",
  "data": {
    "transaction": {
      "transaction_id": "TRX-20261127-0002",
      "tanggal": "2026-11-27",
      "product_id": "PRD-017",
      "qty_terjual": 2,
      "harga_satuan": 1550000,
      "uang_masuk": 3100000,
      "uang_keluar": 0,
      "metode_bayar": "Tunai",
      "status_pembayaran": "Lunas"
    },
    "updated_product": {
      "product_id": "PRD-017",
      "stok_sebelum": 5,
      "stok_sesudah": 3,
      "status_stok": "Tersedia"
    }
  }
}
```

- **Error Stok Tidak Mencukupi (`409 Conflict`):**
```json
{
  "status": "fail",
  "message": "Stok produk PRD-017 tidak mencukupi. Sisa stok tersedia: 3 unit, diminta: 10 unit."
}
```

- **Error Validasi Input (`400 Bad Request`):**
  Jika `qty_terjual` kosong / `<= 0`, `product_id` tidak sesuai pola `PRD-XXX`, atau `metode_bayar` tidak valid.

### 5.4 `POST /api/v1/transactions/:transaction_id/payments` (Admin)

Mencatat cicilan atau pelunasan dari transaksi yang sebelumnya berstatus `DP` atau `Belum Bayar`, dan memperbarui `status_pembayaran` jika total pembayaran sudah lunas.

- **Request Body (divalidasi Joi):**
```json
{
  "jumlah_bayar": 2100000,
  "metode_bayar": "Transfer Mandiri",
  "tanggal_bayar": "2026-12-05",
  "notes": "Pelunasan sisa tagihan"
}
```
  - `jumlah_bayar` (wajib, `>= 1`): Nominal cicilan/pelunasan yang dibayarkan.
  - `metode_bayar` (wajib): `Tunai` | `Transfer Mandiri`.
  - `tanggal_bayar` (`YYYY-MM-DD`, opsional): Default hari ini.
  - `notes` (string | null, opsional, max 500 karakter).

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Cicilan berhasil dicatat. Transaksi sudah lunas.",
  "data": {
    "transaction_id": "TRX-20261127-0001",
    "total_harga": 3100000,
    "total_dibayar": 3100000,
    "sisa_tagihan": 0,
    "status_pembayaran": "Lunas"
  }
}
```

- **Error Transaksi Sudah Lunas (`409 Conflict`):**
```json
{
  "status": "fail",
  "message": "Transaksi TRX-20261127-0001 sudah berstatus Lunas dan tidak dapat menerima pembayaran baru."
}
```

---

## 6. Endpoint 3: `/api/v1/chat`

Backend Express berperan sebagai **gateway/orchestrator** antara Frontend Widget (`Asisten Silungkang AI`) dan layanan AI FastAPI (Klasifikasi 4 Intent + RAG Gemini API), sekaligus menyimpan riwayat percakapan ke tabel PostgreSQL dan menyediakan *graceful fallback* jika layanan AI tidak tersedia.

### 6.1 `POST /api/v1/chat` (Publik)

- **Request Body (divalidasi Joi):**
```json
{
  "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
  "message": "Bang, Speaker Baretone 15 inch masih ready? Harganya berapa?",
  "product_id": "PRD-002"
}
```
  - `session_id` (string, wajib, min 8 karakter / UUID): Identitas sesi chat dari browser client (`localStorage`).
  - `message` (string, wajib, tidak boleh hanya spasi, min 1, max 500 karakter — pembatasan panjang input sesuai mitigasi rate-limit Project Plan).
  - `product_id` (string berpola `PRD-XXX`, opsional): Dikirim saat user membuka widget AI dari halaman Detail Produk tertentu.

- **Alur Internal Express → FastAPI → PostgreSQL:**
  1. Validasi body dengan Joi (tolak input kosong/`>500` karakter dengan `400`).
  2. Express memanggil FastAPI (`POST <FASTAPI_URL>/predict` atau `/chat`) dengan timeout terukur (mis. `10000 ms`) sambil menyertakan konteks stok terkini dari PostgreSQL (atau FastAPI mengambil dari Vector DB + query stok).
  3. Express menyimpan pasangan pesan user & balasan asisten ke tabel `chat_history` PostgreSQL (`session_id`, `user_message`, `bot_reply`, `intent`, `is_out_of_context`, `is_fallback`, `created_at`).
  4. Express mengembalikan response terstruktur ke Frontend sesuai state widget Figma.

- **Response Sukses — Intent `tanya_produk` (`200 OK`):**
```json
{
  "status": "success",
  "message": "Pertanyaan berhasil diproses",
  "data": {
    "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
    "intent": "tanya_produk",
    "is_out_of_context": false,
    "is_fallback": false,
    "reply": "Masih ready ya! Berikut info stok dan harga terbaru di Silungkang Musik:",
    "products": [
      {
        "product_id": "PRD-002",
        "nama_produk_standar": "Speaker Aktif Baretone 15 Inch",
        "kategori": "Speaker",
        "harga_jual_standar": 2450000,
        "stok_tersedia": 4,
        "status_stok": "Tersedia",
        "lokasi_rak": "Rak-A2"
      }
    ],
    "whatsapp_cta": {
      "show": true,
      "phone": "6285159785585",
      "label": "Pesan via WA",
      "url": "https://wa.me/6285159785585?text=Halo%20Silungkang%20Musik%2C%20saya%20ingin%20tanya%20Speaker%20Aktif%20Baretone%2015%20Inch"
    }
  }
}
```

- **Response Sukses — Intent `pemesanan` atau `keluhan` (`200 OK`):**
```json
{
  "status": "success",
  "message": "Pertanyaan berhasil diproses",
  "data": {
    "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
    "intent": "pemesanan",
    "is_out_of_context": false,
    "is_fallback": false,
    "reply": "Siap! Untuk konfirmasi pembayaran (Tunai / Transfer Mandiri) dan pengambilan barang, lanjut langsung ke WhatsApp PIC kami:",
    "products": [],
    "whatsapp_cta": {
      "show": true,
      "phone": "6285159785585",
      "label": "Chat WhatsApp (0851-5978-5585)",
      "url": "https://wa.me/6285159785585?text=Halo%20Silungkang%20Musik%2C%20saya%20ingin%20konfirmasi%20pesanan."
    }
  }
}
```

- **Response Sukses — Guardrail Out-of-Context / Intent `lainnya` (`200 OK`):**
```json
{
  "status": "success",
  "message": "Pertanyaan di luar konteks toko",
  "data": {
    "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
    "intent": "lainnya",
    "is_out_of_context": true,
    "is_fallback": false,
    "reply": "Maaf, saya khusus membantu informasi produk, stok, dan pemesanan alat musik di Silungkang Musik Padang. Ada alat musik atau suku cadang yang sedang dicari?",
    "products": [],
    "whatsapp_cta": {
      "show": false,
      "phone": "6285159785585",
      "label": "Hubungi WA",
      "url": "https://wa.me/6285159785585"
    }
  }
}
```

- **Response Fallback Saat FastAPI / Gemini Timeout atau Rate-Limit (`503 Service Unavailable` atau `200 OK` Mode Fallback):**
  > Sesuai Project Plan (Rencana Pengujian & Mitigasi Risiko) dan state *Guardrail & Error Handling* pada mockup Figma:
  Express menangkap timeout/5xx/429 dari FastAPI, mencari kecocokan kata kunci sederhana di PostgreSQL (`ILIKE`), lalu merespons secara aman agar aplikasi web tidak crash:

```json
{
  "status": "error",
  "message": "Asisten AI sedang sibuk atau mengalami batas kuota sementara",
  "data": {
    "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
    "intent": null,
    "is_out_of_context": false,
    "is_fallback": true,
    "reply": "Tenang, kamu tetap bisa cek ketersediaan barang langsung lewat katalog manual atau hubungi admin WhatsApp.",
    "products": [
      {
        "product_id": "PRD-002",
        "nama_produk_standar": "Speaker Aktif Baretone 15 Inch",
        "kategori": "Speaker",
        "harga_jual_standar": 2450000,
        "stok_tersedia": 4,
        "status_stok": "Tersedia",
        "lokasi_rak": "Rak-A2"
      }
    ],
    "whatsapp_cta": {
      "show": true,
      "phone": "6285159785585",
      "label": "Hubungi WA",
      "url": "https://wa.me/6285159785585"
    }
  }
}
```
*(Catatan Frontend: baik saat HTTP `503` dengan `data.is_fallback === true` maupun timeout jaringan, widget menampilkan kartu fallback merah dengan tombol **Cek Katalog** dan **Hubungi WA** sesuai mockup Figma).*

### 6.2 `GET /api/v1/chat/history/:session_id` (Publik)

Mengambil riwayat percakapan untuk suatu `session_id` yang tersimpan di PostgreSQL.

- **Query Parameters (opsional):** `limit` (integer, default `50`, max `100`).
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Riwayat chat berhasil diambil",
  "data": {
    "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
    "messages": [
      {
        "id": 101,
        "role": "user",
        "content": "Bang, Speaker Baretone 15 inch masih ready?",
        "intent": "tanya_produk",
        "created_at": "2026-11-27T10:15:00.000Z"
      },
      {
        "id": 102,
        "role": "assistant",
        "content": "Masih ready ya! Berikut info stok dan harga terbaru di Silungkang Musik:",
        "intent": "tanya_produk",
        "is_out_of_context": false,
        "is_fallback": false,
        "created_at": "2026-11-27T10:15:02.000Z"
      }
    ]
  }
}
```

---

## 7. Endpoint 4: `/api/v1/analytics`

Menyajikan ringkasan analitik penjualan, rekomendasi prioritas *restock* dari layanan ML FastAPI ([`ml-restock/API/main.py`](../ml-restock/API/main.py) + [`ml-restock/API/model_restock.joblib`](../ml-restock/API/model_restock.joblib); produksi: `https://api-ml.dzakilabs.my.id/`, dokumentasi interaktif: `https://api-ml.dzakilabs.my.id/docs`), serta pembaruan data CSV.

### 7.1 `GET /api/v1/analytics/summary` (Admin)

Menghasilkan metrik KPI ringkasan, tren bulanan, performa kategori, dan breakdown metode/status pembayaran untuk dasbor web & Streamlit.

- **Query Parameters (divalidasi Joi):**
  - `start_date` (`YYYY-MM-DD`, opsional)
  - `end_date` (`YYYY-MM-DD`, opsional, harus `>= start_date`)
  - `kategori` (string, opsional): Filter kategori produk (`Gitar`, `Keyboard`, `Drum`, `Speaker`, `Kabel & Konektor`, `Aksesoris & Part`, `Audio`, `Aksesoris`).

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Ringkasan analitik berhasil diambil",
  "data": {
    "filter": {
      "start_date": "2026-01-01",
      "end_date": "2026-11-27",
      "kategori": null
    },
    "kpi": {
      "total_omzet": 672500000,
      "total_transaksi": 2410,
      "total_unit_terjual": 4120,
      "total_sku_aktif": 18,
      "jumlah_sku_stok_kritis": 7
    },
    "by_category": [
      { "kategori": "Speaker", "total_omzet": 198900000, "total_unit": 410 },
      { "kategori": "Keyboard", "total_omzet": 135100000, "total_unit": 142 }
    ],
    "monthly_trend": [
      { "bulan": "2026-07", "total_omzet": 84500000, "jumlah_transaksi": 215 },
      { "bulan": "2026-08", "total_omzet": 112300000, "jumlah_transaksi": 268 }
    ],
    "payment_breakdown": {
      "metode_bayar": [
        { "metode": "Tunai", "jumlah_transaksi": 1405, "persentase": 58.3 },
        { "metode": "Transfer Mandiri", "jumlah_transaksi": 919, "persentase": 38.1 },
        { "metode": "Tidak Tercatat", "jumlah_transaksi": 86, "persentase": 3.6 }
      ],
      "status_pembayaran": [
        { "status": "Lunas", "jumlah_transaksi": 2175, "persentase": 90.2 },
        { "status": "DP", "jumlah_transaksi": 235, "persentase": 9.8 }
      ]
    }
  }
}
```

### 7.2 `GET /api/v1/analytics/restock-priorities` (Admin)

Mengambil daftar rekomendasi prioritas *restock* dari layanan ML FastAPI (`Tinggi`, `Sedang`, `Rendah`) beserta indikator prediktif (`days_of_supply`, `sales_velocity`, `rasio_stok_minimum`). Backend Express berperan sebagai *orchestrator* yang mengambil data produk & transaksi dari PostgreSQL, menghitung 12 fitur input, memanggil ML API, lalu mengembalikan hasilnya ke Frontend.

- **Query Parameters (divalidasi Joi):**
  - `prioritas` (string, opsional): `Tinggi` | `Sedang` | `Rendah`.
  - `kategori` (string, opsional): Filter kategori baku dataset.
  - `sort_by` (string, opsional, default `days_of_supply`): `days_of_supply` | `stok_tersedia` | `sales_velocity`.
  - `order` (string, opsional, default `asc`): `asc` | `desc`.

- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Rekomendasi prioritas restock berhasil diambil",
  "data": [
    {
      "product_id": "PRD-016",
      "nama_produk_standar": "Spull Speaker / Tweeter",
      "kategori": "Aksesoris & Part",
      "stok_tersedia": 2,
      "stok_minimum": 5,
      "qty_terjual_30d": 22,
      "sales_velocity": 0.73,
      "days_of_supply": 2.7,
      "rasio_stok_minimum": 0.4,
      "prioritas_restock": "Tinggi",
      "probabilitas": {
        "Tinggi": 84.0,
        "Sedang": 13.0,
        "Rendah": 3.0
      }
    }
  ]
}
```
*(Catatan: nilai `probabilitas` menggunakan skala persentase **`0–100`** sesuai output `ml-restock/API/main.py`.)*

#### Alur Internal Express → ML Restock FastAPI (`ml-restock/API/main.py`)

- **Base URL & Endpoint ML:** `https://api-ml.dzakilabs.my.id/`
  - `GET /health` → mengecek kesiapan layanan ML (`{"status": "healthy"}`), bersifat publik.
  - `POST /predict-batch` *(direkomendasikan)* → memprediksi banyak SKU sekaligus dalam **1 request** menggunakan array `items` (`min_length=1`, **`max_length=100`** — maksimal 100 SKU per request, tiap elemen berisi 12 fitur `RestockInput` + `product_id` opsional).
  - `POST /predict` → memprediksi **1 SKU per request** (tetap tersedia jika butuh prediksi per produk secara terpisah).
- **Autentikasi Internal (`X-API-Key`):**
  - Endpoint `POST /predict` dan `POST /predict-batch` mendukung header `X-API-Key: <ML_API_KEY>` yang nilainya dibaca dari environment variable `ML_API_KEY` pada server ML (tim Backend menyimpan `ML_API_URL` dan `ML_API_KEY` di `.env` Express — **jangan di-hardcode di repository**).
  - Apabila `ML_API_KEY` diset di produksi dan header `X-API-Key` tidak dikirim atau tidak cocok, ML API mengembalikan `401 Unauthorized`. Apabila `ML_API_KEY` tidak diset (mode dev lokal), autentikasi otomatis dilewati. `GET /` dan `GET /health` tetap terbuka untuk *health check*.
- **Mapping & Rumus 12 Fitur Wajib (`RestockInput`)** yang dihitung Express dari tabel `products` & `transactions` (mengacu ke [`ml-restock/Prediksi/train_model.py`](../ml-restock/Prediksi/train_model.py)):
  - Dari `products`: `harga_jual_standar`, `stok_saat_ini` (diambil dari kolom `products.stok_tersedia`), `stok_minimum`, `kategori` (harus salah satu dari 6 kategori baku: `Gitar`, `Keyboard`, `Drum`, `Speaker`, `Kabel & Konektor`, `Aksesoris & Part`).
  - Dari `transactions` (**wajib agregasi per minggu dulu, bukan per baris transaksi**, agar konsisten dengan data latih dan mencegah *train-serving skew*):
    - Kelompokkan total `qty_terjual` per SKU ke dalam **4 bucket minggu terakhir** (masing-masing 7 hari: `w1` = minggu terbaru, `w2`, `w3`, `w4`; isi `0` jika suatu minggu tidak memiliki transaksi).
    - `qty_terjual_7d = w1`
    - `qty_terjual_14d = w1 + w2`
    - `qty_terjual_30d = w1 + w2 + w3 + w4`
    - `std_qty_30d = stddev_sample([w1, w2, w3, w4])` — standar deviasi sampel (`ddof=1` / `STDDEV_SAMP` di PostgreSQL) dari 4 angka total mingguan tersebut (isi `0` jika `null` atau seluruh minggu bernilai sama).
    - `frekuensi_transaksi_30d` = total transaksi unik (`COUNT(DISTINCT transaction_id)`) pada periode 4 minggu terakhir tersebut.
  - Fitur turunan:
    - `sales_velocity = qty_terjual_30d / 30`
    - `days_of_supply = stok_saat_ini / (sales_velocity + 0.01)`
    - `rasio_stok_minimum = stok_saat_ini / (stok_minimum + 0.01)`
  - Seluruh 11 fitur numerik wajib bernilai `>= 0`.
- **Contoh Request Body `POST /predict-batch` (Direkomendasikan):**
```json
{
  "items": [
    {
      "product_id": "PRD-016",
      "harga_jual_standar": 80000,
      "stok_saat_ini": 2,
      "stok_minimum": 5,
      "qty_terjual_7d": 5,
      "qty_terjual_14d": 11,
      "qty_terjual_30d": 22,
      "std_qty_30d": 1.5,
      "sales_velocity": 0.73,
      "days_of_supply": 2.7,
      "rasio_stok_minimum": 0.4,
      "frekuensi_transaksi_30d": 14,
      "kategori": "Aksesoris & Part"
    }
  ]
}
```
- **Contoh Response Asli FastAPI `POST /predict-batch` (`200 OK`):**
```json
{
  "success": true,
  "total": 1,
  "results": [
    {
      "product_id": "PRD-016",
      "product_category": "Aksesoris & Part",
      "prediction": "Tinggi",
      "probabilities": {
        "Rendah": 0.01,
        "Sedang": 0.05,
        "Tinggi": 99.94
      }
    }
  ]
}
```
- **Contoh Request Body & Response `POST /predict` (Single SKU):**
```json
// Request Body (tanpa wrapper "items" dan tanpa "product_id")
{
  "harga_jual_standar": 80000,
  "stok_saat_ini": 2,
  "stok_minimum": 5,
  "qty_terjual_7d": 5,
  "qty_terjual_14d": 11,
  "qty_terjual_30d": 22,
  "std_qty_30d": 1.5,
  "sales_velocity": 0.73,
  "days_of_supply": 2.7,
  "rasio_stok_minimum": 0.4,
  "frekuensi_transaksi_30d": 14,
  "kategori": "Aksesoris & Part"
}
```
```json
// Response (200 OK)
{
  "success": true,
  "product_category": "Aksesoris & Part",
  "prediction": "Tinggi",
  "probabilities": {
    "Rendah": 0.01,
    "Sedang": 0.05,
    "Tinggi": 99.94
  }
}
```
- **Transformasi di Express:**
  - Saat memakai `POST /predict-batch`, tiap elemen pada `results` dapat dicocokkan langsung dengan produk di PostgreSQL menggunakan `product_id`.
  - `prediction` dipetakan ke `prioritas_restock`.
  - `probabilities` dipetakan ke `probabilitas` (tetap dalam skala persen `0–100`).
  - Digabungkan dengan metadata produk dari PostgreSQL (`product_id`, `nama_produk_standar`, `stok_tersedia`, `stok_minimum`, dll.) lalu dibungkus dalam envelope standar `{ status, message, data }`.
- **Error Handling & Fallback:**
  - FastAPI mengembalikan `401 Unauthorized` apabila `ML_API_KEY` aktif di server namun header `X-API-Key` tidak ada atau tidak cocok.
  - FastAPI mengembalikan `422 Unprocessable Entity` apabila validasi Pydantic gagal (mis. nilai negatif, field kurang, `items` kosong, atau `items` melebihi `100` item pada `POST /predict-batch`) dan `500` saat error internal.
  - Apabila `POST /predict-batch` / `POST /predict` mengalami timeout atau gagal (`5xx` / error jaringan), Express menangani secara aman dengan mengembalikan HTTP `503` **atau** menerapkan *graceful fallback* berbasis aturan ambang (`stok_tersedia <= stok_minimum` atau `days_of_supply <= 7` → `Tinggi`) disertai penanda `is_fallback: true` agar dasbor admin tetap berjalan tanpa crash.

### 7.3 `POST /api/v1/analytics/import-csv` (Admin — Opsional / Sinkronisasi Data)

Mengunggah file CSV pembaruan data transaksi penjualan (menggunakan `multipart/form-data` field `file`, maks 5 MB, ekstensi `.csv`).

- **Validasi Header Wajib CSV (sesuai `clean_transaksi_penjualan.csv`):**
  `transaction_id`, `tanggal`, `product_id`, `qty_terjual`, `harga_satuan`, `uang_masuk`, `uang_keluar`, `metode_bayar`, `status_pembayaran`
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Data CSV berhasil divalidasi dan diimpor",
  "data": {
    "total_rows": 120,
    "inserted_rows": 118,
    "skipped_duplicates": 2
  }
}
```
- **Error Kolom CSV Tidak Sesuai (`400 Bad Request`):**
```json
{
  "status": "fail",
  "message": "Format kolom CSV tidak sesuai dengan skema transaksi",
  "errors": [
    {
      "field": "file",
      "message": "Kolom wajib tidak ditemukan: qty_terjual, metode_bayar. Kolom yang dibutuhkan: transaction_id, tanggal, product_id, qty_terjual, harga_satuan, uang_masuk, uang_keluar, metode_bayar, status_pembayaran"
    }
  ]
}
```

---

## 8. Ringkasan Skema Validasi Joi

Implementasi skema Joi lengkap siap pakai tersedia pada [`docs-qa/joi-schemas.js`](./joi-schemas.js) dan mencakup validator untuk:
1. `loginSchema` (opsional autentikasi admin)
2. `productQuerySchema`, `productParamSchema`, `createProductSchema`, `updateProductSchema`, `patchProductSchema`
3. `transactionParamSchema`, `transactionQuerySchema`, `createTransactionSchema`, `createPaymentSchema`, `stockMovementQuerySchema`
4. `chatRequestSchema`, `chatHistoryParamSchema`, `chatHistoryQuerySchema`
5. `analyticsSummaryQuerySchema`, `restockPriorityQuerySchema`, `csvTransactionRowSchema`

### Konvensi Penggunaan Middleware Joi di Express
```js
const validate = (schema, property = 'body') => (req, res, next) => {
  const { error, value } = schema.validate(req[property], {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validasi input gagal',
      errors: error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      })),
    });
  }

  req[property] = value;
  return next();
};
```
