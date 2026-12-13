"""Pydantic v2 request and response schemas for Silungkang Musik AI API."""

from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_message_text(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Pesan tidak boleh kosong atau hanya berisi spasi.")
    if len(cleaned) > 500:
        raise ValueError("Panjang pesan maksimal 500 karakter.")
    return cleaned


class ProductItem(BaseModel):
    """Catalog item returned alongside RAG answers or supplied by Express."""

    product_id: str = Field(..., examples=["PRD-002"])
    nama_produk_standar: str = Field(..., examples=["Speaker Aktif Baretone 15 Inch"])
    alias_utama_buku: Optional[str] = Field(default=None, examples=["Baretone"])
    kategori: str = Field(..., examples=["Speaker"])
    satuan: Optional[str] = Field(default=None, examples=["Unit"])
    harga_jual_standar: int = Field(..., ge=0, examples=[2450000])
    stok_tersedia: int = Field(..., ge=0, examples=[4])
    stok_minimum: Optional[int] = Field(default=None, ge=0, examples=[2])
    status_stok: Literal["Tersedia", "Menipis", "Habis"] = Field(
        ..., examples=["Tersedia"]
    )
    lokasi_rak: Optional[str] = Field(default=None, examples=["Rak-A2"])


class WhatsAppCTA(BaseModel):
    """WhatsApp call-to-action payload for frontend/Express integration."""

    show: bool = Field(..., examples=[True])
    phone: str = Field(..., examples=["6285159785585"])
    label: str = Field(..., examples=["Pesan via WA"])
    url: str = Field(
        ...,
        examples=[
            "https://wa.me/6285159785585?text=Halo%20Silungkang%20Musik"
        ],
    )


class IntentRequest(BaseModel):
    """Request body for standalone 4-intent classification."""

    message: str = Field(
        ...,
        description="Teks pesan pelanggan (1-500 karakter).",
        examples=["Bang, Speaker Baretone 15 inch masih ready?"],
    )

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        return _validate_message_text(value)


class IntentResponse(BaseModel):
    """Response body for standalone 4-intent classification."""

    intent: str = Field(..., examples=["tanya_produk"])
    confidence: float = Field(..., ge=0.0, le=1.0, examples=[0.9642])
    probabilities: Dict[str, float] = Field(
        ...,
        examples=[
            {
                "keluhan": 0.012,
                "lainnya": 0.008,
                "pemesanan": 0.0158,
                "tanya_produk": 0.9642,
            }
        ],
    )
    is_out_of_context: bool = Field(..., examples=[False])


class ChatRequest(BaseModel):
    """Request body for /chat (Express gateway -> FastAPI AI)."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "session_id": "sess-9f8e7d6c-1234-4abc-9def-0123456789ab",
                "message": "Bang, Speaker Baretone 15 inch masih ready? Harganya berapa?",
                "product_id": "PRD-002",
                "top_k": 3,
            }
        }
    )

    message: str = Field(
        ...,
        description="Pesan pelanggan untuk diklasifikasi dan dijawab oleh asisten AI (1-500 karakter).",
        examples=["Bang, Speaker Baretone 15 inch masih ready? Harganya berapa?"],
    )
    session_id: Optional[str] = Field(
        default=None,
        description="Identitas sesi chat dari client/Express.",
        examples=["sess-9f8e7d6c-1234-4abc-9def-0123456789ab"],
    )
    product_id: Optional[str] = Field(
        default=None,
        description="ID produk spesifik jika widget dibuka dari halaman detail produk.",
        examples=["PRD-002"],
    )
    top_k: int = Field(
        default=3,
        ge=1,
        le=10,
        description="Jumlah maksimal produk katalog yang diambil oleh retriever.",
    )
    products_context: Optional[List[ProductItem]] = Field(
        default=None,
        description="Opsional: data stok & harga live dari PostgreSQL yang dikirim Express.",
    )

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        return _validate_message_text(value)

    @field_validator("session_id", "product_id")
    @classmethod
    def normalize_optional_str(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class ChatResponse(BaseModel):
    """Structured response returned by /chat."""

    session_id: Optional[str] = Field(
        default=None, examples=["sess-9f8e7d6c-1234-4abc-9def-0123456789ab"]
    )
    intent: Optional[str] = Field(..., examples=["tanya_produk"])
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0, examples=[0.9512])
    is_out_of_context: bool = Field(..., examples=[False])
    is_fallback: bool = Field(..., examples=[False])
    fallback_reason: Optional[str] = Field(default=None, examples=[None])
    reply: str = Field(
        ...,
        examples=[
            "Speaker Aktif Baretone 15 Inch masih ready ya (4 unit) dengan harga Rp2.450.000."
        ],
    )
    products: List[ProductItem] = Field(default_factory=list)
    whatsapp_cta: WhatsAppCTA


class HealthResponse(BaseModel):
    """Health status returned by GET /health."""

    status: str = Field(..., examples=["healthy"])
    intent_model_loaded: bool = Field(..., examples=[True])
    intent_model_name: Optional[str] = Field(
        default=None, examples=["TF-IDF + Logistic Regression"]
    )
    rag_backend: str = Field(..., examples=["chroma"])
    catalog_documents_count: int = Field(..., examples=[18])
    gemini_configured: bool = Field(..., examples=[True])
    gemini_model: str = Field(..., examples=["gemini-3.5-flash-lite"])
    active_memory_sessions: int = Field(default=0, examples=[0])
