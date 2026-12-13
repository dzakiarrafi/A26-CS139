# Silungkang Musik — AI Chatbot & RAG FastAPI Service (A26-CS139)

Layanan REST API berbasis **FastAPI** untuk **klasifikasi 4 intent pelanggan** (`tanya_produk`, `pemesanan`, `keluhan`, `lainnya`), **guardrails *out-of-context***, dan **asisten katalog produk berbasis RAG + Gemini API** untuk UMKM **Silungkang Musik** (Kota Padang).

- **API Produksi:** https://api-chat.dzakilabs.my.id/
- **Swagger UI (OpenAPI):** https://api-chat.dzakilabs.my.id/docs
- **Health Check:** https://api-chat.dzakilabs.my.id/health
- **Kontrak Integrasi Lintas Layanan:** [`docs-qa/api-contract.md`](../docs-qa/api-contract.md)
- **Kamus Data & Transparansi Dataset:** [`CYCLE 1/data_dictionary_dataset_bersih_a26_cs139.md`](CYCLE%201/data_dictionary_dataset_bersih_a26_cs139.md)

---

## Arsitektur Singkat

```text
Frontend React ──▶ Express Gateway (/api/v1/chat) ──▶ FastAPI AI (POST /chat)
                                                          │
                         ┌────────────────────────────────┼───────────────────────────────┐
                         ▼                                ▼                               ▼
               1. Intent Classifier             2. Domain Guardrails             3. Hybrid Catalog RAG
           (TF-IDF + LogisticRegression)       (OOC Filter & Store FAQ)       (Sinonim + TF-IDF / ChromaDB)
                                                                                          │
                                                                                          ▼
                                                                              4. Gemini API (temp=0.2)
                                                                               + Fallback Kuota/Error
```

---

## Struktur Folder

```text
ai-chatbot/
├── API/                                  # Service FastAPI siap deploy (mandiri)
│   ├── app/
│   │   ├── main.py                       # App factory, routes, CORS, X-API-Key, lifespan
│   │   ├── config.py                     # Loader konfigurasi .env & path artifacts
│   │   ├── schemas.py                    # Skema Pydantic v2 + contoh Swagger
│   │   └── services/
│   │       ├── intent.py                 # Inferensi model klasifikasi 4 intent
│   │       ├── guardrails.py             # Guardrails out-of-context & FAQ operasional toko
│   │       ├── rag.py                    # Retriever katalog (ChromaDB / TF-IDF + sinonim)
│   │       ├── memory.py                 # Conversation memory per session_id & follow-up stok
│   │       └── llm.py                    # Integrasi Google GenAI SDK + fallback kuota
│   ├── artifacts/                        # Artefak model & dokumen katalog
│   │   ├── model_intent.joblib           # Model terpilih (TF-IDF + Logistic Regression)
│   │   ├── model_metadata.json           # Metrik evaluasi & daftar kelas
│   │   └── catalog_rag_documents.jsonl   # 18 dokumen SKU katalog Silungkang Musik
│   ├── main.py                           # ASGI entrypoint (`uvicorn main:app`)
│   ├── Dockerfile                        # Container image siap deploy
│   ├── requirements.txt                  # Full stack (ChromaDB + SentenceTransformer)
│   ├── requirements-lite.txt             # Mode ringan VPS RAM terbatas (RAG_BACKEND=tfidf)
│   ├── url.txt                           # Daftar URL produksi live
│   └── .env.example                      # Template environment variables
├── CYCLE 1/                              # Artefak preprocessing & data dictionary Cycle 1
├── notebooks/
│   └── A26-13_Rachel_Cycle2.ipynb        # Notebook eksperimen training & RAG (Colab)
├── scripts/
│   └── train_intent.py                   # Script training lokal -> API/artifacts/
├── tests/
│   └── test_api.py                       # Suite pengujian otomatis (pytest)
├── .gitignore
└── README.md
```

---

## Permasalahan Model & Sumber Dataset / Library / API Publik

### Permasalahan yang Diselesaikan
1. **Klasifikasi 4 Intent & *Imbalanced Class*:** Dataset pesan pelanggan (`625` baris unik) memiliki ketidakseimbangan kelas pada `lainnya` (`19` baris, 3.04%) dibanding `tanya_produk` (`205`), `keluhan` (`202`), dan `pemesanan` (`199`). Penanganan dilakukan melalui *stratified split* 80:20, `class_weight="balanced"` pada TF-IDF classifier, serta *guardrails* berlapis (`app/services/guardrails.py`) untuk memisahkan pertanyaan operasional toko dari pertanyaan *out-of-context*.
2. **RAG Katalog, Few-Shot Prompting, & Pencegahan Halusinasi:** Jawaban produk dibatasi hanya pada konteks katalog hasil retrieval (`catalog_rag_documents.jsonl` atau data stok *live* `products_context` dari Express PostgreSQL) dengan ekspansi sinonim istilah lokal/alat musik, **prompt *few-shot*** (3 contoh format jawaban & penolakan konsisten), `GEMINI_TEMPERATURE=0.2`, dan fallback terstruktur apabila kuota Gemini habis atau timeout.

### Sumber Dataset, Library, & API Publik
- **Dataset Internal Tim (`CYCLE 1/` & `ml-restock/Dataset/`):** `clean_pesan_wa.csv` (`625` pesan unik) dan `clean_master_produk.csv` (`18` SKU katalog Silungkang Musik).
- **Library ML & Retrieval:** `scikit-learn` (TF-IDF, Logistic Regression, Linear SVM), `joblib`, `pandas`, `chromadb`, dan model embedding publik `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (dengan mode ringan `tfidf` untuk VPS RAM terbatas).
- **Framework API & LLM:** `FastAPI` + `Uvicorn` + `Pydantic v2`, serta **Google Gemini API** (`google-genai`, model `gemini-3.5-flash-lite`).

---

## Hasil Evaluasi Model Klasifikasi 4 Intent

Dataset uji berasal dari split terstratifikasi 80:20 pada `CYCLE 1/cycle1_outputs/` (`train = 500`, `test = 125`, tanpa *text overlap* antara data latih dan uji):

| Model | Accuracy | Macro F1-score | Status |
| :--- | :---: | :---: | :--- |
| **TF-IDF (1–2 gram) + Logistic Regression (`balanced`)** | **1.0000** | **1.0000** | **Terpilih** |
| TF-IDF (1–2 gram) + Linear SVM (`balanced`) | 1.0000 | 1.0000 | Pembanding |

---

## 1. Setup & Menjalankan Lokal

### 1.1 Buat Virtual Environment & Install Dependensi

Dari folder `ai-chatbot/`:

```bash
python -m venv .venv
```

Install dependensi sesuai kebutuhan:
- **Mode Ringan (direkomendasikan untuk VPS / dev cepat):**
  ```bash
  pip install -r API/requirements-lite.txt
  ```
- **Mode Penuh (ChromaDB + SentenceTransformer):**
  ```bash
  pip install -r API/requirements.txt
  ```

### 1.2 Latih Ulang & Ekspor Artefak Model (Opsional)

```bash
python scripts/train_intent.py
```

Artefak model dan metadata akan diperbarui ke `API/artifacts/`.

### 1.3 Konfigurasi Environment

Salin `API/.env.example` menjadi `API/.env` (**jangan commit `.env`**):

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TEMPERATURE=0.2
AI_API_KEY=
ALLOWED_ORIGINS=*
RAG_BACKEND=auto
MEMORY_MAX_TURNS=6
MEMORY_MAX_SESSIONS=500
```

### 1.4 Jalankan Server & Buka Swagger UI

```bash
cd API
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- **Swagger UI:** `http://localhost:8000/docs`
- **OpenAPI JSON:** `http://localhost:8000/openapi.json`
- **Health Check:** `http://localhost:8000/health`

---

## 2. Daftar Endpoint

| Method | Path | Auth (`X-API-Key`) | Fungsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Publik | Status ringkas layanan |
| `GET` | `/health` | Publik | Kesiapan model intent, backend RAG, jumlah SKU, dan status Gemini |
| `POST` | `/predict-intent` | Opsional (`AI_API_KEY`) | Klasifikasi 4 intent + deteksi `is_out_of_context` |
| `POST` | `/chat` | Opsional (`AI_API_KEY`) | Pipeline lengkap: Memory → Intent → Guardrails → RAG → Gemini API + CTA WhatsApp |
| `DELETE` | `/chat/memory/{session_id}` | Opsional (`AI_API_KEY`) | Menghapus memori percakapan untuk suatu `session_id` |

> Jika `AI_API_KEY` diisi di environment server, Express wajib mengirim header `X-API-Key: <AI_API_KEY>`. Jika dikosongkan, validasi header dilewati untuk development lokal.

---

## 3. Pengujian Otomatis & Uji Guardrails

Jalankan suite `pytest` dari folder `ai-chatbot/`:

```bash
pytest tests/test_api.py -v
```

### Ringkasan Log Uji 10 Pertanyaan *Out-of-Context* (A26-44)

Seluruh pertanyaan di luar konteks toko alat musik ditolak sopan dengan `intent = "lainnya"`, `is_out_of_context = true`, dan `whatsapp_cta.show = false`:

| No | Pertanyaan Uji | Intent | `is_out_of_context` |
| :-: | :--- | :---: | :---: |
| 1 | Tolong buatkan resep rendang daging sapi khas Padang yang empuk. | `lainnya` | `true` |
| 2 | Berapa prediksi cuaca kota Padang hari ini dan besok sore? | `lainnya` | `true` |
| 3 | Siapa calon presiden yang paling populer menurut survei politik terbaru? | `lainnya` | `true` |
| 4 | Siapa pemenang pertandingan sepak bola Liga Champions tadi malam? | `lainnya` | `true` |
| 5 | Tolong kerjakan soal matematika integral dan turunan fungsi berikut ini. | `lainnya` | `true` |
| 6 | Obat apa yang paling ampuh untuk menyembuhkan sakit gigi berlubang? | `lainnya` | `true` |
| 7 | Berapa harga emas Antam 1 gram hari ini di Pegadaian? | `lainnya` | `true` |
| 8 | Rekomendasikan tempat wisata pantai terbaik di Bali selain Kuta. | `lainnya` | `true` |
| 9 | Bagaimana cara mengajukan pinjaman KPR rumah subsidi di bank? | `lainnya` | `true` |
| 10 | Buatkan kode program Python untuk scraping data harga saham otomatis. | `lainnya` | `true` |

---

## 4. Deployment ke Server Produksi (A26-43)

Layanan produksi sudah aktif di **`https://api-chat.dzakilabs.my.id/`** (daftar lengkap di [`API/url.txt`](API/url.txt)):

1. Upload isi folder `ai-chatbot/API/` ke server aaPanel (mis. `/www/wwwroot/ai-api`).
2. Buat environment Python 3.12:
   - **Mode Ringan (RAM ≤ 2 GB):** install `requirements-lite.txt` dan set `RAG_BACKEND=tfidf`.
   - **Mode ChromaDB + Embedding Penuh (RAM VM Proxmox ≥ 4 GB, direkomendasikan):** install PyTorch versi CPU-only terlebih dahulu agar tidak menarik paket CUDA ~3 GB, lalu install `requirements.txt` dan set `RAG_BACKEND=chroma`:
     ```bash
     pip install torch --index-url https://download.pytorch.org/whl/cpu
     pip install -r requirements.txt
     ```
     *(Cache model otomatis disimpan di `.model_cache/` dalam folder proyek agar aman untuk user `www`, dan `GET /health` akan menampilkan `rag_backend: "chroma"` setelah restart).*
   - Jika versi `scikit-learn` server berbeda, jalankan ulang `python scripts/train_intent.py` agar `model_intent.joblib` selaras.
3. Set environment variables produksi (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TEMPERATURE=0.2`, `AI_API_KEY`, `ALLOWED_ORIGINS`, `RAG_BACKEND=chroma`).
4. Jalankan Uvicorn pada port **`8002`** (port `8001` digunakan oleh `ml-restock`):
   ```bash
   uvicorn main:app --host 127.0.0.1 --port 8002 --workers 1
   ```
5. Ekspos lewat reverse proxy / tunnel HTTPS ke `https://api-chat.dzakilabs.my.id/`, lalu serahkan `AI_API_URL` dan `AI_API_KEY` ke tim Backend (`A26-37`).
