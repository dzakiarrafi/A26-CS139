# A26-46 Verification Report — Uji CRUD Stok (Valid & Invalid), Validasi UI, & Simulasi Error Layanan AI

**Tanggal Uji:** 17 Desember 2026  
**Issue Linear:** `A26-46` — *Uji CRUD stok (valid & invalid) serta simulasi timeout/error layanan AI*  
**Tracker Resmi Tim (Google Sheets):** [A26-CS139_QA_Bug_Tracker (`Test Case Planning & Execution`)](https://docs.google.com/spreadsheets/d/1PYvBKAHp2t4C_DG6SPcmcX3-rCBCNRngFGpNqSUjyaY/edit?usp=sharing)  

**Cakupan Lingkungan Uji:**
- Backend Express terisolasi (`http://127.0.0.1:5001`, terhubung ke Neon PostgreSQL) dalam dua mode:
  1. Mode *live AI*: terhubung ke FastAPI produksi `https://api-chat.dzakilabs.my.id` (`API-00`, `AUTH-01`, `PRD-01..PRD-15`, `WEB-01`, `WEB-02`, `AI-01`, `AI-02`).
  2. Mode simulasi AI/ML mati: `AI_API_URL=http://127.0.0.1:59999`, `ML_API_URL=http://127.0.0.1:59998`, `AI_TIMEOUT_MS=1500` (`AI-03` & *fallback* analitik).
- Frontend React/Vite (`http://127.0.0.1:5174`, `VITE_API_BASE_URL=http://127.0.0.1:5001/api/v1`) untuk verifikasi form UI (`/admin/products`, `/admin/sales`), katalog publik (`/`, `/products/PRD-017`), dan widget Asisten Silungkang AI.
- Automated Unit Tests pada `backend/` (`node --test`) dan `ai-chatbot/` (`pytest`).

---

## 1. Ringkasan Eksekusi Test Case Resmi (`A26-CS139_QA_Bug_Tracker`)

Seluruh **22 test case** yang termasuk dalam cakupan `A26-46` di tab `Test Case Planning & Execution` telah dieksekusi dan dicatat ke Google Sheets:

| Kelompok Test Case | Baris Sheet | Lulus | Total | Status |
|---|---|---:|---:|---|
| Health Check & Autentikasi (`API-00`, `AUTH-01`) | Row 37, Row 77 | 2 | 2 | **Pass** |
| CRUD Produk & Validasi Joi (`PRD-01` s.d. `PRD-15`) | Rows 38–52 | 15 | 15 | **Pass** |
| Web UI & Sinkronisasi Katalog/AI (`WEB-01`, `WEB-02`) | Rows 75–76 | 2 | 2 | **Pass** |
| Chatbot Validasi, Intent/Boolean, & Timeout (`AI-01`, `AI-02`, `AI-03`) | Rows 78–80 | 3 | 3 | **Pass** |
| **Total Skenario Sheet `A26-46`** | — | **22** | **22** | **Pass** |

---

## 2. Detail Hasil Pengujian (`Test Case Planning & Execution`)

### 2.1 Health Check & Autentikasi (`API-00`, `AUTH-01`)
| TC ID | Deskripsi | Hasil Aktual | Status |
|---|---|---|---|
| `API-00` | Health check backend (`GET /`) | HTTP `200`; JSON `message = "Server is running"`. | Pass |
| `AUTH-01` | Akses tulis tanpa otorisasi & proteksi role | Tanpa token: `POST /api/v1/products`, `PUT /api/v1/products/PRD-017`, `DELETE /api/v1/products/PRD-017` ditolak `401`; token role `customer` ditolak `403`; `GET /api/v1/products` publik tetap `200` (`18` SKU). | Pass |

### 2.2 Manajemen Produk (CRUD) & Validasi Input Joi (`PRD-01` s.d. `PRD-15`)
Data uji memakai fixture resmi spreadsheet (`nama_produk_standar: "Gitar Yamaha F310 QA"`, `kategori: "Gitar"`, `satuan: "Unit"`, `harga_jual_standar: 1500000`, `stok_tersedia: 5`, `stok_minimum: 1`, `lokasi_rak: "Rak-QA"`, `sumber_data: "Sintetis_Tim"`) dengan ID uji terisolasi `PRD-991`, `PRD-992` (negatif), dan `PRD-990` (stok `0`).

| TC ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| `PRD-01` | Tambah produk valid (`PRD-991`) | HTTP `201`; tersimpan persisten di PostgreSQL dengan `stok_tersedia = 5`, `harga_jual_standar = 1500000`. | Pass |
| `PRD-02` | Nama kosong (`""`) | HTTP `400`; ditolak Joi (`"nama_produk_standar" is not allowed to be empty`); `0` baris baru di DB. | Pass |
| `PRD-03` | Nama hanya spasi (`"   "`) | HTTP `400`; ditolak Joi (`"nama_produk_standar" is not allowed to be empty`); `0` baris baru di DB. | Pass |
| `PRD-04` | Nama `null` | HTTP `400`; ditolak Joi (`"nama_produk_standar" must be a string`); `0` baris baru di DB. | Pass |
| `PRD-05` | Stok negatif (`-3`) | HTTP `400`; ditolak Joi (`"stok_tersedia" must be greater than or equal to 0`); `0` baris baru di DB. | Pass |
| `PRD-06` | Stok pecahan (`1.5`) | HTTP `400`; ditolak Joi (`"stok_tersedia" must be an integer`); `0` baris baru di DB. | Pass |
| `PRD-07` | Stok bukan angka (`"lima"`) | HTTP `400`; ditolak Joi (`"stok_tersedia" must be a number`); `0` baris baru di DB. | Pass |
| `PRD-08` | Harga negatif (`-1`) | HTTP `400`; ditolak Joi (`"harga_jual_standar" must be greater than or equal to 0`); `0` baris baru di DB. | Pass |
| `PRD-09` | Harga berformat tampilan (`"Rp1.500.000"`) | HTTP `400`; ditolak Joi (`"harga_jual_standar" must be a number`); `0` baris baru di DB. | Pass |
| `PRD-10` | Kategori tidak dikenal (`"Elektronik"`) | HTTP `400`; ditolak Joi (`"kategori" must be one of [Gitar, Keyboard, Drum, Speaker, Kabel & Konektor, Aksesoris & Part]`); `0` baris baru di DB. | Pass |
| `PRD-11` | Satuan tidak dikenal (`"Liter"`) | HTTP `400`; ditolak Joi (`"satuan" must be one of [Unit, Roll, Set, Pcs, Pasang]`); `0` baris baru di DB. | Pass |
| `PRD-12` | Stok minimum negatif (`-1`) | HTTP `400`; ditolak Joi (`"stok_minimum" must be greater than or equal to 0`); `0` baris baru di DB. | Pass |
| `PRD-13` | Field `nama_produk_standar` tidak dikirim | HTTP `400`; ditolak Joi (`"nama_produk_standar" is required`); `0` baris baru di DB. | Pass |
| `PRD-14` | ID produk duplikat (`PRD-991`) | HTTP `409`; `"Data dengan ID tersebut sudah terdaftar"`; stok `PRD-991` lama tetap `5`. | Pass |
| `PRD-15` | Stok nol valid (`PRD-990`, `stok_tersedia: 0`) | HTTP `201`; diterima dengan `stok_tersedia = 0` dan `status_stok = "Habis"`. | Pass |

*(Tambahan dari uji siklus CRUD & *optimistic locking* sebelumnya: `PATCH /api/v1/products/:id` memperbarui stok `5 -> 8` (`200`), *stale* `expected_stok: 5` ditolak `409 Conflict`, mutasi tercatat di `stock-movements`, dan `DELETE /api/v1/products/:id` menghapus produk dummy (`200`) sehingga `GET` berikutnya `404`.)*

### 2.3 Web UI Validation & Sinkronisasi Katalog/AI (`WEB-01`, `WEB-02`)
| TC ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| `WEB-01` | Validasi input di form browser & ulangi ke API | **UI `/admin/products` (Tambah Produk):** nama kosong membuat tombol `Simpan Produk` *disabled*; stok `-3` diblokir oleh validasi `pattern="[0-9]+"` (`"Please match the requested format."`) dengan `0` request `POST`. **UI `/admin/sales` (Catat Penjualan):** `Jumlah Terjual` kosong/`0` membuat tombol `Simpan Transaksi` *disabled* dengan `0` request `POST`. **API Bypass:** `POST /products` (nama kosong, stok `-3`) & `POST /transactions` (`qty_terjual: ""`) semuanya ditolak server `400`. *(Bonus login form: submit kosong menampilkan `"Username minimal 3 karakter."`)* | Pass |
| `WEB-02` | Katalog & AI membaca stok terkini dari DB | Setelah transaksi jual `2` unit `PRD-991` (stok awal `5`), `GET /api/v1/products/PRD-991` dan jawaban `POST /api/v1/chat` (*live FastAPI RAG*) langsung membaca `stok_tersedia = 3` (`"Halo! Gitar Yamaha F310 QA saat ini ready 3 unit di rak Rak-QA..."`). Pada UI katalog publik `http://127.0.0.1:5174/products/PRD-017`, `Gitar Akustik Yamaha F310` tampil `Tersedia · 3 Unit` (`Rak-G1`). | Pass |

### 2.4 Chatbot Validasi, Format Intent/Boolean, & Timeout AI/ML (`AI-01`, `AI-02`, `AI-03`)
| TC ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| `AI-01` | Input chat kosong (`""`, `"   "`, `null`) | Ketiganya ditolak `400` oleh Joi (`"Pesan tidak boleh kosong"`) sebelum memanggil layanan AI. | Pass |
| `AI-02` | Format 4 intent & tipe Boolean JSON | Keempat probe (`tanya_produk`, `pemesanan`, `keluhan`, `lainnya`) merespons HTTP `200` dengan `intent` baku valid dan tipe Boolean JSON asli (`typeof is_out_of_context === "boolean"`, `typeof is_fallback === "boolean"`, `typeof whatsapp_cta.show === "boolean"`). | Pass |
| `AI-03` | Simulasi timeout/matinya layanan AI & ML | Saat `AI_API_URL` & `ML_API_URL` diarahkan ke port mati: `POST /api/v1/chat` mengembalikan `503` terstruktur (`is_fallback: true`); di UI widget chat (`http://127.0.0.1:5174/`), *loading* berhenti tanpa *crash* (`0` console error), menampilkan `3` kartu produk fallback (`PRD-017`, `PRD-001`, `PRD-012`) untuk query produk atau pesan fallback + tombol **Cek Katalog** / **Hubungi WA** untuk query umum. Endpoint `GET /api/v1/analytics/restock-priorities` tetap `200` menggunakan `Rule-based fallback` (`18` SKU). | Pass |

---

## 3. Automated Unit Tests

1. **Backend Express (`backend/`):**
   - Perintah: `node --test test/auth.test.js test/chat.test.js test/settings.test.js test/transactions.test.js`
   - Hasil: **19/19 passed** (`fail: 0`, `skipped: 0`). *(Catatan ruang lingkup: `test/analytics.test.js` tidak dijalankan dalam cakupan uji ini.)*
2. **FastAPI AI Chatbot (`ai-chatbot/`):**
   - Perintah: `pytest -q tests/test_api.py -k "quota_exhaustion or validation"`
   - Hasil: **5 passed**, `34 deselected`.

---

## 4. Kebersihan Database & Lingkungan Setelah Pengujian

- Seluruh fixture transaksi, mutasi stok, produk uji (`PRD-990`, `PRD-991`, `PRD-992`, `PRD-998`, `PRD-999`), serta riwayat chat sesi QA (`qa-a26-46-*` dan browser session) telah dibersihkan dari Neon PostgreSQL.
- Verifikasi akhir jumlah produk aktif (`is_archived = FALSE`): **18** (utuh sesuai baseline).
- Seluruh server sementara (`port 5001` & `port 5174`) telah dimatikan.

---

## 5. Bukti Tangkapan Layar & Log JSON

Seluruh bukti hasil pengujian disimpan di folder [`docs-qa/evidence/A26-46/`](evidence/A26-46/):

1. **Validasi Form Login Kosong (`WEB-01` / `AUTH-01`):** [01-web01-login-empty-validation.png](evidence/A26-46/01-web01-login-empty-validation.png)
   ![Validasi Form Login Kosong](evidence/A26-46/01-web01-login-empty-validation.png)
2. **Validasi Form Tambah Produk Stok Negatif `-3` (`WEB-01`):** [02-web01-produk-stok-negatif.png](evidence/A26-46/02-web01-produk-stok-negatif.png)
   ![Validasi Form Tambah Produk Stok Negatif](evidence/A26-46/02-web01-produk-stok-negatif.png)
3. **Validasi Form Catat Penjualan Qty `0` (`WEB-01`):** [03-web01-penjualan-qty-nol.png](evidence/A26-46/03-web01-penjualan-qty-nol.png)
   ![Validasi Form Catat Penjualan Qty 0](evidence/A26-46/03-web01-penjualan-qty-nol.png)
4. **Sinkronisasi Stok Katalog Publik `PRD-017` (`WEB-02`):** [04-web02-katalog-detail-prd017.png](evidence/A26-46/04-web02-katalog-detail-prd017.png)
   ![Sinkronisasi Stok Katalog Publik PRD-017](evidence/A26-46/04-web02-katalog-detail-prd017.png)
5. **Fallback Asisten Chat Produk saat Layanan AI Mati (`AI-03`):** [05-ai03-fallback-produk-cards.png](evidence/A26-46/05-ai03-fallback-produk-cards.png)
   ![Fallback Asisten Chat Produk](evidence/A26-46/05-ai03-fallback-produk-cards.png)
6. **Fallback Asisten Chat Umum & CTA WA/Katalog (`AI-03`):** [06-ai03-fallback-umum-wa-katalog.png](evidence/A26-46/06-ai03-fallback-umum-wa-katalog.png)
   ![Fallback Asisten Chat Umum](evidence/A26-46/06-ai03-fallback-umum-wa-katalog.png)
7. **Log JSON Pengujian API, DB, & Live AI (`API-00`, `AUTH-01`, `PRD-01..15`, `WEB-01`, `WEB-02`, `AI-01`, `AI-02`):** [07-api-a26-46-results.json](evidence/A26-46/07-api-a26-46-results.json)
