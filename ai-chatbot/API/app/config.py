"""Configuration loader for Silungkang Musik AI Chatbot FastAPI service."""

from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
from typing import List

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - optional dependency
    load_dotenv = None

API_DIR = Path(__file__).resolve().parents[1]
ARTIFACTS_DIR = API_DIR / "artifacts"
MODEL_CACHE_DIR = API_DIR / ".model_cache"

# Ensure HuggingFace / SentenceTransformer cache stays inside writable project dir (e.g. aaPanel 'www' user)
os.environ.setdefault("HF_HOME", str(MODEL_CACHE_DIR))
os.environ.setdefault("SENTENCE_TRANSFORMERS_HOME", str(MODEL_CACHE_DIR))

if load_dotenv is not None:
    load_dotenv(API_DIR / ".env")
    load_dotenv(API_DIR.parent / ".env")


def _parse_origins(raw: str) -> List[str]:
    origins = [item.strip() for item in raw.split(",") if item.strip()]
    return origins or ["*"]


@dataclass(frozen=True)
class Settings:
    """Runtime configuration read from environment variables."""

    gemini_api_key: str
    gemini_model: str
    gemini_temperature: float
    ai_api_key: str
    allowed_origins: List[str]
    rag_backend: str
    embedding_model_name: str
    chroma_dir: Path
    catalog_path: Path
    model_path: Path
    metadata_path: Path
    rag_top_k: int
    memory_max_turns: int
    memory_max_sessions: int
    store_whatsapp_phone: str
    store_name: str
    store_address: str


def get_settings() -> Settings:
    """Build a Settings object from current environment variables."""
    chroma_env = os.getenv("CHROMA_DIR", "").strip()
    chroma_dir = Path(chroma_env) if chroma_env else (API_DIR / "chroma_catalog_db")

    rag_top_k_raw = os.getenv("RAG_TOP_K", "5").strip()
    try:
        rag_top_k = max(1, int(rag_top_k_raw))
    except ValueError:
        rag_top_k = 5

    rag_backend = os.getenv("RAG_BACKEND", "auto").strip().lower()
    if rag_backend not in {"auto", "chroma", "tfidf"}:
        rag_backend = "auto"

    temp_raw = os.getenv("GEMINI_TEMPERATURE", "0.2").strip()
    try:
        gemini_temperature = min(2.0, max(0.0, float(temp_raw)))
    except ValueError:
        gemini_temperature = 0.2

    def _parse_pos_int(env_name: str, default: int) -> int:
        raw = os.getenv(env_name, str(default)).strip()
        try:
            return max(1, int(raw))
        except ValueError:
            return default

    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite",
        gemini_temperature=gemini_temperature,
        ai_api_key=os.getenv("AI_API_KEY", "").strip(),
        allowed_origins=_parse_origins(os.getenv("ALLOWED_ORIGINS", "*")),
        rag_backend=rag_backend,
        embedding_model_name=os.getenv(
            "EMBEDDING_MODEL_NAME",
            "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        ).strip(),
        chroma_dir=chroma_dir,
        catalog_path=ARTIFACTS_DIR / "catalog_rag_documents.jsonl",
        model_path=ARTIFACTS_DIR / "model_intent.joblib",
        metadata_path=ARTIFACTS_DIR / "model_metadata.json",
        rag_top_k=rag_top_k,
        memory_max_turns=_parse_pos_int("MEMORY_MAX_TURNS", 6),
        memory_max_sessions=_parse_pos_int("MEMORY_MAX_SESSIONS", 500),
        store_whatsapp_phone=os.getenv("STORE_WHATSAPP_PHONE", "6283159379185").strip()
        or "6283159379185",
        store_name=os.getenv("STORE_NAME", "Silungkang Musik").strip()
        or "Silungkang Musik",
        store_address=os.getenv("STORE_ADDRESS", "Jl. Permindo No. 36, Padang Barat, Padang").strip()
        or "Jl. Permindo No. 36, Padang Barat, Padang",
    )
