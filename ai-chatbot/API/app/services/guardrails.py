"""Guardrails, out-of-context detection, and store-policy reply helpers."""

from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Optional
from urllib.parse import quote

from app.schemas import WhatsAppCTA

OOC_REFUSAL_REPLY = (
    "Maaf, saya khusus membantu informasi produk, stok, dan pemesanan alat musik "
    "di Silungkang Musik Padang. Ada alat musik atau suku cadang yang sedang dicari?"
)

# Keywords indicating the query refers to musical instruments / store catalog
MUSIC_PRODUCT_KEYWORDS = {
    "gitar",
    "drum",
    "speaker",
    "subwoofer",
    "keyboard",
    "orgen",
    "organ",
    "kabel",
    "konektor",
    "mic",
    "mikrofon",
    "wireless",
    "head",
    "stik",
    "stick",
    "snappy",
    "snare",
    "senar",
    "s/g",
    "capo",
    "strap",
    "sabuk",
    "tripod",
    "stand",
    "spull",
    "spul",
    "tweeter",
    "baretone",
    "alto",
    "yamaha",
    "dtx",
    "dtx452",
    "f310",
    "f-310",
    "sommer",
    "somer",
    "remo",
    "hickory",
    "alat musik",
    "suku cadang",
    "aksesoris",
    "katalog",
    "elektronik",
    "elektrik",
    "akustik",
    "vokal",
    "audio",
    "pengeras suara",
    "sound system",
    "alat petik",
    "panggung",
    "band",
    "studio",
    "prd-",
}

# Store operational / commerce keywords
STORE_DOMAIN_KEYWORDS = MUSIC_PRODUCT_KEYWORDS | {
    "silungkang",
    "permindo",
    "toko musik",
    "stok",
    "ready",
    "tersedia",
    "rak",
    "etalase",
    "pesanan",
    "pesan",
    "order",
    "booking",
    "beli",
    "borong",
    "dp",
    "uang muka",
    "pelunasan",
    "lunas",
    "transfer",
    "mandiri",
    "madn",
    "tunai",
    "keluhan",
    "komplain",
    "rusak",
    "cacat",
    "kresek",
    "tukar",
    "garansi",
    "jam buka",
    "buka",
    "tutup",
    "alamat",
    "lokasi",
    "pengiriman",
    "kirim",
    "ongkir",
    "whatsapp",
    "wa",
}

# Explicit out-of-context topics (matches A26-44 requirements & Cycle 1 OOC rows)
OOC_PATTERNS = [
    r"\bresep\b",
    r"\bmasak(an)?\b",
    r"\brendang\b",
    r"\bmakanan\b",
    r"\bcuaca\b",
    r"\bhujan\b",
    r"\bprakiraan\b",
    r"\bpresiden\b",
    r"\bpolitik\b",
    r"\bpemilu\b",
    r"\bpilkada\b",
    r"\bsepak\s*bola\b",
    r"\bliga\s*champions\b",
    r"\bpiala\s*dunia\b",
    r"\bintegral\b",
    r"\bturunan\b",
    r"\bmatematika\b",
    r"\bsakit\s*gigi\b",
    r"\bobat\b",
    r"\bdokter\b",
    r"\bdiet\b",
    r"\bberat\s*badan\b",
    r"\bwisata\b",
    r"\bpantai\b",
    r"\bbali\b",
    r"\bkpr\b",
    r"\bpinjaman\b",
    r"\bemas\b",
    r"\bantam\b",
    r"\bpegadaian\b",
    r"\bsaham\b",
    r"\bbitcoin\b",
    r"\bcrypto\b",
    r"\bpython\b",
    r"\bscraping\b",
    r"\bjavascript\b",
    r"\bcoding\b",
    r"\bprogram\b",
    r"\bterjemah(kan)?\b",
    r"\bcerpen\b",
    r"\bpuisi\b",
    r"\bfilm\b",
    r"\banime\b",
    r"\bberita\b",
    r"\bkuis\b",
    r"\bhukum\s*fisika\b",
    r"\brelativitas\b",
    r"\bkompor\b",
    r"\bkulkas\b",
    r"\bmesin\s*cuci\b",
    r"\bsetrika\b",
    r"\bkasur\b",
    r"\bsofa\b",
    r"\blaptop\b",
    r"\bhandphone\b",
    r"\bsepatu\b",
]

GREETING_PATTERNS = [
    r"^(selamat\s+(pagi|siang|sore|malam)|halo|hai|hi|hello|pagi|siang|sore|malam|assalamualaikum|permisi)\b",
    r"\b(terima\s*kasih|makasih|thanks|thank\s*you)\b",
]

COMPLAINT_KEYWORDS = {
    "rusak",
    "bermasalah",
    "cacat",
    "komplain",
    "keluhan",
    "kresek",
    "patah",
    "putus",
    "garansi",
    "tukar",
    "retur",
    "kecewa",
    "tidak berfungsi",
    "ga nyala",
    "nggak nyala",
    "gak nyala",
}

ORDER_COMPLAINT_HINTS = COMPLAINT_KEYWORDS | {"booking", "keep"}


@dataclass
class GuardrailDecision:
    """Result of evaluating intent + domain guardrails on user message."""

    intent: str
    is_out_of_context: bool
    operational_reply: Optional[str] = None
    show_whatsapp: bool = True


def _contains_any(text_lower: str, keywords: set[str]) -> bool:
    for kw in keywords:
        if " " in kw or "-" in kw or "/" in kw:
            if kw in text_lower:
                return True
        else:
            if re.search(rf"\b{re.escape(kw)}\b", text_lower):
                return True
    return False


def has_music_product_keyword(text_lower: str) -> bool:
    return _contains_any(text_lower, MUSIC_PRODUCT_KEYWORDS)


def has_store_domain_keyword(text_lower: str) -> bool:
    return _contains_any(text_lower, STORE_DOMAIN_KEYWORDS)


def has_ooc_keyword(text_lower: str) -> bool:
    return any(re.search(pattern, text_lower) for pattern in OOC_PATTERNS)


def is_greeting_or_thanks(text_lower: str) -> bool:
    return any(re.search(pattern, text_lower) for pattern in GREETING_PATTERNS)


def build_whatsapp_cta(
    phone: str,
    show: bool = True,
    label: str = "Hubungi WA",
    text_query: str = "",
) -> WhatsAppCTA:
    """Build WhatsApp CTA payload with URL-encoded prefilled message."""
    base_url = f"https://wa.me/{phone}"
    url = f"{base_url}?text={quote(text_query)}" if text_query else base_url
    return WhatsAppCTA(show=show, phone=phone, label=label, url=url)


def _format_display_phone(phone: str) -> str:
    if phone.startswith("62") and len(phone) >= 11:
        local = "0" + phone[2:]
        return f"{local[:4]}-{local[4:8]}-{local[8:]}"
    return phone


def _build_operational_reply(
    text_lower: str,
    store_name: str,
    store_address: str,
    phone: str,
) -> Optional[str]:
    display_phone = _format_display_phone(phone)

    if any(k in text_lower for k in ("terima kasih", "makasih", "thanks", "thank you")):
        return (
            f"Sama-sama! Senang bisa membantu di {store_name}. "
            "Jika nanti butuh info produk, cek stok, atau pemesanan alat musik, silakan chat lagi ya."
        )

    if any(k in text_lower for k in ("jam buka", "hari minggu", "buka jam", "tutup jam", "jam berapa")):
        return (
            f"Untuk jadwal buka terbaru {store_name} ({store_address}), silakan konfirmasi langsung "
            f"ke admin WhatsApp kami di {display_phone} agar kami pastikan sebelum Anda berkunjung."
        )

    if any(k in text_lower for k in ("alamat", "lokasi", "permindo", "sebelah mana")):
        return (
            f"Toko {store_name} berlokasi di {store_address}. "
            f"Jika butuh patokan rute atau janjian ambil barang, hubungi WhatsApp kami di {display_phone}."
        )

    if any(k in text_lower for k in ("metode pembayaran", "transfer mandiri", "tunai", "cara bayar", "pembayaran")):
        return (
            f"Di {store_name}, pembayaran dapat dilakukan secara Tunai di toko maupun Transfer Mandiri "
            f"(termasuk konfirmasi DP). Untuk detail rekening dan transaksi, hubungi admin WA kami di {display_phone}."
        )

    if any(k in text_lower for k in ("pengiriman", "luar sumatera", "luar kota", "ekspedisi", "travel", "kirim ke")):
        return (
            f"{store_name} melayani pembelian langsung di toko maupun pengiriman keluar kota "
            f"(seperti travel/ekspedisi sesuai kesepakatan). Silakan konsultasikan ongkir dan jadwal kirim lewat WA {display_phone}."
        )

    if any(k in text_lower for k in ("nomor wa", "whatsapp", "sales", "kontak admin")):
        return (
            f"Nomor WhatsApp resmi admin {store_name} adalah {display_phone}. "
            "Anda bisa langsung menekan tombol WhatsApp di bawah untuk terhubung."
        )

    if is_greeting_or_thanks(text_lower):
        return (
            f"Halo! Selamat datang di {store_name} ({store_address}). "
            "Ada alat musik, speaker, kabel, atau suku cadang yang ingin Anda tanyakan?"
        )

    return None


def evaluate_guardrail(
    message: str,
    predicted_intent: str,
    confidence: float,
    store_name: str,
    store_address: str,
    phone: str,
) -> GuardrailDecision:
    """Apply multi-layer guardrails on top of ML intent predictions."""
    text_lower = message.lower().strip()
    music_match = has_music_product_keyword(text_lower)
    domain_match = has_store_domain_keyword(text_lower)
    ooc_match = has_ooc_keyword(text_lower)

    # 1. Explicit out-of-context topics without any musical instrument context
    if ooc_match and not music_match:
        return GuardrailDecision(
            intent="lainnya",
            is_out_of_context=True,
            operational_reply=OOC_REFUSAL_REPLY,
            show_whatsapp=False,
        )

    # 1b. Explicit complaint cues take priority over noisy ML classifier predictions
    if _contains_any(text_lower, COMPLAINT_KEYWORDS):
        return GuardrailDecision(
            intent="keluhan",
            is_out_of_context=False,
            show_whatsapp=True,
        )

    # 1c. Pure greetings/thanks without product keywords go straight to Store FAQ
    if is_greeting_or_thanks(text_lower) and not music_match and not _contains_any(text_lower, {"booking", "order", "pesan", "beli", "dp"}):
        op_reply = _build_operational_reply(
            text_lower, store_name=store_name, store_address=store_address, phone=phone
        )
        return GuardrailDecision(
            intent="lainnya",
            is_out_of_context=False,
            operational_reply=op_reply,
            show_whatsapp=True,
        )

    # 2. Predicted 'lainnya' handling (separate valid store FAQ/greetings vs OOC)
    if predicted_intent == "lainnya":
        op_reply = _build_operational_reply(
            text_lower, store_name=store_name, store_address=store_address, phone=phone
        )
        if op_reply is not None and not _contains_any(text_lower, ORDER_COMPLAINT_HINTS):
            return GuardrailDecision(
                intent="lainnya",
                is_out_of_context=False,
                operational_reply=op_reply,
                show_whatsapp=True,
            )
        if music_match:
            return GuardrailDecision(
                intent="tanya_produk",
                is_out_of_context=False,
                show_whatsapp=True,
            )
        return GuardrailDecision(
            intent="lainnya",
            is_out_of_context=True,
            operational_reply=OOC_REFUSAL_REPLY,
            show_whatsapp=False,
        )

    # 3. Low-confidence non-domain queries should be safely rejected as out-of-context
    if confidence < 0.45 and not domain_match:
        if is_greeting_or_thanks(text_lower):
            op_reply = _build_operational_reply(
                text_lower, store_name=store_name, store_address=store_address, phone=phone
            )
            return GuardrailDecision(
                intent="lainnya",
                is_out_of_context=False,
                operational_reply=op_reply,
                show_whatsapp=True,
            )
        return GuardrailDecision(
            intent="lainnya",
            is_out_of_context=True,
            operational_reply=OOC_REFUSAL_REPLY,
            show_whatsapp=False,
        )

    # 4. Catch unambiguous store operational FAQs without order/product cues
    if (
        predicted_intent in {"tanya_produk", "pemesanan"}
        and not music_match
        and not _contains_any(text_lower, {"booking", "order", "pesan", "beli", "dp"})
    ):
        op_reply = _build_operational_reply(
            text_lower, store_name=store_name, store_address=store_address, phone=phone
        )
        if op_reply is not None and any(
            k in text_lower
            for k in (
                "jam buka",
                "buka jam",
                "tutup jam",
                "jam berapa",
                "hari minggu",
                "alamat",
                "lokasi",
                "nomor wa",
                "whatsapp",
            )
        ):
            return GuardrailDecision(
                intent="lainnya",
                is_out_of_context=False,
                operational_reply=op_reply,
                show_whatsapp=True,
            )

    return GuardrailDecision(
        intent=predicted_intent,
        is_out_of_context=False,
        show_whatsapp=True,
    )
