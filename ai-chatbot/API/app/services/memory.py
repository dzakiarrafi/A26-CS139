"""Per-session conversation memory and follow-up resolution helpers."""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass, field
import re
from typing import List, Optional

from app.schemas import ProductItem
from app.services.guardrails import MUSIC_PRODUCT_KEYWORDS
from app.services.rag import expand_synonyms


@dataclass
class SessionMemory:
    """In-memory state for a single chat session."""

    history: List[dict] = field(default_factory=list)
    last_product: Optional[ProductItem] = None


_STOPWORDS = {
    "kak",
    "bang",
    "min",
    "admin",
    "berapa",
    "stok",
    "tersedia",
    "ready",
    "ada",
    "apakah",
    "harga",
    "harganya",
    "untuk",
    "produk",
    "saya",
    "mau",
    "beli",
    "pesan",
    "order",
    "booking",
    "unit",
    "pcs",
    "buah",
    "bisa",
    "kah",
    "kalau",
    "yang",
    "masih",
    "ini",
    "itu",
    "di",
    "ke",
    "dan",
    "atau",
}

_FOLLOWUP_PATTERNS = [
    r"\bharga(nya)?\b",
    r"\bstok(nya)?\b",
    r"\bready\b",
    r"\brak\b",
    r"\blokasi\b",
    r"\bdetail(nya)?\b",
    r"\bspesifikasi\b",
    r"\bsatuan(nya)?\b",
    r"\byang\s+(tadi|itu)\b",
    r"\bproduk\s+(tadi|itu|tersebut)\b",
    r"\bberapa(an)?\b",
]

_STORE_FAQ_PATTERNS = [
    r"\bjam\s*buka\b",
    r"\bhari\s*minggu\b",
    r"\bmetode\s*pembayaran\b",
    r"\bcara\s*bayar\b",
    r"\balamat\s*(lengkap\s*)?toko\b",
    r"\bpengiriman\b",
    r"\bnomor\s*wa\b",
    r"\bwhatsapp\b",
]

_PURCHASE_INTENT_WORDS = (
    "beli",
    "pesan",
    "borong",
    "ambil",
    "order",
    "booking",
    "butuh",
)


def _format_rupiah(amount: int) -> str:
    return f"Rp{amount:,}".replace(",", ".")


def _matched_music_keywords(text_lower: str) -> set[str]:
    matched: set[str] = set()
    for kw in MUSIC_PRODUCT_KEYWORDS:
        if " " in kw or "-" in kw or "/" in kw:
            if kw in text_lower:
                matched.add(kw)
        elif re.search(rf"\b{re.escape(kw)}\b", text_lower):
            matched.add(kw)
    return matched


def mentions_different_product(message: str, last_product: Optional[ProductItem]) -> bool:
    """Return True if the message names a music product unrelated to last_product."""
    if last_product is None:
        return False
    msg_keywords = _matched_music_keywords(message.lower())
    if not msg_keywords:
        return False

    product_text = expand_synonyms(
        f"{last_product.product_id} {last_product.nama_produk_standar} "
        f"{last_product.alias_utama_buku or ''} {last_product.kategori}"
    ).lower()
    product_tokens = set(re.findall(r"[a-z0-9]+", product_text))

    for kw in msg_keywords:
        kw_tokens = set(re.findall(r"[a-z0-9]+", expand_synonyms(kw).lower()))
        if kw_tokens & product_tokens:
            return False
    return True


def is_followup_product_question(message: str) -> bool:
    """Detect product follow-up questions that omit the product name."""
    text_lower = message.lower().strip()
    if any(re.search(p, text_lower) for p in _STORE_FAQ_PATTERNS):
        return False
    return any(re.search(p, text_lower) for p in _FOLLOWUP_PATTERNS)


def select_product_for_memory(
    query: str, products: List[ProductItem]
) -> Optional[ProductItem]:
    """Choose the best matching ProductItem from retrieved candidates for memory."""
    if not products:
        return None
    query_words = set(re.findall(r"[a-z0-9]+", expand_synonyms(query).lower())) - _STOPWORDS
    best_product = products[0]
    best_score = 0
    for product in products:
        prod_text = expand_synonyms(
            f"{product.product_id} {product.nama_produk_standar} "
            f"{product.alias_utama_buku or ''} {product.kategori}"
        ).lower()
        name_words = set(re.findall(r"[a-z0-9]+", prod_text))
        score = len(query_words & name_words)
        if score > best_score:
            best_score = score
            best_product = product
    return best_product


def handle_stock_followup(
    message: str, last_product: Optional[ProductItem]
) -> Optional[str]:
    """Answer follow-up quantity purchase checks using remembered last_product."""
    if last_product is None:
        return None
    if mentions_different_product(message, last_product):
        return None

    text_lower = message.lower()
    if not any(re.search(rf"\b{word}\b", text_lower) for word in _PURCHASE_INTENT_WORDS):
        return None

    match = re.search(r"\b(\d+)\b", text_lower)
    if not match:
        return None

    jumlah = int(match.group(1))
    if jumlah <= 0:
        return None

    stok = int(last_product.stok_tersedia)
    nama = last_product.nama_produk_standar
    satuan = (last_product.satuan or "unit").lower()
    harga = _format_rupiah(last_product.harga_jual_standar)

    if stok <= 0:
        return (
            f"Mohon maaf, stok {nama} ({last_product.product_id}) saat ini sedang habis. "
            "Silakan hubungi admin WhatsApp kami untuk info jadwal restock."
        )

    if jumlah <= stok:
        sisa = stok - jumlah
        return (
            f"Bisa, {nama} ({last_product.product_id}) saat ini tersedia {stok} {satuan} "
            f"dengan harga {harga}/{satuan}. Permintaan {jumlah} {satuan} bisa dipenuhi "
            f"(perkiraan sisa stok: {sisa} {satuan}). Silakan konfirmasi pemesanan via WhatsApp admin kami."
        )

    return (
        f"Mohon maaf, stok {nama} ({last_product.product_id}) saat ini hanya tersedia {stok} {satuan}, "
        f"sedangkan permintaan Anda {jumlah} {satuan}. Silakan hubungi admin WhatsApp kami untuk konfirmasi lebih lanjut."
    )


class ConversationMemoryService:
    """Bounded in-memory store keeping recent turns and last_product per session_id."""

    def __init__(self, max_turns: int = 6, max_sessions: int = 500) -> None:
        self.max_turns = max(1, max_turns)
        self.max_sessions = max(1, max_sessions)
        self._sessions: OrderedDict[str, SessionMemory] = OrderedDict()

    @property
    def active_sessions_count(self) -> int:
        return len(self._sessions)

    def get(self, session_id: Optional[str]) -> SessionMemory:
        if not session_id:
            return SessionMemory()
        mem = self._sessions.get(session_id)
        if mem is None:
            return SessionMemory()
        self._sessions.move_to_end(session_id)
        return mem

    def update(
        self,
        session_id: Optional[str],
        user_message: str,
        assistant_reply: str,
        product: Optional[ProductItem] = None,
    ) -> None:
        if not session_id:
            return
        mem = self._sessions.get(session_id)
        if mem is None:
            mem = SessionMemory()
            self._sessions[session_id] = mem
        else:
            self._sessions.move_to_end(session_id)

        mem.history.append({"user": user_message, "assistant": assistant_reply})
        mem.history = mem.history[-self.max_turns :]
        if product is not None:
            mem.last_product = product

        while len(self._sessions) > self.max_sessions:
            self._sessions.popitem(last=False)

    def clear(self, session_id: str) -> bool:
        return self._sessions.pop(session_id, None) is not None
