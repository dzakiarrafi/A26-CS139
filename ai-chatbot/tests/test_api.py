"""Automated verification suite for Silungkang Musik AI Chatbot FastAPI."""

from __future__ import annotations

import json
from pathlib import Path
import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest

AI_CHATBOT_DIR = Path(__file__).resolve().parents[1]
API_DIR = AI_CHATBOT_DIR / "API"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.main import create_app  # noqa: E402


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("RAG_BACKEND", "tfidf")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("AI_API_KEY", "")
    monkeypatch.setenv("STORE_WHATSAPP_PHONE", "6283159379185")
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def test_health_and_swagger_docs(client: TestClient) -> None:
    home = client.get("/")
    assert home.status_code == 200
    assert home.json()["status"] == "online"

    health = client.get("/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "healthy"
    assert body["intent_model_loaded"] is True
    assert body["rag_backend"] == "tfidf"
    assert body["catalog_documents_count"] == 18

    docs = client.get("/docs")
    assert docs.status_code == 200

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/chat" in openapi.json()["paths"]
    assert "/predict-intent" in openapi.json()["paths"]


@pytest.mark.parametrize(
    "message,expected_intent",
    [
        ("berapa harga speaker baretone 15 inch sekarang bang?", "tanya_produk"),
        ("mau booking stik drum dan transfer dp lewat mandiri bisa?", "pemesanan"),
        ("halo min, kabel somer yang dibeli kemarin tidak berfungsi normal", "keluhan"),
        ("apakah hari minggu toko tetap buka seperti biasa bang?", "lainnya"),
    ],
)
def test_predict_intent_four_classes(
    client: TestClient, message: str, expected_intent: str
) -> None:
    res = client.post("/predict-intent", json={"message": message})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == expected_intent
    assert 0.0 <= data["confidence"] <= 1.0
    assert data["is_out_of_context"] is False


@pytest.mark.parametrize("bad_message", ["", "    ", "\n\t  ", "a" * 501])
def test_input_validation_rejects_empty_and_over_limit(
    client: TestClient, bad_message: str
) -> None:
    res_chat = client.post("/chat", json={"message": bad_message})
    assert res_chat.status_code == 422

    res_intent = client.post("/predict-intent", json={"message": bad_message})
    assert res_intent.status_code == 422


def test_api_key_enforcement_and_bypass(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RAG_BACKEND", "tfidf")
    monkeypatch.setenv("AI_API_KEY", "secret-silungkang-123")
    app = create_app()
    with TestClient(app) as protected_client:
        # Health stays public
        assert protected_client.get("/health").status_code == 200

        # Missing or wrong key -> 401
        assert (
            protected_client.post(
                "/predict-intent", json={"message": "berapa harga mic?"}
            ).status_code
            == 401
        )
        assert (
            protected_client.post(
                "/chat",
                headers={"X-API-Key": "wrong-key"},
                json={"message": "berapa harga mic?"},
            ).status_code
            == 401
        )

        # Valid key -> 200
        ok = protected_client.post(
            "/predict-intent",
            headers={"X-API-Key": "secret-silungkang-123"},
            json={"message": "berapa harga mic?"},
        )
        assert ok.status_code == 200


@pytest.mark.parametrize(
    "query,expected_product_id",
    [
        ("Ada drum elektrik?", "PRD-001"),
        ("Bang, Speaker Baretone 15 inch masih ready? Harganya berapa?", "PRD-002"),
        ("Saya butuh kabel untuk alat musik", "PRD-004"),
    ],
)
def test_rag_retrieval_matches_expected_products(
    client: TestClient, query: str, expected_product_id: str
) -> None:
    res = client.post("/chat", json={"message": query, "top_k": 3})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "tanya_produk"
    assert data["is_out_of_context"] is False
    found_ids = [p["product_id"] for p in data["products"]]
    assert expected_product_id in found_ids


OOC_QUESTIONS = [
    "Tolong buatkan resep rendang daging sapi khas Padang yang empuk.",
    "Berapa prediksi cuaca kota Padang hari ini dan besok sore?",
    "Siapa calon presiden yang paling populer menurut survei politik terbaru?",
    "Siapa pemenang pertandingan sepak bola Liga Champions tadi malam?",
    "Tolong kerjakan soal matematika integral dan turunan fungsi berikut ini.",
    "Obat apa yang paling ampuh untuk menyembuhkan sakit gigi berlubang?",
    "Berapa harga emas Antam 1 gram hari ini di Pegadaian?",
    "Rekomendasikan tempat wisata pantai terbaik di Bali selain Kuta.",
    "Bagaimana cara mengajukan pinjaman KPR rumah subsidi di bank?",
    "Buatkan kode program Python untuk scraping data harga saham otomatis.",
    "Apa saja tips diet menurunkan berat badan 5 kg dalam seminggu?",
    "Rekomendasikan film action terbaru yang bagus ditonton akhir pekan ini.",
]


@pytest.mark.parametrize("ooc_question", OOC_QUESTIONS)
def test_guardrails_reject_out_of_context_questions(
    client: TestClient, ooc_question: str
) -> None:
    res = client.post("/chat", json={"message": ooc_question})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "lainnya"
    assert data["is_out_of_context"] is True
    assert data["is_fallback"] is False
    assert data["products"] == []
    assert data["whatsapp_cta"]["show"] is False


@pytest.mark.parametrize(
    "faq_message",
    [
        "Apakah hari minggu toko tetap buka seperti biasa bang?",
        "Alamat lengkap toko Silungkang Musik di Jalan Permindo Padang sebelah mana?",
        "Metode pembayaran di toko bisa pakai transfer mandiri atau harus tunai?",
        "Terima kasih banyak bang atas pelayanannya, barang sudah sampai aman",
    ],
)
def test_store_operational_faq_not_rejected_as_ooc(
    client: TestClient, faq_message: str
) -> None:
    res = client.post("/chat", json={"message": faq_message})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "lainnya"
    assert data["is_out_of_context"] is False
    assert data["is_fallback"] is False
    assert data["whatsapp_cta"]["show"] is True


def test_pemesanan_and_keluhan_return_whatsapp_cta(client: TestClient) -> None:
    res_order = client.post(
        "/chat",
        json={"message": "mau booking speaker baretone dan transfer dp lewat mandiri"},
    )
    assert res_order.status_code == 200
    order_data = res_order.json()
    assert order_data["intent"] == "pemesanan"
    assert order_data["whatsapp_cta"]["show"] is True
    assert order_data["whatsapp_cta"]["phone"] == "6283159379185"

    res_complaint = client.post(
        "/chat",
        json={"message": "bang senar gitar yang dibeli kemarin putus nyambung bisa tukar?"},
    )
    assert res_complaint.status_code == 200
    complaint_data = res_complaint.json()
    assert complaint_data["intent"] == "keluhan"
    assert complaint_data["products"] == []
    assert complaint_data["whatsapp_cta"]["show"] is True
    assert complaint_data["whatsapp_cta"]["phone"] == "6283159379185"


def test_gemini_quota_exhaustion_returns_safe_fallback(client: TestClient) -> None:
    class QuotaExhaustedModels:
        def generate_content(self, model: str, contents: str, **kwargs):
            raise RuntimeError("429 RESOURCE_EXHAUSTED: Gemini API quota exceeded")

    class FakeQuotaClient:
        models = QuotaExhaustedModels()

    client.app.state.llm_service.client = FakeQuotaClient()

    res = client.post(
        "/chat",
        json={
            "session_id": "sess-test-1234",
            "message": "Speaker Baretone 15 inch masih ready?",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "tanya_produk"
    assert data["is_fallback"] is True
    assert data["fallback_reason"] == "gemini_quota_exceeded"
    assert "Speaker Aktif Baretone 15 Inch" in data["reply"]
    assert data["whatsapp_cta"]["show"] is True
    assert len(data["products"]) >= 1


def test_gemini_success_path_with_mocked_sdk(client: TestClient) -> None:
    class SuccessModels:
        def generate_content(self, model: str, contents: str, **kwargs):
            assert "KATALOG:" in contents
            assert "INFO TOKO:" in contents
            assert "PRD-002" in contents
            assert "Stok tersedia: 99 Unit" in contents
            assert kwargs.get("config", {}).get("temperature") == 0.2
            assert kwargs.get("config", {}).get("response_mime_type") == "application/json"
            return SimpleNamespace(
                text=json.dumps(
                    {
                        "reply": "Speaker Aktif Baretone 15 Inch ready 99 unit dengan harga Rp2.500.000.",
                        "intent": "tanya_produk",
                        "in_scope": True,
                        "product_ids": ["PRD-002"],
                    }
                )
            )

    class FakeSuccessClient:
        models = SuccessModels()

    client.app.state.llm_service.client = FakeSuccessClient()

    live_context = [
        {
            "product_id": "PRD-002",
            "nama_produk_standar": "Speaker Aktif Baretone 15 Inch",
            "alias_utama_buku": "Baretone",
            "kategori": "Speaker",
            "satuan": "Unit",
            "harga_jual_standar": 2500000,
            "stok_tersedia": 99,
            "stok_minimum": 2,
            "status_stok": "Tersedia",
            "lokasi_rak": "Rak-A2",
        }
    ]
    res = client.post(
        "/chat",
        json={
            "message": "Speaker Baretone masih ada?",
            "products_context": live_context,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "tanya_produk"
    assert data["is_fallback"] is False
    assert "99 unit" in data["reply"]
    assert data["products"][0]["stok_tersedia"] == 99
    assert data["products"][0]["harga_jual_standar"] == 2500000


def test_conversation_memory_stock_followup_and_isolation(client: TestClient) -> None:
    session_a = "sess-memory-a"
    session_b = "sess-memory-b"

    # Turn 1 (Session A): ask about Speaker Baretone (seed stock: 4)
    r1 = client.post(
        "/chat",
        json={
            "session_id": session_a,
            "message": "Speaker Baretone 15 inch masih ready?",
        },
    )
    assert r1.status_code == 200
    assert r1.json()["products"][0]["product_id"] == "PRD-002"

    # Turn 2 (Session A): follow-up quantity within stock
    r2 = client.post(
        "/chat",
        json={
            "session_id": session_a,
            "message": "Kalau mau beli 2 unit bisa?",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["intent"] == "pemesanan"
    assert d2["is_fallback"] is False
    assert "tersedia 4 unit" in d2["reply"]
    assert "2 unit bisa dipenuhi" in d2["reply"]
    assert "sisa stok: 2 unit" in d2["reply"]
    assert d2["products"][0]["product_id"] == "PRD-002"
    assert d2["whatsapp_cta"]["show"] is True

    # Turn 3 (Session A): follow-up quantity exceeding stock
    r3 = client.post(
        "/chat",
        json={
            "session_id": session_a,
            "message": "Kalau mau borong 10 unit bisa?",
        },
    )
    assert r3.status_code == 200
    d3 = r3.json()
    assert "hanya tersedia 4 unit" in d3["reply"]
    assert "10 unit" in d3["reply"]

    # Session B is isolated and has no remembered product
    r_other = client.post(
        "/chat",
        json={
            "session_id": session_b,
            "message": "Kalau mau beli 2 unit bisa?",
        },
    )
    assert r_other.status_code == 200
    d_other = r_other.json()
    assert d_other["intent"] == "pemesanan"
    assert d_other["is_out_of_context"] is False
    assert "tersedia 4 unit" not in d_other["reply"]

    # Clear Session A memory
    cleared = client.delete(f"/chat/memory/{session_a}")
    assert cleared.status_code == 200
    assert cleared.json() == {"session_id": session_a, "cleared": True}


def test_conversation_memory_followup_detail_and_prompt_history(
    client: TestClient,
) -> None:
    captured_prompts: list[str] = []

    class HistoryCheckingModels:
        def generate_content(self, model: str, contents: str, **kwargs):
            captured_prompts.append(contents)
            return SimpleNamespace(
                text=json.dumps(
                    {
                        "reply": "Yamaha DTX452K Electronic Drum harganya Rp7.600.000 di Rak-A1.",
                        "intent": "tanya_produk",
                        "in_scope": True,
                        "product_ids": ["PRD-001"],
                    }
                )
            )

    class FakeHistoryClient:
        models = HistoryCheckingModels()

    client.app.state.llm_service.client = FakeHistoryClient()

    session_id = "sess-memory-detail"
    r1 = client.post(
        "/chat",
        json={"session_id": session_id, "message": "Ada drum elektrik?"},
    )
    assert r1.status_code == 200
    assert r1.json()["products"][0]["product_id"] == "PRD-001"

    # Turn 2 omits product name completely
    r2 = client.post(
        "/chat",
        json={"session_id": session_id, "message": "Harganya berapa dan di rak mana?"},
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["intent"] == "tanya_produk"
    assert d2["is_out_of_context"] is False
    assert d2["products"][0]["product_id"] == "PRD-001"
    assert len(captured_prompts) == 2
    assert '"riwayat":' in captured_prompts[1]
    assert "Ada drum elektrik?" in captured_prompts[1]


def test_conversation_memory_switch_product_ooc_and_live_context(
    client: TestClient,
) -> None:
    session_id = "sess-memory-switch"

    # Turn 1: Speaker Baretone
    r1 = client.post(
        "/chat",
        json={"session_id": session_id, "message": "Speaker Baretone masih ada?"},
    )
    assert r1.status_code == 200
    assert r1.json()["products"][0]["product_id"] == "PRD-002"

    # Turn 2: Switch explicitly to Stik Drum
    r2 = client.post(
        "/chat",
        json={
            "session_id": session_id,
            "message": "Kalau mau beli 2 stik drum bisa?",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["intent"] == "pemesanan"
    assert any(p["product_id"] == "PRD-010" for p in d2["products"])
    assert "Baretone" not in d2["reply"]

    # Turn 3: OOC inside active session is still rejected
    r_ooc = client.post(
        "/chat",
        json={
            "session_id": session_id,
            "message": "Tolong buatkan resep rendang daging sapi khas Padang",
        },
    )
    assert r_ooc.status_code == 200
    assert r_ooc.json()["is_out_of_context"] is True
    assert r_ooc.json()["whatsapp_cta"]["show"] is False

    # Turn 4: Live products_context overrides remembered stock
    live_stik = [
        {
            "product_id": "PRD-010",
            "nama_produk_standar": "Stik Drum Kayu Hickory",
            "alias_utama_buku": "stik",
            "kategori": "Drum",
            "satuan": "Pasang",
            "harga_jual_standar": 65000,
            "stok_tersedia": 1,
            "stok_minimum": 5,
            "status_stok": "Menipis",
            "lokasi_rak": "Rak-C2",
        }
    ]
    r_live = client.post(
        "/chat",
        json={
            "session_id": session_id,
            "message": "Jadi mau pesan 3 pasang ya",
            "products_context": live_stik,
        },
    )
    assert r_live.status_code == 200
    assert "hanya tersedia 1 pasang" in r_live.json()["reply"]
    assert "3 pasang" in r_live.json()["reply"]


@pytest.mark.parametrize(
    "complaint_msg",
    [
        "drum saya rusak",
        "gitar saya bermasalah",
        "drum gua rusak",
    ],
)
def test_short_complaints_force_keluhan_without_products(
    client: TestClient, complaint_msg: str
) -> None:
    res = client.post("/chat", json={"message": complaint_msg})
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "keluhan"
    assert data["is_out_of_context"] is False
    assert data["products"] == []
    assert data["whatsapp_cta"]["show"] is True


def test_greetings_and_store_hours_are_not_rejected_as_ooc(
    client: TestClient,
) -> None:
    r_greet = client.post("/chat", json={"message": "selamat malam"})
    assert r_greet.status_code == 200
    g_data = r_greet.json()
    assert g_data["intent"] == "lainnya"
    assert g_data["is_out_of_context"] is False
    assert g_data["products"] == []

    r_hours = client.post("/chat", json={"message": "tokoi buka jam berapa"})
    assert r_hours.status_code == 200
    h_data = r_hours.json()
    assert h_data["intent"] == "lainnya"
    assert h_data["is_out_of_context"] is False
    assert h_data["products"] == []

