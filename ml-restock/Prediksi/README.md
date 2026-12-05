# Dasbor Analitik & Prediksi Restock (Streamlit) — Silungkang Musik

Folder `ml-restock/Prediksi/` berisi implementasi dasbor visualisasi bisnis interaktif dan prediksi prioritas *restock* menggunakan **Streamlit** sesuai kamus data pada [`ml-restock/README.md`](../README.md) (Issue Linear: `A26-17`, `A26-39`, `A26-56`).

## Struktur Folder

- `app.py`: Aplikasi utama Streamlit (filter kategori & periode tanggal, unggah pembaruan CSV, grafik EDA interaktif, rekomendasi *restock*, simulasi *what-if*, serta ekspor CSV/JSON untuk integrasi web).
- `data_utils.py`: Modul pemuatan dataset (`../Dataset/`), validasi skema CSV unggahan, *feature engineering* 12 fitur per SKU, serta inferensi model lokal (`model_restock.joblib`) maupun FastAPI produksi (`https://api-ml.dzakilabs.my.id/predict-batch`).
- `train_model.py`: Skrip pelatihan ulang model `GradientBoostingClassifier` untuk lingkungan lokal.
- `requirements.txt`: Daftar dependensi Python untuk dijalankan secara lokal maupun di **Streamlit Community Cloud**.

## Menjalankan Secara Lokal

```bash
cd ml-restock/Prediksi
pip install -r requirements.txt
streamlit run app.py
```

## Deployment ke Streamlit Community Cloud (`A26-56`)

1. Pilih repository GitHub proyek ini.
2. Atur **Main file path** ke: `ml-restock/Prediksi/app.py`.
3. Pastikan file `ml-restock/Prediksi/requirements.txt` terdeteksi oleh Streamlit Cloud.
4. *(Opsional)* Tambahkan `ML_API_KEY` di **App Settings → Secrets** jika ingin menggunakan mode inferensi **FastAPI Produksi** (`https://api-ml.dzakilabs.my.id`):
   ```toml
   ML_API_KEY = "isi-api-key-anda"
   ```

## Ketentuan Format Unggah CSV

1. **Master Produk (`clean_master_produk.csv`)** — kolom wajib:
   `product_id`, `nama_produk_standar`, `kategori`, `harga_jual_standar`, `stok_tersedia`, `stok_minimum`
2. **Transaksi Penjualan (`clean_transaksi_penjualan.csv`)** — kolom wajib:
   `tanggal` (`YYYY-MM-DD`), `product_id`, `qty_terjual` (kolom opsional seperti `harga_satuan` dan `uang_masuk` akan diimputasi otomatis dari master produk bila kosong).
