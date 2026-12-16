"""FastAPI REST API for Silungkang Musik 4-Intent Classifier & RAG Catalog Assistant."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import os
import secrets
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Request, Security
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader

from app.config import Settings, get_settings
from app.schemas import (
    ChatRequest,
    ChatResponse,
    HealthResponse,
    IntentRequest,
    IntentResponse,
    ProductItem,
)
from app.services.guardrails import (
    OOC_REFUSAL_REPLY,
    build_whatsapp_cta,
    evaluate_guardrail,
    has_music_product_keyword,
    has_ooc_keyword,
)
from app.services.intent import IntentService
from app.services.llm import GeminiService, GenerationResult, build_fallback_reply
from app.services.memory import (
    ConversationMemoryService,
    handle_stock_followup,
    is_followup_product_question,
    mentions_different_product,
    select_product_for_memory,
)
from app.services.rag import CatalogRAGService


logger = logging.getLogger(__name__)

API_KEY_HEADER = APIKeyHeader(name="X-API-Key", auto_error=False)


def verify_api_key(api_key: Optional[str] = Security(API_KEY_HEADER)) -> None:
    """Validate X-API-Key header when AI_API_KEY is configured in environment."""
    expected_key = os.getenv("AI_API_KEY", "").strip()
    if not expected_key:
        return
    if not api_key or not secrets.compare_digest(api_key, expected_key):
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing X-API-Key header",
        )


def _init_services(app: FastAPI, settings: Settings) -> None:
    app.state.settings = settings
    app.state.intent_service = IntentService(
        model_path=settings.model_path,
        metadata_path=settings.metadata_path,
    )
    app.state.rag_service = CatalogRAGService(
        catalog_path=settings.catalog_path,
        rag_backend=settings.rag_backend,
        chroma_dir=settings.chroma_dir,
        embedding_model_name=settings.embedding_model_name,
    )
    app.state.llm_service = GeminiService(
        api_key=settings.gemini_api_key,
        model_name=settings.gemini_model,
        store_name=settings.store_name,
        temperature=settings.gemini_temperature,
    )
    app.state.memory_service = ConversationMemoryService(
        max_turns=settings.memory_max_turns,
        max_sessions=settings.memory_max_sessions,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    _init_services(app, settings)
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title="Silungkang Musik - AI Chatbot & RAG API",
        description=(
            "REST API layanan klasifikasi 4 intent pelanggan (`tanya_produk`, "
            "`pemesanan`, `keluhan`, `lainnya`), guardrails out-of-context, dan "
            "asisten katalog berbasis RAG + Gemini API untuk UMKM Silungkang Musik Padang."
        ),
        version="1.0.0",
        lifespan=lifespan,
        openapi_tags=[
            {"name": "Health", "description": "Status kesiapan layanan AI & model."},
            {"name": "Intent", "description": "Klasifikasi 4 intent pesan pelanggan."},
            {"name": "Chat", "description": "Pipeline lengkap Intent + Guardrails + RAG."},
        ],
    )

    allow_all = "*" in settings.allowed_origins
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=not allow_all,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/", tags=["Health"])
    def home() -> dict:
        return {
            "status": "online",
            "application": "Silungkang Musik AI Chatbot API",
            "docs_url": "/docs",
        }

    @application.get("/health", response_model=HealthResponse, tags=["Health"])
    def health(request: Request) -> HealthResponse:
        intent_svc: IntentService = request.app.state.intent_service
        rag_svc: CatalogRAGService = request.app.state.rag_service
        llm_svc: GeminiService = request.app.state.llm_service
        memory_svc: ConversationMemoryService = request.app.state.memory_service
        runtime_settings: Settings = request.app.state.settings

        return HealthResponse(
            status="healthy" if intent_svc.is_loaded else "degraded",
            intent_model_loaded=intent_svc.is_loaded,
            intent_model_name=intent_svc.model_name,
            rag_backend=rag_svc.backend,
            catalog_documents_count=len(rag_svc.products),
            gemini_configured=llm_svc.is_configured,
            gemini_model=runtime_settings.gemini_model,
            active_memory_sessions=memory_svc.active_sessions_count,
        )

    @application.post(
        "/predict-intent",
        response_model=IntentResponse,
        dependencies=[Depends(verify_api_key)],
        tags=["Intent"],
    )
    def predict_intent(payload: IntentRequest, request: Request) -> IntentResponse:
        intent_svc: IntentService = request.app.state.intent_service
        runtime_settings: Settings = request.app.state.settings

        raw_intent, confidence, probabilities = intent_svc.predict(payload.message)
        decision = evaluate_guardrail(
            message=payload.message,
            predicted_intent=raw_intent,
            confidence=confidence,
            store_name=runtime_settings.store_name,
            store_address=runtime_settings.store_address,
            phone=runtime_settings.store_whatsapp_phone,
        )
        return IntentResponse(
            intent=decision.intent,
            confidence=confidence,
            probabilities=probabilities,
            is_out_of_context=decision.is_out_of_context,
        )

    @application.delete(
        "/chat/memory/{session_id}",
        dependencies=[Depends(verify_api_key)],
        tags=["Chat"],
    )
    def clear_chat_memory(session_id: str, request: Request) -> dict:
        memory_svc: ConversationMemoryService = request.app.state.memory_service
        cleared = memory_svc.clear(session_id)
        return {"session_id": session_id, "cleared": cleared}

    @application.post(
        "/chat",
        response_model=ChatResponse,
        dependencies=[Depends(verify_api_key)],
        tags=["Chat"],
    )
    def chat(payload: ChatRequest, request: Request) -> ChatResponse:
        intent_svc: IntentService = request.app.state.intent_service
        rag_svc: CatalogRAGService = request.app.state.rag_service
        llm_svc: GeminiService = request.app.state.llm_service
        memory_svc: ConversationMemoryService = request.app.state.memory_service
        runtime_settings: Settings = request.app.state.settings

        phone = runtime_settings.store_whatsapp_phone
        session_mem = memory_svc.get(payload.session_id)

        # Refresh remembered product with live Express context or catalog cache
        effective_last_product: Optional[ProductItem] = session_mem.last_product
        if effective_last_product is not None:
            if payload.products_context:
                live_map = {p.product_id: p for p in payload.products_context}
                effective_last_product = live_map.get(
                    effective_last_product.product_id, effective_last_product
                )
            elif effective_last_product.product_id in rag_svc.products_by_id:
                effective_last_product = rag_svc.products_by_id[
                    effective_last_product.product_id
                ]

        msg_lower = payload.message.lower().strip()

        # 0. Jalur utama: Gemini melihat seluruh katalog + riwayat.
        #    Alur aturan di bawah hanya dipakai bila Gemini gagal.
        llm_error: Optional[str] = None
        if llm_svc.is_configured:
            catalog = rag_svc._merge_products(payload.products_context)
            try:
                result = llm_svc.converse(
                    query=payload.message,
                    catalog=catalog,
                    history=session_mem.history,
                    focused_product_id=payload.product_id,
                )
            except Exception as exc:
                logger.warning("Gemini gagal, pakai alur cadangan: %s", exc)
                llm_error = "gemini_unavailable"
                if any(t in str(exc).lower() for t in ("429", "quota", "resource_exhausted")):
                    llm_error = "gemini_quota_exceeded"
            else:
                by_id = {p.product_id: p for p in catalog}
                products = [by_id[i] for i in result.product_ids] if result.in_scope else []
                intent = result.intent if result.in_scope else "lainnya"
                memory_svc.update(
                    payload.session_id,
                    payload.message,
                    result.reply,
                    product=products[0] if products else effective_last_product,
                )
                label = {
                    "keluhan": "Laporkan via WhatsApp",
                    "pemesanan": "Chat WhatsApp Admin",
                }.get(intent, "Chat WhatsApp")
                wa_text = {
                    "keluhan": "Halo Silungkang Musik, saya ingin menyampaikan kendala terkait pembelian produk.",
                    "pemesanan": "Halo Silungkang Musik, saya ingin konfirmasi pesanan.",
                }.get(intent, "Halo Silungkang Musik, saya ingin bertanya.")
                if products and intent != "keluhan":
                    wa_text += f" Produk: {products[0].nama_produk_standar} ({products[0].product_id})."
                return ChatResponse(
                    session_id=payload.session_id,
                    intent=intent,
                    confidence=intent_svc.predict(payload.message)[1],
                    is_out_of_context=not result.in_scope,
                    is_fallback=False,
                    reply=result.reply,
                    products=products,
                    whatsapp_cta=build_whatsapp_cta(
                        phone, show=result.in_scope, label=label, text_query=wa_text
                    ),
                )

        # 1. Explicit OOC guardrail always takes priority (never bypassed by memory)
        if has_ooc_keyword(msg_lower) and not has_music_product_keyword(msg_lower):
            return ChatResponse(
                session_id=payload.session_id,
                intent="lainnya",
                confidence=1.0,
                is_out_of_context=True,
                is_fallback=llm_error is not None,
                fallback_reason=llm_error,
                reply=OOC_REFUSAL_REPLY,
                products=[],
                whatsapp_cta=build_whatsapp_cta(phone, show=False, label="Hubungi WA"),
            )

        # 2. Check follow-up purchase quantity against remembered product
        followup_stock_reply = handle_stock_followup(
            payload.message, effective_last_product
        )
        if followup_stock_reply is not None and effective_last_product is not None:
            memory_svc.update(
                payload.session_id,
                payload.message,
                followup_stock_reply,
                product=effective_last_product,
            )
            return ChatResponse(
                session_id=payload.session_id,
                intent="pemesanan",
                confidence=1.0,
                is_out_of_context=False,
                is_fallback=llm_error is not None,
                fallback_reason=llm_error,
                reply=followup_stock_reply,
                products=[effective_last_product],
                whatsapp_cta=build_whatsapp_cta(
                    phone,
                    show=True,
                    label="Pesan via WA",
                    text_query=(
                        f"Halo Silungkang Musik, saya ingin memesan "
                        f"{effective_last_product.nama_produk_standar} "
                        f"({effective_last_product.product_id})."
                    ),
                ),
            )

        raw_intent, confidence, _ = intent_svc.predict(payload.message)
        decision = evaluate_guardrail(
            message=payload.message,
            predicted_intent=raw_intent,
            confidence=confidence,
            store_name=runtime_settings.store_name,
            store_address=runtime_settings.store_address,
            phone=phone,
        )

        # Resolve product follow-up questions that omit the product name
        effective_product_id = payload.product_id
        if (
            effective_last_product is not None
            and not has_music_product_keyword(msg_lower)
            and not mentions_different_product(payload.message, effective_last_product)
            and is_followup_product_question(payload.message)
        ):
            effective_product_id = (
                effective_product_id or effective_last_product.product_id
            )
            decision.intent = "tanya_produk"
            decision.is_out_of_context = False
            decision.operational_reply = None

        # Semantic rescue via ChromaDB jika ditolak hanya karena confidence rendah (bukan OOC eksplisit)
        if decision.is_out_of_context and rag_svc.backend == "chroma":
            semantic_hits = rag_svc.retrieve(
                query=payload.message,
                top_k=1,
                products_context=payload.products_context,
                min_score=0.48,
            )
            if semantic_hits:
                decision.intent = "tanya_produk"
                decision.is_out_of_context = False
                decision.operational_reply = None

        # 3. Out-of-context guardrail
        if decision.is_out_of_context:
            return ChatResponse(
                session_id=payload.session_id,
                intent="lainnya",
                confidence=confidence,
                is_out_of_context=True,
                is_fallback=llm_error is not None,
                fallback_reason=llm_error,
                reply=decision.operational_reply or OOC_REFUSAL_REPLY,
                products=[],
                whatsapp_cta=build_whatsapp_cta(phone, show=False, label="Hubungi WA"),
            )

        # 4. Valid store operational info / greeting ('lainnya' non-OOC)
        if decision.intent == "lainnya":
            reply_text = decision.operational_reply or (
                f"Halo! Ada produk atau informasi {runtime_settings.store_name} yang bisa saya bantu?"
            )
            memory_svc.update(
                payload.session_id,
                payload.message,
                reply_text,
                product=effective_last_product,
            )
            return ChatResponse(
                session_id=payload.session_id,
                intent="lainnya",
                confidence=confidence,
                is_out_of_context=False,
                is_fallback=llm_error is not None,
                fallback_reason=llm_error,
                reply=reply_text,
                products=[],
                whatsapp_cta=build_whatsapp_cta(
                    phone,
                    show=True,
                    label="Chat WhatsApp",
                    text_query="Halo Silungkang Musik, saya ingin bertanya tentang toko.",
                ),
            )

        # 5. Ordering or Complaint intents -> route smoothly to WhatsApp PIC
        if decision.intent in {"pemesanan", "keluhan"}:
            if decision.intent == "pemesanan":
                retrieved = rag_svc.retrieve(
                    query=payload.message,
                    top_k=2,
                    product_id=effective_product_id,
                    products_context=payload.products_context,
                    min_score=0.22,
                )
                matched_products = [item.product for item in retrieved]
                if not matched_products and effective_last_product is not None and not mentions_different_product(payload.message, effective_last_product):
                    matched_products = [effective_last_product]

                reply_text = (
                    "Siap! Untuk konfirmasi stok akhir, pembayaran (Tunai / Transfer Mandiri), "
                    "dan pengambilan atau pengiriman barang, silakan lanjut langsung ke WhatsApp PIC kami:"
                )
                wa_label = "Chat WhatsApp Admin"
                wa_text = "Halo Silungkang Musik, saya ingin konfirmasi pesanan."
                if matched_products:
                    wa_text = (
                        f"Halo Silungkang Musik, saya ingin memesan "
                        f"{matched_products[0].nama_produk_standar} ({matched_products[0].product_id})."
                    )
            else:
                matched_products = []
                reply_text = (
                    "Mohon maaf atas kendala yang Anda alami. Tim kami siap membantu pengecekan "
                    "dan tindak lanjut keluhan Anda langsung melalui WhatsApp admin resmi kami:"
                )
                wa_label = "Laporkan via WhatsApp"
                wa_text = "Halo Silungkang Musik, saya ingin menyampaikan kendala terkait pembelian produk."

            memory_product = (
                select_product_for_memory(payload.message, matched_products)
                or effective_last_product
            )
            memory_svc.update(
                payload.session_id,
                payload.message,
                reply_text,
                product=memory_product,
            )
            return ChatResponse(
                session_id=payload.session_id,
                intent=decision.intent,
                confidence=confidence,
                is_out_of_context=False,
                is_fallback=llm_error is not None,
                fallback_reason=llm_error,
                reply=reply_text,
                products=matched_products,
                whatsapp_cta=build_whatsapp_cta(
                    phone,
                    show=True,
                    label=wa_label,
                    text_query=wa_text,
                ),
            )

        # 6. Product inquiry ('tanya_produk') -> RAG retrieval + Gemini API
        retrieved = rag_svc.retrieve(
            query=payload.message,
            top_k=payload.top_k,
            product_id=effective_product_id,
            products_context=payload.products_context,
        )
        matched_products = [item.product for item in retrieved]
        if llm_error and matched_products:
            # Gemini baru saja gagal; jangan panggil ulang.
            gen_result = GenerationResult(
                reply=build_fallback_reply(matched_products, runtime_settings.store_name),
                is_fallback=True,
                fallback_reason=llm_error,
            )
        else:
            gen_result = llm_svc.generate_catalog_reply(
                query=payload.message,
                retrieved_items=retrieved,
                history=session_mem.history,
            )

        # If LLM explicitly refused the query as out-of-context, suppress irrelevant product cards
        reply_lower = gen_result.reply.lower()
        if (
            "khusus membantu informasi produk" in reply_lower
            or "di luar konteks" in reply_lower
        ):
            return ChatResponse(
                session_id=payload.session_id,
                intent="lainnya",
                confidence=confidence,
                is_out_of_context=True,
                is_fallback=False,
                reply=gen_result.reply,
                products=[],
                whatsapp_cta=build_whatsapp_cta(phone, show=False, label="Hubungi WA"),
            )

        # Narrow attached cards to items actually referenced by the LLM reply when unambiguous
        if not gen_result.is_fallback and len(matched_products) > 1:
            mentioned = [
                item
                for item in matched_products
                if item.nama_produk_standar.lower() in reply_lower
                or item.product_id.lower() in reply_lower
            ]
            if mentioned:
                matched_products = mentioned

        wa_query = "Halo Silungkang Musik, saya ingin menanyakan ketersediaan produk."
        if matched_products:
            top_item = matched_products[0]
            wa_query = (
                f"Halo Silungkang Musik, saya ingin tanya {top_item.nama_produk_standar} "
                f"({top_item.product_id})"
            )

        memory_product = (
            select_product_for_memory(payload.message, matched_products)
            or effective_last_product
        )
        memory_svc.update(
            payload.session_id,
            payload.message,
            gen_result.reply,
            product=memory_product,
        )

        return ChatResponse(
            session_id=payload.session_id,
            intent="tanya_produk",
            confidence=confidence,
            is_out_of_context=False,
            is_fallback=gen_result.is_fallback,
            fallback_reason=gen_result.fallback_reason,
            reply=gen_result.reply,
            products=matched_products,
            whatsapp_cta=build_whatsapp_cta(
                phone,
                show=True,
                label="Hubungi WA" if gen_result.is_fallback else "Pesan via WA",
                text_query=wa_query,
            ),
        )

    return application


app = create_app()