# Dasbor Analitik & Prediksi Restock (Streamlit) — Silungkang Musik

**Live Dashboard:** https://silungkang-musik-dashboard.streamlit.app/

Folder `ml-restock/dashboard/` berisi implementasi **dasbor visualisasi bisnis interaktif dan prediksi prioritas *restock* berbasis Streamlit** sesuai kamus data pada [`ml-restock/README.md`](../README.md) (porsi Streamlit untuk `A26-17` & `A26-39`, ter-deploy di Streamlit Community Cloud pada `A26-56`). Integrasi ke halaman admin web (`/api/v1/analytics/*`) mengacu pada [`docs-qa/api-contract.md`](../../docs-qa/api-contract.md#7-endpoint-4-apiv1analytics).

## Struktur Folder

- `app.py`: Aplikasi utama Streamlit (filter kategori & periode tanggal, unggah pembaruan CSV, 5 tab grafik EDA interaktif, rekomendasi prioritas *restock*, serta ekspor CSV/JSON sesuai kontrak API web).
- `data_utils.py`: Modul pemuatan dataset (`../Dataset/`), validasi skema CSV unggahan, *feature engineering* 12 fitur per SKU, serta inferensi model lokal (`../API/model_restock.joblib`) maupun FastAPI produksi (`https://api-ml.dzakilabs.my.id/predict-batch`).
- `requirements.txt`: Daftar dependensi Python untuk dijalankan secara lokal maupun di **Streamlit Community Cloud**.
- `samples/`: Contoh file CSV untuk uji unggah (`test_upload_valid.csv` dan `test_upload_invalid.csv`).
- *(Skrip pelatihan ulang model `GradientBoostingClassifier` untuk lingkungan lokal tetap berada di [`../Prediksi/train_model.py`](../Prediksi/train_model.py)).*

## Menjalankan Secara Lokal

```bash
cd ml-restock/dashboard
pip install -r requirements.txt
streamlit run app.py
```

## Deployment ke Streamlit Community Cloud (`A26-56`)

- **URL Produksi:** https://silungkang-musik-dashboard.streamlit.app/

1. Pilih repository GitHub proyek ini (`branch: dev`).
2. Atur **Main file path** ke: `ml-restock/dashboard/app.py` (dengan **Python `3.13`**).
3. Pastikan file `ml-restock/dashboard/requirements.txt` terdeteksi oleh Streamlit Cloud.
4. Tambahkan `ML_API_KEY` (dan opsional `ML_API_URL`) di **App Settings → Secrets** agar dasbor otomatis menggunakan **FastAPI Produksi** (`https://api-ml.dzakilabs.my.id`, lengkap dengan cache 5 menit dan *fallback* otomatis ke model lokal bila API tidak tersedia), tanpa menampilkan input kredensial di antarmuka pengguna:
   ```toml
   ML_API_KEY = "isi-api-key-anda"
   # Opsional jika menggunakan URL backend ML selain default:
   # ML_API_URL = "https://api-ml.dzakilabs.my.id"
   ```

## Ketentuan Format Unggah CSV

1. **Master Produk (`clean_master_produk.csv`)** — kolom wajib:
   `product_id`, `nama_produk_standar`, `kategori`, `harga_jual_standar`, `stok_tersedia`, `stok_minimum` (nilai numerik wajib `>= 0` dan `product_id` tidak boleh kosong).
2. **Transaksi Penjualan (`clean_transaksi_penjualan.csv`)** — kolom wajib:
   `tanggal` (`YYYY-MM-DD`), `product_id` (terdaftar di master produk), `qty_terjual` (angka `> 0`; baris dengan tanggal invalid atau `product_id` tidak terdaftar akan disaring, dan kolom opsional seperti `harga_satuan` serta `uang_masuk` diimputasi otomatis dari master produk bila kosong).
