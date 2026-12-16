# Silungkang Musik — Sistem Inventaris, Analitik Restock ML & Asisten Katalog AI (A26-CS139)

Proyek Capstone **Asah 2026** Tim **A26-CS139** untuk membantu transformasi operasional UMKM **Silungkang Musik** (Jl. Permindo No. 36, Padang Barat, Kota Padang) melalui platform terintegrasi yang mencakup katalog produk publik dengan asisten chatbot AI, manajemen inventaris dan pencatatan transaksi penjualan, serta analitik bisnis dan prediksi prioritas *restock* berbasis Machine Learning.

---

## Layanan Produksi & Dokumentasi

### Layanan Aktif (Produksi)

| Layanan | URL Produksi | Dokumentasi / Health Check |
| :--- | :--- | :--- |
| **AI Chatbot & RAG API (FastAPI)** | https://api-chat.dzakilabs.my.id/ | [Swagger UI](https://api-chat.dzakilabs.my.id/docs) · [Health](https://api-chat.dzakilabs.my.id/health) |
| **ML Prediksi Restock API (FastAPI)** | https://api-ml.dzakilabs.my.id/ | [Swagger UI](https://api-ml.dzakilabs.my.id/docs) · [Health](https://api-ml.dzakilabs.my.id/health) |
| **Dasbor Analitik & Restock (Streamlit)** | https://silungkang-musik-dashboard.streamlit.app/ | — |

### Dokumentasi Modul & Kontrak

- **Kontrak REST API & Validasi Skema Joi:** [`docs-qa/api-contract.md`](docs-qa/api-contract.md)
- **AI Chatbot & RAG FastAPI Service:** [`ai-chatbot/README.md`](ai-chatbot/README.md)
- **Data Dictionary & Transparansi Dataset (`ml-restock`):** [`ml-restock/README.md`](ml-restock/README.md)
- **Evaluasi Model Prediksi Restock:** [`ml-restock/EVALUASI_MODEL.md`](ml-restock/EVALUASI_MODEL.md)
- **Dasbor Analitik Streamlit:** [`ml-restock/dashboard/README.md`](ml-restock/dashboard/README.md)

---

## Arsitektur Sistem

```text
                        ┌───────────────────────────────────────────┐
                        │        Frontend Web (React + Vite)        │
                        │  Katalog Publik + Chat AI │ Portal Admin  │
                        └─────────────────────┬─────────────────────┘
                                              │ REST API (/api/v1/*)
                                              ▼
┌──────────────────────┐        ┌───────────────────────────────────────────┐
│  PostgreSQL (Neon)   │◄──────►│    Backend Gateway (Node.js + Express)    │
└──────────────────────┘        └───────────┬───────────────────┬───────────┘
                                            │ X-API-Key         │ X-API-Key
                          ┌─────────────────▼─┐               ┌─▼─────────────────┐
                          │ AI Chatbot FastAPI│               │ ML Restock FastAPI│
                          │ Intent+RAG+Gemini │               │ GradientBoosting  │
                          └───────────────────┘               └─────────▲─────────┘
                                                                        │
                                                              ┌─────────┴─────────┐
                                                              │ Dasbor Streamlit  │
                                                              │ (EDA & Restock)   │
                                                              └───────────────────┘
```

---

## Fitur Utama

1. **Katalog Produk Publik & Asisten Chat AI (`frontend/`, `ai-chatbot/`)**
   - Halaman katalog produk responsif lengkap dengan pencarian, filter kategori, detail produk, dan CTA WhatsApp toko.
   - Asisten katalog AI dengan *conversation memory* per sesi, klasifikasi 4 intent (`tanya_produk`, `pemesanan`, `keluhan`, `lainnya`), *guardrails* untuk menolak pertanyaan di luar konteks toko, serta pipeline RAG + Google Gemini API (`gemini-3.5-flash-lite`) dengan *fallback* otomatis.
2. **Manajemen Inventaris, Transaksi & Autentikasi Staf (`frontend/`, `backend/`)**
   - Portal admin/staf terproteksi JWT (`POST /api/v1/auth/login`, ubah password).
   - CRUD produk, pemantauan status stok (`Tersedia`, `Menipis`, `Habis`), dan riwayat pergerakan stok (`stock_movements`).
   - Pencatatan transaksi penjualan dengan pemotongan stok otomatis, dukungan pembayaran lunas maupun DP/cicilan, serta riwayat transaksi.
3. **Analitik Penjualan & Prediksi Prioritas Restock (`ml-restock/`, `backend/`)**
   - Ringkasan KPI penjualan, tren pendapatan/unit, unggah pembaruan dataset CSV, dan ekspor laporan.
   - Prediksi prioritas *restock* per SKU (`Tinggi`, `Sedang`, `Rendah`) dari 12 fitur *rolling* penjualan melalui layanan ML FastAPI (`POST /predict-batch`) serta dasbor interaktif Streamlit.

---

## Ringkasan Evaluasi Model

| Komponen | Model Terpilih | Dataset Uji | Metrik Utama | Detail |
| :--- | :--- | :--- | :--- | :--- |
| **Prediksi Prioritas Restock** | `GradientBoostingClassifier` (`n_estimators=150`, `max_depth=5`) | *Temporal test set* (`n = 324` observasi mingguan; `Rendah=200`, `Tinggi=77`, `Sedang=47`) | Accuracy **82.41%** · Macro F1 **0.7039** · Weighted F1 **0.8125** | [`ml-restock/EVALUASI_MODEL.md`](ml-restock/EVALUASI_MODEL.md) |
| **Klasifikasi 4 Intent Chatbot** | `TF-IDF (1–2 gram)` + `LogisticRegression (class_weight="balanced")` | *Stratified test set* (`n = 125` pesan unik, tanpa *overlap* dengan data latih) | Accuracy **100.00%** · Macro F1 **1.0000** | [`ai-chatbot/README.md`](ai-chatbot/README.md) |

---

## Struktur Repository

```text
A26-CS139/
├── frontend/       # Aplikasi web React 19 + Vite + Tailwind CSS v4 (Katalog publik & Portal Admin)
├── backend/        # REST API Gateway Express.js + PostgreSQL + Joi + JWT Auth
├── ai-chatbot/     # Layanan FastAPI AI Chatbot (Intent Classifier, Guardrails, RAG, Gemini API)
├── ml-restock/     # Pipeline Data Science, API prediksi restock FastAPI, & dasbor Streamlit
├── docs-qa/        # Kontrak API lintas layanan (/api/v1/*), skema validasi Joi, & catatan QA
├── .gitignore
└── README.md
```

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router DOM, Axios, Lucide React |
| **Backend Gateway** | Node.js (ESM), Express 4, PostgreSQL (`pg`), Joi, JSON Web Token (`jsonwebtoken`), Multer |
| **AI Chatbot Service** | Python, FastAPI, Uvicorn, Pydantic v2, scikit-learn, ChromaDB / TF-IDF, Google GenAI SDK (`google-genai`) |
| **ML Restock & Dashboard** | Python, scikit-learn (`GradientBoostingClassifier`), pandas, joblib, FastAPI, Streamlit |

---

## Menjalankan Secara Lokal

> **Catatan:** Jangan menyimpan kredensial asli ke Git. Salin file `.env.example` menjadi `.env` di masing-masing layanan sebelum menjalankan aplikasi.

### 1. Backend Gateway (`backend/`)

```bash
cd backend
cp .env.example .env   # Isi DATABASE_URL, JWT_SECRET, ML_API_KEY, AI_API_KEY, dll.
npm install
npm run db:migrate
npm run db:seed
npm start
```

### 2. Frontend Web (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

### 3. AI Chatbot Service (`ai-chatbot/`)

```bash
cd ai-chatbot
python -m venv .venv
# Aktifkan virtualenv, lalu install mode ringan (atau API/requirements.txt untuk ChromaDB penuh):
pip install -r API/requirements-lite.txt
cp API/.env.example API/.env   # Isi GEMINI_API_KEY (dan AI_API_KEY bila perlu)
cd API
uvicorn main:app --reload --port 8001
```

### 4. ML Restock API & Dasbor Streamlit (`ml-restock/`)

```bash
# Menjalankan ML Restock FastAPI
cd ml-restock/API
pip install -r requirements.txt
uvicorn main:app --reload --port 8002

# Menjalankan Dasbor Streamlit
cd ml-restock/dashboard
pip install -r requirements.txt
streamlit run app.py
```

---

## Pengujian Otomatis

- **Backend Express (`backend/`):**
  ```bash
  cd backend
  npm test
  ```
- **AI Chatbot FastAPI (`ai-chatbot/`):**
  ```bash
  cd ai-chatbot
  pytest tests/test_api.py -v
  ```

---

## Transparansi Dataset

Sesuai dokumentasi pada [`ml-restock/README.md`](ml-restock/README.md), dataset dalam repositori ini disusun dari dua sumber:
- **Data Primer UMKM (`Primer_UMKM`):** 15 produk/suku cadang utama dan 23 baris catatan transaksi dari dokumentasi buku kas manual Silungkang Musik.
- **Data Simulasi Tim (`Sintetis_Tim`):** 3 SKU tambahan, 5.000 baris transaksi simulasi periode 2025–2026 (`clean_transaksi_penjualan.csv` = 5.023 baris bersih), serta 625 pesan pelanggan WhatsApp unik (`clean_pesan_wa.csv`) untuk keperluan pengembangan dan pengujian sistem.
