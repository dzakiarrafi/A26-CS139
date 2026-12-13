"""Catalog RAG retrieval service supporting ChromaDB and lightweight TF-IDF."""

from __future__ import annotations

from dataclasses import dataclass
import importlib.util
import json
import logging
from pathlib import Path
import re
from typing import Dict, List, Literal, Optional, Sequence, Tuple

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas import ProductItem

logger = logging.getLogger(__name__)


SYNONYM_RULES: list[tuple[str, str]] = [
    (r"\bdrum\s+elektrik\b", "electronic drum yamaha dtx452k"),
    (r"\bdrum\s+listrik\b", "electronic drum yamaha dtx452k"),
    (r"\belectronic\s+drum\b", "drum elektrik dtx452k"),
    (r"\bstik\b", "stik drum hickory"),
    (r"\bstick\b", "stik drum hickory"),
    (r"\bs/g\b", "senar gitar"),
    (r"\bsomer\b", "sommer kabel audio"),
    (r"\bspeaca\b", "speaker"),
    (r"\bspiker\b", "speaker"),
    (r"\bkeybord\b", "keyboard arranger"),
    (r"\borgen\b", "keyboard arranger"),
    (r"\borgan\b", "keyboard arranger"),
    (r"\bsabuk\b", "strap sabuk gitar"),
    (r"\bmik\b", "mic mikrofon"),
    (r"\bmikrofon\b", "mic mikrofon"),
    (r"\bspul\b", "spull speaker tweeter"),
    (r"\bf-310\b", "gitar akustik yamaha f310"),
    (r"\bf310\b", "gitar akustik yamaha f310"),
    (r"\balto-sb\b", "subwoofer speaker alto sb"),
    (r"\balto\s+sb\b", "subwoofer speaker alto sb"),
]


def compute_stock_status(
    stok_tersedia: int, stok_minimum: Optional[int]
) -> Literal["Tersedia", "Menipis", "Habis"]:
    """Compute stock status matching docs-qa/api-contract.md."""
    if stok_tersedia <= 0:
        return "Habis"
    threshold = stok_minimum if stok_minimum is not None else 1
    if stok_tersedia <= threshold:
        return "Menipis"
    return "Tersedia"


def expand_synonyms(text: str) -> str:
    """Append domain synonyms so Indonesian colloquial queries match catalog terms."""
    lowered = text.lower()
    expansions = [
        replacement for pattern, replacement in SYNONYM_RULES if re.search(pattern, lowered)
    ]
    if not expansions:
        return text
    return f"{text} {' '.join(expansions)}"


def format_product_document(product: ProductItem) -> str:
    """Format a ProductItem into a clear retrieval & LLM context line."""
    alias = product.alias_utama_buku or "-"
    satuan = product.satuan or "Unit"
    rak = product.lokasi_rak or "-"
    return (
        f"ID produk: {product.product_id}. "
        f"Nama produk: {product.nama_produk_standar}. "
        f"Alias: {alias}. "
        f"Kategori: {product.kategori}. "
        f"Satuan: {satuan}. "
        f"Harga jual standar: Rp{product.harga_jual_standar:,}. "
        f"Stok tersedia: {product.stok_tersedia} {satuan} (Status: {product.status_stok}). "
        f"Lokasi rak: {rak}."
    )


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", expand_synonyms(text).lower()))


def _parse_catalog_entry(entry: dict) -> ProductItem:
    meta = entry.get("metadata", {})
    raw_text = str(entry.get("text", ""))

    name_match = re.search(r"Nama produk:\s*(.+?)\.\s*Alias:", raw_text)
    alias_match = re.search(r"Alias:\s*(.+?)\.\s*Kategori:", raw_text)

    product_id = str(meta.get("product_id") or entry.get("id") or "")
    nama_produk = (
        str(meta.get("nama_produk_standar"))
        if meta.get("nama_produk_standar")
        else (name_match.group(1).strip() if name_match else product_id)
    )
    alias = (
        str(meta.get("alias_utama_buku"))
        if meta.get("alias_utama_buku")
        else (alias_match.group(1).strip() if alias_match else None)
    )

    harga = int(meta.get("harga_jual_standar", 0))
    stok = int(meta.get("stok_tersedia", meta.get("stok_tersedia_seed", 0)))
    stok_min = int(meta.get("stok_minimum", 1))
    lokasi_rak = meta.get("lokasi_rak") or meta.get("lokasi_rak_estimasi")

    return ProductItem(
        product_id=product_id,
        nama_produk_standar=nama_produk,
        alias_utama_buku=alias,
        kategori=str(meta.get("kategori", "Lainnya")),
        satuan=str(meta.get("satuan", "Unit")),
        harga_jual_standar=harga,
        stok_tersedia=stok,
        stok_minimum=stok_min,
        status_stok=compute_stock_status(stok, stok_min),
        lokasi_rak=str(lokasi_rak) if lokasi_rak else None,
    )


@dataclass
class RetrievedItem:
    product: ProductItem
    document: str
    score: float


def _has_chroma_stack() -> bool:
    return (
        importlib.util.find_spec("chromadb") is not None
        and importlib.util.find_spec("sentence_transformers") is not None
    )


class CatalogRAGService:
    """Hybrid catalog retriever using ChromaDB embeddings or lightweight TF-IDF."""

    def __init__(
        self,
        catalog_path: Path,
        rag_backend: str = "auto",
        chroma_dir: Optional[Path] = None,
        embedding_model_name: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    ) -> None:
        self.catalog_path = Path(catalog_path)
        self.chroma_dir = Path(chroma_dir) if chroma_dir else None
        self.embedding_model_name = embedding_model_name
        self.products: List[ProductItem] = []
        self.products_by_id: Dict[str, ProductItem] = {}

        if rag_backend == "chroma":
            self.backend = "chroma" if _has_chroma_stack() else "tfidf"
        elif rag_backend == "auto":
            self.backend = "chroma" if _has_chroma_stack() else "tfidf"
        else:
            self.backend = "tfidf"

        self._tfidf_vectorizer: Optional[TfidfVectorizer] = None
        self._tfidf_matrix = None
        self._embedding_model = None
        self._chroma_collection = None

        self._load_catalog()
        self._init_index()

    def _load_catalog(self) -> None:
        if not self.catalog_path.exists():
            raise FileNotFoundError(
                f"File katalog RAG tidak ditemukan di {self.catalog_path}"
            )
        items: List[ProductItem] = []
        with open(self.catalog_path, "r", encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if not stripped:
                    continue
                items.append(_parse_catalog_entry(json.loads(stripped)))

        self.products = items
        self.products_by_id = {item.product_id: item for item in items}

    def _build_searchable_text(self, product: ProductItem) -> str:
        return expand_synonyms(format_product_document(product))

    def _init_index(self) -> None:
        if self.backend == "chroma":
            try:
                self._init_chroma_index()
                return
            except Exception as exc:
                logger.warning(
                    "Gagal inisialisasi ChromaDB/SentenceTransformer (%s); fallback ke mode TF-IDF.",
                    exc,
                )
                self.backend = "tfidf"
        self._init_tfidf_index(self.products)

    def _init_tfidf_index(
        self, products: Sequence[ProductItem]
    ) -> tuple[TfidfVectorizer, object]:
        docs = [self._build_searchable_text(p) for p in products]
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)
        matrix = vectorizer.fit_transform(docs)
        if products is self.products:
            self._tfidf_vectorizer = vectorizer
            self._tfidf_matrix = matrix
        return vectorizer, matrix

    def _init_chroma_index(self) -> None:
        import chromadb
        from sentence_transformers import SentenceTransformer

        assert self.chroma_dir is not None
        self.chroma_dir.mkdir(parents=True, exist_ok=True)
        self._embedding_model = SentenceTransformer(self.embedding_model_name)

        searchable_docs = [self._build_searchable_text(p) for p in self.products]
        embeddings = self._embedding_model.encode(
            searchable_docs,
            normalize_embeddings=True,
            show_progress_bar=False,
        )

        client = chromadb.PersistentClient(path=str(self.chroma_dir))
        collection = client.get_or_create_collection(
            name="silungkang_katalog",
            metadata={"hnsw:space": "cosine"},
        )
        collection.upsert(
            ids=[p.product_id for p in self.products],
            documents=[format_product_document(p) for p in self.products],
            metadatas=[
                {
                    "product_id": p.product_id,
                    "kategori": p.kategori,
                    "satuan": p.satuan or "Unit",
                }
                for p in self.products
            ],
            embeddings=embeddings.tolist(),
        )
        self._chroma_collection = collection

    def _lexical_bonus(self, query_tokens: set[str], product: ProductItem) -> float:
        if not query_tokens:
            return 0.0
        prod_text = (
            f"{product.product_id} {product.nama_produk_standar} "
            f"{product.alias_utama_buku or ''} {product.kategori}"
        )
        prod_tokens = _tokenize(prod_text)
        overlap = query_tokens.intersection(prod_tokens)
        if not overlap:
            return 0.0
        return min(0.5, 0.22 * len(overlap))

    def _merge_products(
        self, products_context: Optional[List[ProductItem]]
    ) -> List[ProductItem]:
        if not products_context:
            return list(self.products)

        merged: Dict[str, ProductItem] = {p.product_id: p for p in self.products}
        for live_item in products_context:
            existing = merged.get(live_item.product_id)
            if existing is not None:
                merged[live_item.product_id] = ProductItem(
                    product_id=live_item.product_id,
                    nama_produk_standar=live_item.nama_produk_standar
                    or existing.nama_produk_standar,
                    alias_utama_buku=live_item.alias_utama_buku
                    or existing.alias_utama_buku,
                    kategori=live_item.kategori or existing.kategori,
                    satuan=live_item.satuan or existing.satuan,
                    harga_jual_standar=live_item.harga_jual_standar,
                    stok_tersedia=live_item.stok_tersedia,
                    stok_minimum=live_item.stok_minimum
                    if live_item.stok_minimum is not None
                    else existing.stok_minimum,
                    status_stok=live_item.status_stok,
                    lokasi_rak=live_item.lokasi_rak or existing.lokasi_rak,
                )
            else:
                merged[live_item.product_id] = live_item
        return list(merged.values())

    def retrieve(
        self,
        query: str,
        top_k: int = 3,
        product_id: Optional[str] = None,
        products_context: Optional[List[ProductItem]] = None,
        min_score: float = 0.08,
    ) -> List[RetrievedItem]:
        """Retrieve the most relevant catalog products using hybrid similarity."""
        catalog = self._merge_products(products_context)
        catalog_map = {p.product_id: p for p in catalog}

        expanded_query = expand_synonyms(query)
        query_tokens = _tokenize(query)

        if self.backend == "chroma" and self._chroma_collection is not None:
            query_emb = self._embedding_model.encode(
                [expanded_query],
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            res = self._chroma_collection.query(
                query_embeddings=query_emb.tolist(),
                n_results=max(1, self._chroma_collection.count()),
                include=["distances"],
            )
            base_scores: Dict[str, float] = {}
            for pid, dist in zip(res["ids"][0], res["distances"][0]):
                base_scores[pid] = max(0.0, 1.0 - float(dist))
        else:
            if products_context or self._tfidf_vectorizer is None or self._tfidf_matrix is None:
                vectorizer, matrix = self._init_tfidf_index(catalog)
            else:
                vectorizer, matrix = self._tfidf_vectorizer, self._tfidf_matrix

            q_vec = vectorizer.transform([expanded_query])
            sims = cosine_similarity(q_vec, matrix).flatten()
            base_scores = {
                catalog[idx].product_id: float(sims[idx])
                for idx in range(len(catalog))
            }

        scored: List[Tuple[float, ProductItem]] = []
        for product in catalog:
            base = base_scores.get(product.product_id, 0.0)
            bonus = self._lexical_bonus(query_tokens, product)
            scored.append((base + bonus, product))

        scored.sort(key=lambda pair: pair[0], reverse=True)

        results: List[RetrievedItem] = []
        seen_ids: set[str] = set()

        if product_id and product_id in catalog_map:
            focused = catalog_map[product_id]
            results.append(
                RetrievedItem(
                    product=focused,
                    document=format_product_document(focused),
                    score=1.0,
                )
            )
            seen_ids.add(focused.product_id)

        for score, product in scored:
            if len(results) >= top_k:
                break
            if product.product_id in seen_ids:
                continue
            if score < min_score and not (product_id and product.product_id == product_id):
                continue
            results.append(
                RetrievedItem(
                    product=product,
                    document=format_product_document(product),
                    score=round(float(score), 4),
                )
            )
            seen_ids.add(product.product_id)

        return results
