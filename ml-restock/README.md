# Data Dictionary & Dokumentasi Dataset — Silungkang Musik (A26-CS139)

Dokumen ini memuat **Data Dictionary (Kamus Data)**, ringkasan proses **Data Wrangling**, serta transparansi sumber data untuk proyek Capstone **Asah 2026** Tim **A26-CS139** bersama mitra UMKM **Silungkang Musik**, Kota Padang.

## 📚 Dokumentasi Project

- [README Utama Repository](../README.md)
- [Evaluasi Model](EVALUASI_MODEL.md)
- [Kontrak REST API & Integrasi ML](../docs-qa/api-contract.md)
- [ML Restock FastAPI (`API/main.py`)](API/main.py) — Swagger UI Produksi: https://api-ml.dzakilabs.my.id/docs
- [Dasbor Analitik & Prediksi Restock (`dashboard/app.py`)](dashboard/app.py) — Live Streamlit Cloud: https://silungkang-musik-dashboard.streamlit.app/

---

## 1. Transparansi Sumber Data & Keterbatasan

Untuk menjaga integritas data serta kerahasiaan informasi bisnis sensitif UMKM, komposisi dataset dalam proyek ini dibagi menjadi dua sumber utama:

### 1.1 Data Primer UMKM (`Primer_UMKM` / `Primer_UMKM_Buku_Kas`)

- Diperoleh melalui wawancara operasional dan dokumentasi dua lembar buku kas manual Silungkang Musik (tanggal `16/8` dan `20/8`).
- Mencakup daftar 15 produk/suku cadang utama serta struktur pencatatan kas manual, meliputi `tanggal`, `keterangan`, `uang_masuk`, `uang_keluar`, dan indikasi transfer `Mandiri`.

### 1.2 Data Sintetis / Simulasi Tim (`Sintetis_Tim` / `Sintetis_Tim_Simulasi`)

- Dikembangkan oleh tim Data Science dan Gen AI dengan meniru pola variasi penulisan, singkatan buku kas (seperti `S/G`, `madn`, dan `Speaca`), serta karakteristik harga riil toko.
- Mencakup:
  - 3 SKU produk tambahan.
  - 5.000 baris riwayat transaksi simulasi periode 2025–2026.
  - Atribut estimasi stok (`stok_tersedia`, `stok_minimum`, `lokasi_rak`).
  - Seluruh dataset pesan pelanggan WhatsApp.

**Batasan Penggunaan:**

Seluruh temuan tren penjualan historis dan hasil prediksi *restock* pada dataset ini berfungsi sebagai *proof-of-concept* dan simulasi kesiapan sistem. Hasil tersebut belum merepresentasikan kondisi operasional historis secara menyeluruh hingga pengelola UMKM menginput transaksi operasional harian secara mandiri.

---

## 2. Ringkasan Hasil Data Wrangling

Proses pembersihan data dilakukan menggunakan Python (`pandas`, `numpy`, dan `re`) melalui Google Colab dengan rincian sebagai berikut:

| Dataset Mentah (Sheet Excel) | File Output Bersih | Baris Awal | Baris Bersih | Ringkasan Proses Cleaning |
|---|---|---:|---:|---|
| `Master_Produk_Referensi` | `clean_master_produk.csv` | 18 | **18** | Validasi skema kolom, tipe data, dan kelengkapan nilai (`0` null). |
| `Raw_Transaksi_Penjualan` | `clean_transaksi_penjualan.csv` | 5.200 | **5.023** | Menghapus 96 baris duplikat, 31 baris tanpa identitas/ID produk, dan 50 baris dengan tanggal invalid/kosong. Melakukan resolusi singkatan buku kas, koreksi 110 outlier nominal 10x lipat, serta standarisasi tanggal `YYYY-MM-DD`. |
| `Raw_Pesan_dan_Keluhan_WA` | `clean_pesan_wa.csv` | 1.200 | **625** | Menghapus tag HTML (`<br>`), tautan URL, dan spasi berlebih. Melakukan *case folding*, penyeragaman 4 kelas intent, serta deduplikasi teks bersih untuk mencegah *data leakage*. |

---

## 3. Kamus Data (*Data Dictionary*)

### A. `clean_master_produk.csv`

**Dimensi:** 18 baris × 10 kolom

**Pengguna:** Tim Data Science (referensi kalkulasi stok), Tim Gen AI (*knowledge base* RAG), dan Tim Full-Stack (*seeding* tabel produk PostgreSQL).

| Nama Kolom | Tipe Data | Satuan / Format | Rentang / Nilai Valid | Keterangan & Aturan Cleaning |
|---|---|---|---|---|
| `product_id` | `string` (PK) | `PRD-XXX` | `PRD-001` s.d. `PRD-018` | Kode unik standar setiap SKU produk (18 SKU unik, `0` null). |
| `nama_produk_standar` | `string` | Teks | 18 nama produk baku | Nama resmi produk pada katalog digital dan database. |
| `alias_utama_buku` | `string` | Teks | Contoh: `DTX 452`, `S/G`, `snappy` | Singkatan atau istilah yang biasa ditulis staf dalam buku kas manual. |
| `kategori` | `string` | Kategori | `Drum`, `Speaker`, `Kabel & Konektor`, `Aksesoris & Part`, `Gitar`, `Keyboard` | Pengelompokan 6 kategori utama untuk filter katalog dan analitik Data Science. |
| `satuan` | `string` | Unit hitung | `Unit`, `Roll`, `Set`, `Pcs`, `Pasang` | Satuan penjualan standar setiap item. |
| `harga_jual_standar` | `integer` | Rupiah (`Rp`) | `5.000` – `14.700.000` | Harga jual acuan per satuan, juga digunakan untuk imputasi harga kosong. |
| `stok_tersedia` | `integer` | Unit/Pcs | `1` – `25` | Saldo stok awal saat *seeding* sistem (estimasi simulasi tim). |
| `stok_minimum` | `integer` | Unit/Pcs | `1` – `10` | Batas ambang (*threshold*) minimum sebelum produk dikategorikan perlu *restock*. |
| `lokasi_rak` | `string` | Kode Rak | `Rak-A1` s.d. `Rak-K1`, `Etalase-1` s.d. `Etalase-3` | Penanda lokasi penyimpanan fisik di toko (estimasi simulasi tim). |
| `sumber_data` | `string` | Label Sumber | `Primer_UMKM` (15), `Sintetis_Tim` (3) | Penanda asal item, yaitu dari catatan kas UMKM atau tambahan katalog simulasi. |

### B. `clean_transaksi_penjualan.csv`

**Dimensi:** 5.023 baris × 10 kolom

**Pengguna:** Tim Data Science (EDA, dasbor analitik, dan pelatihan model prediksi prioritas *restock*) serta Tim Full-Stack (*seeding* riwayat transaksi).

| Nama Kolom | Tipe Data | Satuan / Format | Rentang / Nilai Valid | Keterangan & Aturan Cleaning |
|---|---|---|---|---|
| `transaction_id` | `string` (PK) | `TRX-...` | 5.023 ID unik | ID unik transaksi. Baris tanpa ID awal diisi dengan format `TRX-CLN-XXXX`. |
| `tanggal` | `date` | `YYYY-MM-DD` | `2025-01-02` s.d. `2026-12-30` | Tanggal transaksi terstandarisasi. Tanggal invalid seperti `2026-02-30` telah dibuang. |
| `product_id` | `string` (FK) | `PRD-XXX` | `PRD-001` s.d. `PRD-018` | Relasi ke `clean_master_produk.csv`, berdasarkan pemetaan singkatan buku kas, termasuk resolusi `S/G` set vs. eceran. |
| `qty_terjual` | `integer` | Unit/Pcs | `1` – `10` | Jumlah unit terjual per transaksi. Outlier (≤ 0 atau ≥ 50) diimputasi dari `uang_masuk / harga_satuan` atau nilai default `1`. |
| `harga_satuan` | `float` | Rupiah (`Rp`) | `5.000` – `14.700.000` | Harga per unit saat transaksi. Nilai kosong diimputasi menggunakan `harga_jual_standar`. |
| `uang_masuk` | `float` | Rupiah (`Rp`) | `2.000` – `147.000.000` | Nominal pembayaran yang diterima, termasuk pembayaran `DP`. Kesalahan ketik 10x lipat pada 110 baris telah dikoreksi. |
| `uang_keluar` | `float` | Rupiah (`Rp`) | `0` – `50.000` | Pengeluaran operasional/retur terkait catatan kas. Nilai kosong diisi `0`. |
| `metode_bayar` | `string` | Kategori | `Tunai`, `Transfer Mandiri`, `Tidak Tercatat` | Metode pembayaran terstandarisasi. Istilah `madn` dan `TRF Mandiri` diseragamkan menjadi `Transfer Mandiri`. |
| `status_pembayaran` | `string` | Kategori | `Lunas`, `DP` | Status pelunasan transaksi. Istilah `Uang Muka` dan `dp` diseragamkan menjadi `DP`. |
| `sumber_data` | `string` | Label Sumber | `Primer_UMKM_Buku_Kas` (23), `Sintetis_Tim_Simulasi` (5.000) | Penanda transparansi asal setiap baris transaksi. |

### C. `clean_pesan_wa.csv`

**Dimensi:** 625 baris unik × 5 kolom

**Pengguna:** Tim Gen AI (pelatihan dan evaluasi model klasifikasi 4 intent) serta Tim Data Science (analisis distribusi topik pertanyaan/keluhan).

| Nama Kolom | Tipe Data | Satuan / Format | Rentang / Nilai Valid | Keterangan & Aturan Cleaning |
|---|---|---|---|---|
| `message_id` | `string` | `MSG-XXXX` | `MSG-0002` s.d. `MSG-1160` (32 null bawaan) | Penanda baris pesan asal dari sheet mentah dan tidak digunakan sebagai fitur model. |
| `teks_clean` | `string` | Teks bersih | 625 kalimat unik (`0` null) | Teks pesan pelanggan yang telah dibersihkan dari HTML/URL dan dideduplikasi. |
| `intent_label` | `string` (Target) | 4 Kelas Intent | `tanya_produk` (205), `keluhan` (202), `pemesanan` (199), `lainnya` (19) | Label target klasifikasi intent yang telah diseragamkan. |
| `is_out_of_context` | `string` | Boolean Teks | `Tidak`, `Ya` | Penanda pertanyaan di luar konteks toko alat musik untuk pengujian *guardrails*. |
| `sumber_data` | `string` | Label Sumber | `Sintetis_Tim_Simulasi` | Seluruh data pesan merupakan simulasi tim berdasarkan skenario operasional UMKM. |

---

## 4. Catatan Teknis Penggunaan Lintas Tim

### 4.1 Tim Full-Stack

Gunakan file berikut sebagai sumber *seeding* awal tabel `products` dan `transactions` pada database PostgreSQL (Neon):

- `clean_master_produk.csv`
- `clean_transaksi_penjualan.csv`

### 4.2 Tim Gen AI

Pada `clean_pesan_wa.csv`, kelas `lainnya` memiliki 19 kalimat unik setelah proses deduplikasi.

Disarankan untuk menambahkan variasi kalimat unik pada kelas tersebut, seperti:

- Sapaan.
- Pertanyaan operasional toko.
- Pertanyaan *out-of-context*.

Penambahan variasi tersebut bertujuan membantu meningkatkan keseimbangan distribusi kelas sebelum melakukan *train/test split*.

### 4.3 Tim Data Science

Gunakan hasil penggabungan (*join*) antara `clean_transaksi_penjualan.csv` dan `clean_master_produk.csv` berdasarkan kolom `product_id` sebagai dasar:

- Analisis Exploratory Data Analysis (EDA).
- Pembentukan fitur (*feature engineering*).
- Pengembangan model prediksi prioritas *restock*.

---

**Tim A26-CS139 — Capstone Asah 2026**

*Mitra UMKM: Silungkang Musik | Kota Padang*
