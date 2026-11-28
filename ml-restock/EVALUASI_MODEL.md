# Evaluasi Metrik Model Prediksi Prioritas Restock (`A26-35`)

Dokumen ini merangkum hasil verifikasi dan evaluasi performa model klasifikasi prioritas *restock* (`Tinggi`, `Sedang`, `Rendah`) pada data uji sebelum output model diintegrasikan ke dasbor analitik dan backend layanan.

> **Referensi Issue Linear:** `A26-35` — *[Dzaki] Evaluasi metrik model prediksi prioritas restock pada data uji* (Sub-issue dari `A26-19`)  
> **Sumber Eksperimen:** `ml-restock/Colab/MODEL_DS.ipynb` & skrip verifikasi `ml-restock/Prediksi/train_model.py`

---

## 1. Konfigurasi Data Uji (*Temporal Test Set*)
- **Sumber dataset:** `clean_master_produk.csv` (18 SKU) dan `clean_transaksi_penjualan.csv` (5.023 transaksi bersih, 0 *null*) dengan pemisahan kronologis (*temporal split*) 80:20 (`4.018` latih / `1.005` uji).
- **Dataset panel mingguan:** **1.710 observasi** (`1.386` *train set*, **`324` *test set***).
- **Distribusi kelas target pada *test set* (324 observasi):**
  - `Rendah`: **200**
  - `Tinggi`: **77**
  - `Sedang`: **47**

---

## 2. Perbandingan Performa Kandidat Model (Data Uji)

| Model | Accuracy | Macro F1-Score | Weighted F1-Score |
| :--- | :---: | :---: | :---: |
| **Gradient Boosting** *(terpilih)* | **0.8241** | **0.7039** | **0.8125** |
| Random Forest (Balanced) | 0.8056 | 0.6928 | 0.8000 |
| Decision Tree (Balanced) | 0.7593 | 0.6849 | 0.7738 |
| Logistic Regression (Balanced) | 0.7562 | 0.6529 | 0.7619 |

---

## 3. Detail Evaluasi Model Terpilih (`GradientBoostingClassifier`)

Parameter model produksi: `GradientBoostingClassifier(n_estimators=150, max_depth=5, random_state=42)`.

### Classification Report (*Test Set*, n = 324)

| Kelas | Precision | Recall | F1-Score | Support |
| :--- | :---: | :---: | :---: | :---: |
| `Rendah` | 0.89 | 0.97 | 0.93 | 200 |
| `Sedang` | 0.55 | 0.38 | 0.45 | 47 |
| `Tinggi` | 0.75 | 0.71 | 0.73 | 77 |
| **Accuracy** | — | — | **0.82** | **324** |
| **Macro Avg** | 0.73 | 0.69 | 0.70 | 324 |
| **Weighted Avg** | 0.81 | 0.82 | 0.81 | 324 |

### Temuan Evaluasi & *Confusion Matrix*
- **Deteksi stok kritis:** Model mengidentifikasi **70,1% (54 dari 77)** kasus prioritas **Tinggi** dan **96,0% (192 dari 200)** kondisi aman (**Rendah**).
- **Arah kesalahan kelas `Sedang`:** Dari 47 kasus `Sedang`, kesalahan klasifikasi lebih banyak condong ke `Tinggi` (14 kasus) dibanding `Rendah` (12 kasus), sehingga cenderung aman dari risiko kehabisan stok (*stockout*). *(Catatan tindak lanjut untuk Cycle 3 / `A26-40`: perlu penambahan teknik penyeimbangan kelas pada Gradient Boosting agar recall kelas `Sedang` meningkat.)*
- **Fitur paling berpengaruh:** `days_of_supply`, `rasio_stok_minimum`, dan `stok_saat_ini`, diikuti `std_qty_30d` dan `sales_velocity`.

---

## 4. Verifikasi Runtime Produksi (`scikit-learn 1.9.1` & FastAPI)
1. **Re-training verifikasi lokal (`ml-restock/Prediksi/train_model.py`, `scikit-learn==1.9.1`):**
   Menghasilkan metrik identik (`Accuracy: 0.8241`, `Macro F1: 0.7039`, `Weighted F1: 0.8125`).
2. **Uji endpoint produksi (`https://api-ml.dzakilabs.my.id/docs`):**
   - `GET /health` → HTTP `200` (`{"status": "healthy"}`)
   - `POST /predict` (skenario stok menipis kategori `Speaker`) → HTTP `200`, `prediction: "Tinggi"`, `probabilities: {"Rendah": 0.02, "Sedang": 0.06, "Tinggi": 99.92}`
   - `POST /predict` (input invalid `stok_saat_ini: -1`) → HTTP `422` (validasi skema Pydantic aktif)
