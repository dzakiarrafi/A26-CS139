"""Dasbor Visualisasi Bisnis & Prediksi Prioritas Restock — Silungkang Musik (A26-CS139).

Disusun selaras dengan 5 Pertanyaan Bisnis pada
`ml-restock/Colab/EDA,_Visualization_&_Explanatory_Analysis.ipynb`
serta ketentuan struktur data pada `ml-restock/README.md` (Linear: A26-17, A26-39, A26-56).
"""

from __future__ import annotations

import json
import os
from typing import Optional

import pandas as pd
import plotly.express as px
import streamlit as st

from data_utils import (
    DEFAULT_API_URL,
    build_sku_feature_table,
    build_web_integration_payload,
    load_default_datasets,
    load_local_model,
    merge_transactions_with_products,
    predict_restock_api,
    predict_restock_local,
    validate_and_prepare_products,
    validate_and_prepare_transactions,
)

st.set_page_config(
    page_title="Silungkang Musik — Dasbor Analitik & Restock",
    page_icon="🎵",
    layout="wide",
    initial_sidebar_state="expanded",
)


def format_rupiah(value: float) -> str:
    """Format angka numerik ke format Rupiah Indonesia."""
    return f"Rp {value:,.0f}".replace(",", ".")


@st.cache_data(show_spinner=False)
def get_base_data():
    return load_default_datasets()


@st.cache_resource(show_spinner=False)
def get_cached_model(_df_tx: pd.DataFrame, _df_produk: pd.DataFrame):
    return load_local_model(_df_tx, _df_produk)


def get_ml_api_config() -> tuple[str, str]:
    """Baca konfigurasi ML API dari environment variable atau Streamlit Secrets."""
    api_url = os.getenv("ML_API_URL", "").strip()
    if not api_url:
        try:
            api_url = str(st.secrets.get("ML_API_URL", "")).strip()
        except Exception:
            api_url = ""
    if not api_url:
        api_url = DEFAULT_API_URL

    api_key = os.getenv("ML_API_KEY", "").strip()
    if not api_key:
        try:
            api_key = str(st.secrets.get("ML_API_KEY", "")).strip()
        except Exception:
            api_key = ""

    return api_url, api_key


@st.cache_data(show_spinner=False, ttl=300)
def _fetch_api_predictions(
    df_sku: pd.DataFrame, api_url: str, _api_key: str
) -> pd.DataFrame:
    """Panggil FastAPI produksi dengan cache 5 menit; error tidak ikut ter-cache."""
    df_result, err = predict_restock_api(
        df_sku, api_url=api_url, api_key=_api_key or None
    )
    if err:
        raise RuntimeError(err)
    return df_result


def init_session_state() -> None:
    """Inisialisasi dataset aktif pada session_state."""
    df_prod_default, df_tx_default, _ = get_base_data()
    if "df_produk" not in st.session_state:
        st.session_state["df_produk"] = df_prod_default
    if "df_tx" not in st.session_state:
        st.session_state["df_tx"] = df_tx_default
    if "upload_notes" not in st.session_state:
        st.session_state["upload_notes"] = []
    if "data_version" not in st.session_state:
        st.session_state["data_version"] = 0


def render_sidebar():
    """Render filter kategori/periode, unggah pembaruan CSV, dan konfigurasi model."""
    st.sidebar.title("🎵 Silungkang Musik")
    st.sidebar.caption("Tim A26-CS139 · Capstone Asah 2026")

    # 1. Unggah Pembaruan CSV
    with st.sidebar.expander("📤 Unggah Pembaruan CSV", expanded=False):
        st.caption(
            "Unggah pembaruan `clean_transaksi_penjualan.csv` atau `clean_master_produk.csv` "
            "sesuai skema pada README. Pembaruan ini hanya berlaku pada sesi browser aktif "
            "(kembali ke dataset bawaan saat halaman di-refresh; pencatatan permanen dilakukan "
            "melalui aplikasi Web Admin / database)."
        )
        upload_mode = st.radio(
            "Mode pembaruan transaksi",
            options=["Gabungkan (Append)", "Ganti Dataset Aktif"],
            index=0,
            key="upload_mode",
        )
        uploaded_prod = st.file_uploader(
            "Master Produk (.csv)", type=["csv"], key="uploader_prod"
        )
        uploaded_tx = st.file_uploader(
            "Transaksi Penjualan (.csv)", type=["csv"], key="uploader_tx"
        )

        col_apply, col_reset = st.columns(2)
        with col_apply:
            if st.button("Terapkan CSV", use_container_width=True, type="primary"):
                notes = []
                active_prod = st.session_state["df_produk"]

                if uploaded_prod is not None:
                    try:
                        raw_prod = pd.read_csv(uploaded_prod)
                        clean_prod, warn_prod = validate_and_prepare_products(raw_prod)
                        st.session_state["df_produk"] = clean_prod
                        active_prod = clean_prod
                        notes.append(f"Master produk diperbarui ({len(clean_prod)} SKU).")
                        notes.extend(warn_prod)
                    except Exception as exc:
                        st.error(f"Gagal memproses CSV produk: {exc}")

                if uploaded_tx is not None:
                    try:
                        raw_tx = pd.read_csv(uploaded_tx)
                        clean_tx, warn_tx = validate_and_prepare_transactions(
                            raw_tx, active_prod
                        )
                        if upload_mode == "Gabungkan (Append)":
                            combined = pd.concat(
                                [st.session_state["df_tx"], clean_tx], ignore_index=True
                            )
                            combined = (
                                combined.drop_duplicates(subset=["transaction_id"], keep="last")
                                .sort_values(["tanggal", "transaction_id"])
                                .reset_index(drop=True)
                            )
                            st.session_state["df_tx"] = combined
                            notes.append(
                                f"{len(clean_tx)} baris transaksi digabungkan (total {len(combined)} baris)."
                            )
                        else:
                            st.session_state["df_tx"] = clean_tx
                            notes.append(
                                f"Dataset transaksi diganti ({len(clean_tx)} baris)."
                            )
                        notes.extend(warn_tx)
                    except Exception as exc:
                        st.error(f"Gagal memproses CSV transaksi: {exc}")

                if not notes and uploaded_prod is None and uploaded_tx is None:
                    st.warning("Pilih minimal satu file CSV sebelum menekan Terapkan.")
                elif notes:
                    st.session_state["upload_notes"] = notes
                    st.session_state["data_version"] += 1

        with col_reset:
            if st.button("Reset Default", use_container_width=True):
                df_prod_def, df_tx_def, _ = get_base_data()
                st.session_state["df_produk"] = df_prod_def
                st.session_state["df_tx"] = df_tx_def
                st.session_state["upload_notes"] = [
                    "Dataset dikembalikan ke bawaan (`ml-restock/Dataset/`)."
                ]
                st.session_state["data_version"] += 1
                st.rerun()

    for note in st.session_state["upload_notes"]:
        st.sidebar.info(note)

    df_produk: pd.DataFrame = st.session_state["df_produk"]
    df_tx: pd.DataFrame = st.session_state["df_tx"]

    st.sidebar.divider()
    st.sidebar.subheader("🔎 Filter Analitik")

    valid_dates = (
        df_tx["tanggal"].dropna()
        if not df_tx.empty and "tanggal" in df_tx.columns
        else pd.Series(dtype="datetime64[ns]")
    )
    if valid_dates.empty:
        today = pd.Timestamp.today().date()
        min_date, max_date = today, today
    else:
        min_date = valid_dates.min().date()
        max_date = valid_dates.max().date()

    date_range = st.sidebar.date_input(
        "Periode Tanggal Transaksi",
        value=(min_date, max_date),
        min_value=min_date,
        max_value=max_date,
        key=f"date_range_{st.session_state['data_version']}",
    )
    if isinstance(date_range, tuple) and len(date_range) == 2:
        start_date, end_date = date_range
    else:
        start_date, end_date = min_date, max_date

    all_categories = sorted(df_produk["kategori"].dropna().unique().tolist())
    selected_categories = st.sidebar.multiselect(
        "Kategori Produk",
        options=all_categories,
        default=all_categories,
    )

    st.sidebar.divider()
    api_url, api_key = get_ml_api_config()
    if api_key:
        inference_mode = "FastAPI Produksi"
        with st.sidebar.expander("⚙️ Pengaturan Lanjutan", expanded=False):
            inference_mode = st.radio(
                "Sumber Inferensi",
                options=["FastAPI Produksi", "Model Lokal (Gradient Boosting)"],
                index=0,
            )
    else:
        inference_mode = "Model Lokal (Gradient Boosting)"
        with st.sidebar.expander("⚙️ Pengaturan Lanjutan", expanded=False):
            st.caption(
                "Mode **FastAPI Produksi** akan aktif otomatis apabila `ML_API_KEY` "
                "dikonfigurasi pada Streamlit Secrets atau environment variable."
            )

    return {
        "start_date": pd.Timestamp(start_date),
        "end_date": pd.Timestamp(end_date),
        "categories": selected_categories,
        "inference_mode": inference_mode,
        "api_url": api_url,
        "api_key": api_key or None,
    }


def main() -> None:
    init_session_state()
    filters = render_sidebar()

    df_produk: pd.DataFrame = st.session_state["df_produk"]
    df_tx: pd.DataFrame = st.session_state["df_tx"]

    df_merged = merge_transactions_with_products(df_tx, df_produk)
    mask = (
        (df_merged["tanggal"] >= filters["start_date"])
        & (df_merged["tanggal"] <= filters["end_date"])
        & (df_merged["kategori"].isin(filters["categories"]))
    )
    df_filtered = df_merged[mask].copy()
    df_produk_filtered = df_produk[df_produk["kategori"].isin(filters["categories"])].copy()

    df_sku_features = build_sku_feature_table(
        df_filtered,
        df_produk_filtered,
        reference_date=filters["end_date"],
        period_start=filters["start_date"],
    )

    model, model_source = get_cached_model(df_tx, df_produk)
    api_fallback = False
    if filters["inference_mode"] == "FastAPI Produksi" and not df_sku_features.empty:
        try:
            df_pred = _fetch_api_predictions(
                df_sku_features,
                filters["api_url"],
                filters["api_key"] or "",
            )
            model_source = "FastAPI Produksi"
        except Exception:
            api_fallback = True
            df_pred = predict_restock_local(model, df_sku_features)
    else:
        df_pred = predict_restock_local(model, df_sku_features)

    st.sidebar.caption(f"🤖 **Model aktif:** {model_source}")

    # Header & KPI Utama
    st.title("📊 Dasbor Analitik Bisnis & Prediksi Restock")
    st.markdown(
        "**Mitra UMKM: Silungkang Musik (Kota Padang)** · "
        f"Periode: `{filters['start_date'].date()}` s.d. `{filters['end_date'].date()}` · "
        f"Kategori: **{len(filters['categories'])}** dipilih"
    )

    if api_fallback:
        st.warning(
            "Layanan FastAPI produksi sedang tidak tersedia atau menolak permintaan. "
            f"Dasbor otomatis beralih ke fallback: {model_source}."
        )

    with st.expander("ℹ️ Transparansi Sumber Data & Keterbatasan (README Section 1)", expanded=False):
        st.markdown(
            "- **Data Primer UMKM (`Primer_UMKM` / `Primer_UMKM_Buku_Kas`)**: 15 produk utama & catatan buku kas manual Silungkang Musik.\n"
            "- **Data Sintetis / Simulasi Tim (`Sintetis_Tim` / `Sintetis_Tim_Simulasi`)**: 3 SKU tambahan, 5.000 baris transaksi simulasi 2025–2026, serta estimasi stok awal.\n"
            "- **Batasan Penggunaan**: Temuan tren dan hasil prediksi *restock* berfungsi sebagai *proof-of-concept* hingga pengelola UMKM menginput transaksi operasional harian secara mandiri."
        )

    total_omzet = float(df_filtered["uang_masuk"].sum()) if not df_filtered.empty else 0.0
    total_qty = int(df_filtered["qty_terjual"].sum()) if not df_filtered.empty else 0
    total_trx = int(df_filtered["transaction_id"].nunique()) if not df_filtered.empty else 0
    sku_tinggi = int((df_pred["prioritas_restock"] == "Tinggi").sum()) if not df_pred.empty else 0

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Total Omzet (Uang Masuk)", format_rupiah(total_omzet))
    k2.metric("Total Unit Terjual", f"{total_qty:,}".replace(",", "."))
    k3.metric("Jumlah Transaksi", f"{total_trx:,}".replace(",", "."))
    k4.metric("SKU Prioritas Tinggi", f"{sku_tinggi} / {len(df_pred)}")

    # 5 Tab sesuai 5 Pertanyaan Bisnis pada EDA,_Visualization_&_Explanatory_Analysis.ipynb
    tab1, tab2, tab3, tab4, tab5 = st.tabs(
        [
            "1️⃣ Pendapatan & Volume Kategori",
            "2️⃣ Tren Bulanan & Musiman",
            "3️⃣ Produk Rawan Habis",
            "4️⃣ Metode & Status Pembayaran",
            "5️⃣ Prioritas Restock & Stok Min",
        ]
    )

    # =========================================================================
    # PERTANYAAN 1: Performa Pendapatan & Volume Penjualan per Kategori
    # =========================================================================
    with tab1:
        st.subheader("Pertanyaan 1: Performa Pendapatan & Volume Penjualan per Kategori")
        st.caption(
            "Kategori produk dan SKU mana yang memberikan kontribusi omzet (uang_masuk) "
            "terbesar serta volume unit terjual (qty_terjual) tertinggi?"
        )
        if df_filtered.empty:
            st.info("Tidak ada data transaksi pada filter saat ini.")
        else:
            kat_summary = (
                df_filtered.groupby("kategori", as_index=False)
                .agg(
                    total_omzet=("uang_masuk", "sum"),
                    total_qty=("qty_terjual", "sum"),
                    total_trx=("transaction_id", "nunique"),
                )
                .sort_values("total_omzet", ascending=False)
            )
            kat_summary["omzet_juta"] = kat_summary["total_omzet"] / 1e6

            c1, c2 = st.columns(2)
            with c1:
                fig_omzet = px.bar(
                    kat_summary.sort_values("omzet_juta", ascending=True),
                    x="omzet_juta",
                    y="kategori",
                    orientation="h",
                    text_auto=".2f",
                    title="Total Omzet per Kategori (Juta Rp)",
                    labels={"omzet_juta": "Omzet (Juta Rp)", "kategori": "Kategori"},
                )
                fig_omzet.update_traces(marker_color="#1f77b4")
                fig_omzet.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_omzet, use_container_width=True)

            with c2:
                fig_qty = px.bar(
                    kat_summary.sort_values("total_qty", ascending=True),
                    x="total_qty",
                    y="kategori",
                    orientation="h",
                    text_auto=True,
                    title="Total Unit Terjual (Qty) per Kategori",
                    labels={"total_qty": "Jumlah Unit Terjual", "kategori": "Kategori"},
                )
                fig_qty.update_traces(marker_color="#2ca02c")
                fig_qty.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_qty, use_container_width=True)

            sku_summary = (
                df_filtered.groupby(["product_id", "nama_produk_standar", "kategori"], as_index=False)
                .agg(
                    total_omzet=("uang_masuk", "sum"),
                    total_qty=("qty_terjual", "sum"),
                    total_trx=("transaction_id", "nunique"),
                )
                .sort_values("total_omzet", ascending=False)
            )
            top_omzet_sku = sku_summary.iloc[0]
            top_qty_sku = sku_summary.sort_values("total_qty", ascending=False).iloc[0]

            s1, s2 = st.columns(2)
            s1.info(
                f"**SKU Omzet Tertinggi:** {top_omzet_sku['nama_produk_standar']} "
                f"({format_rupiah(top_omzet_sku['total_omzet'])} dari {int(top_omzet_sku['total_qty'])} unit)"
            )
            s2.info(
                f"**SKU Volume Tertinggi:** {top_qty_sku['nama_produk_standar']} "
                f"({int(top_qty_sku['total_qty']):,} unit; omzet {format_rupiah(top_qty_sku['total_omzet'])})".replace(",", ".")
            )

            st.dataframe(sku_summary, use_container_width=True, hide_index=True)

    # =========================================================================
    # PERTANYAAN 2: Pola Tren Penjualan Bulanan & Musiman
    # =========================================================================
    with tab2:
        st.subheader("Pertanyaan 2: Pola Tren Penjualan Bulanan & Musiman")
        st.caption(
            "Bagaimana tren fluktuasi transaksi dan pendapatan bulanan toko, dan pada bulan apa saja "
            "terjadi lonjakan permintaan tertinggi?"
        )
        if df_filtered.empty:
            st.info("Tidak ada data transaksi pada filter saat ini.")
        else:
            df_monthly = (
                df_filtered.assign(bulan=df_filtered["tanggal"].dt.to_period("M").astype(str))
                .groupby("bulan", as_index=False)
                .agg(
                    total_omzet=("uang_masuk", "sum"),
                    total_qty=("qty_terjual", "sum"),
                    total_trx=("transaction_id", "nunique"),
                )
                .sort_values("bulan")
            )
            df_monthly["omzet_juta"] = df_monthly["total_omzet"] / 1e6

            m1, m2 = st.columns(2)
            with m1:
                fig_m_omzet = px.line(
                    df_monthly,
                    x="bulan",
                    y="omzet_juta",
                    markers=True,
                    title="Tren Pendapatan Bulanan (Juta Rp)",
                    labels={"bulan": "Bulan", "omzet_juta": "Omzet (Juta Rp)"},
                )
                fig_m_omzet.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_m_omzet, use_container_width=True)

            with m2:
                fig_m_trx = px.bar(
                    df_monthly,
                    x="bulan",
                    y="total_trx",
                    text_auto=True,
                    title="Tren Jumlah Transaksi Bulanan",
                    labels={"bulan": "Bulan", "total_trx": "Jumlah Transaksi"},
                )
                fig_m_trx.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_m_trx, use_container_width=True)

            st.markdown("**Top 5 Bulan dengan Omzet Tertinggi:**")
            st.dataframe(
                df_monthly.sort_values("total_omzet", ascending=False).head(5),
                use_container_width=True,
                hide_index=True,
            )

    # =========================================================================
    # PERTANYAAN 3: Identifikasi Produk Rawan Habis (Fast-Moving & Kritis Stok)
    # =========================================================================
    with tab3:
        st.subheader("Pertanyaan 3: Identifikasi Produk Rawan Habis (Fast-Moving & Kritis Stok)")
        st.caption(
            "Produk apa saja yang memiliki rasio perputaran stok tercepat (average daily sales tinggi) "
            "namun saldo stok_tersedia saat ini berada di bawah atau mendekati stok_minimum?"
        )
        if df_pred.empty:
            st.info("Tidak ada produk pada kategori terpilih.")
        else:
            fig_scatter = px.scatter(
                df_pred,
                x="avg_daily_sales",
                y="rasio_stok_vs_min",
                text="product_id",
                color="prioritas_restock",
                color_discrete_map={
                    "Tinggi": "#d62728",
                    "Sedang": "#ff7f0e",
                    "Rendah": "#2ca02c",
                },
                hover_data=["nama_produk_standar", "stok_tersedia", "stok_minimum", "est_hari_habis"],
                title="Pemetaan Risiko Stok: Kecepatan Penjualan Harian vs Rasio Stok Minimum",
                labels={
                    "avg_daily_sales": "Rata-Rata Penjualan Harian (Unit/Hari)",
                    "rasio_stok_vs_min": "Rasio Stok Tersedia / Stok Minimum",
                    "prioritas_restock": "Prioritas Model",
                },
            )
            fig_scatter.update_traces(textposition="top right", marker=dict(size=12))
            fig_scatter.add_hline(
                y=1.0,
                line_dash="dash",
                line_color="red",
                annotation_text="Stok = Stok Minimum (Rasio 1.0)",
            )
            fig_scatter.add_hline(
                y=1.5,
                line_dash="dash",
                line_color="orange",
                annotation_text="Batas Waspada (Rasio 1.5)",
            )
            fig_scatter.update_layout(height=460, margin=dict(l=10, r=10, t=40, b=10))
            st.plotly_chart(fig_scatter, use_container_width=True)

            rawan_cols = [
                "product_id",
                "nama_produk_standar",
                "kategori",
                "stok_tersedia",
                "stok_minimum",
                "avg_daily_sales",
                "rasio_stok_vs_min",
                "est_hari_habis",
            ]
            df_rawan = df_pred[rawan_cols].sort_values("est_hari_habis").copy()
            df_rawan["avg_daily_sales"] = df_rawan["avg_daily_sales"].round(3)
            df_rawan["rasio_stok_vs_min"] = df_rawan["rasio_stok_vs_min"].round(2)
            df_rawan["est_hari_habis"] = df_rawan["est_hari_habis"].round(1)
            st.dataframe(df_rawan, use_container_width=True, hide_index=True)

    # =========================================================================
    # PERTANYAAN 4: Distribusi Metode & Status Pembayaran
    # =========================================================================
    with tab4:
        st.subheader("Pertanyaan 4: Distribusi Metode & Status Pembayaran")
        st.caption(
            "Bagaimana proporsi transaksi Tunai vs Transfer Mandiri, serta seberapa sering skema "
            "pembayaran DP muncul pada masing-masing kategori produk?"
        )
        if df_filtered.empty:
            st.info("Tidak ada data transaksi pada filter saat ini.")
        else:
            p1, p2 = st.columns(2)
            with p1:
                metode_counts = (
                    df_filtered.groupby("metode_bayar", as_index=False)["transaction_id"]
                    .nunique()
                    .rename(columns={"transaction_id": "jumlah"})
                )
                fig_pay = px.pie(
                    metode_counts,
                    names="metode_bayar",
                    values="jumlah",
                    hole=0.4,
                    title="Proporsi Metode Pembayaran",
                )
                fig_pay.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_pay, use_container_width=True)

            with p2:
                dp_kat = (
                    pd.crosstab(
                        df_filtered["kategori"],
                        df_filtered["status_pembayaran"],
                        normalize="index",
                    )
                    * 100.0
                )
                if "DP" not in dp_kat.columns:
                    dp_kat["DP"] = 0.0
                dp_df = dp_kat[["DP"]].reset_index().sort_values("DP", ascending=True)
                fig_dp = px.bar(
                    dp_df,
                    x="DP",
                    y="kategori",
                    orientation="h",
                    text_auto=".1f",
                    title="Persentase Transaksi DP per Kategori (%)",
                    labels={"DP": "Persentase DP (%)", "kategori": "Kategori"},
                )
                fig_dp.update_traces(marker_color="#9467bd", texttemplate="%{x:.1f}%")
                fig_dp.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10))
                st.plotly_chart(fig_dp, use_container_width=True)

            st.markdown("**Ringkasan Jumlah Transaksi per Kategori & Status Pembayaran:**")
            st.dataframe(
                pd.crosstab(
                    df_filtered["kategori"],
                    df_filtered["status_pembayaran"],
                    margins=True,
                    margins_name="Total",
                ),
                use_container_width=True,
            )

    # =========================================================================
    # PERTANYAAN 5: Prioritas Restock & Usulan Stok Minimum (Integrasi ML & Web)
    # =========================================================================
    with tab5:
        st.subheader("Pertanyaan 5: Prioritas Restock & Usulan Stok Minimum")
        st.caption(
            f"Estimasi ketahanan stok & klasifikasi prioritas restock menggunakan **{model_source}**."
        )
        if df_pred.empty:
            st.info("Tidak ada produk pada kategori terpilih.")
        else:
            prio_order = {"Tinggi": 0, "Sedang": 1, "Rendah": 2}
            df_pred_sorted = (
                df_pred.assign(
                    prio_rank=df_pred["prioritas_restock"].map(prio_order).fillna(3)
                )
                .sort_values(["prio_rank", "days_of_supply", "rasio_stok_vs_min"])
                .drop(columns=["prio_rank"])
                .reset_index(drop=True)
            )

            cnt_tinggi = int((df_pred_sorted["prioritas_restock"] == "Tinggi").sum())
            cnt_sedang = int((df_pred_sorted["prioritas_restock"] == "Sedang").sum())
            cnt_rendah = int((df_pred_sorted["prioritas_restock"] == "Rendah").sum())

            r1, r2, r3 = st.columns(3)
            r1.metric("🔴 Prioritas Tinggi (Segera Restock)", f"{cnt_tinggi} SKU")
            r2.metric("🟡 Prioritas Sedang (Perlu Pantau)", f"{cnt_sedang} SKU")
            r3.metric("🟢 Prioritas Rendah (Aman)", f"{cnt_rendah} SKU")

            fig_ketahanan = px.bar(
                df_pred_sorted.sort_values("days_of_supply", ascending=True),
                x="days_of_supply",
                y="nama_produk_standar",
                color="prioritas_restock",
                orientation="h",
                color_discrete_map={
                    "Tinggi": "#d62728",
                    "Sedang": "#ff7f0e",
                    "Rendah": "#2ca02c",
                },
                title="Ketahanan Stok (Days of Supply 30 Hari Terakhir) & Prioritas Restock",
                labels={
                    "days_of_supply": "Days of Supply (Hari)",
                    "nama_produk_standar": "Produk",
                    "prioritas_restock": "Prioritas Restock",
                },
            )
            fig_ketahanan.add_vline(
                x=7, line_dash="dash", line_color="red", annotation_text="Batas Kritis (7 Hari)"
            )
            fig_ketahanan.add_vline(
                x=14, line_dash="dash", line_color="orange", annotation_text="Batas Pantau (14 Hari)"
            )
            fig_ketahanan.update_layout(height=480, margin=dict(l=10, r=10, t=40, b=10))
            st.plotly_chart(fig_ketahanan, use_container_width=True)

            table_cols = [
                "product_id",
                "nama_produk_standar",
                "kategori",
                "lokasi_rak",
                "stok_tersedia",
                "stok_minimum",
                "qty_terjual_30d",
                "sales_velocity",
                "days_of_supply",
                "est_hari_habis",
                "prioritas_restock",
                "prob_tinggi",
                "prob_sedang",
                "prob_rendah",
                "usulan_stok_minimum",
                "selisih_rekomendasi_min",
            ]
            available_cols = [c for c in table_cols if c in df_pred_sorted.columns]
            df_table = df_pred_sorted[available_cols].copy()
            for col, dec in [("sales_velocity", 2), ("days_of_supply", 1), ("est_hari_habis", 1)]:
                if col in df_table.columns:
                    df_table[col] = df_table[col].round(dec)

            st.dataframe(df_table, use_container_width=True, hide_index=True)

            dl1, dl2 = st.columns(2)
            with dl1:
                st.download_button(
                    label="⬇️ Unduh Rekomendasi Restock (CSV)",
                    data=df_table.to_csv(index=False).encode("utf-8"),
                    file_name="rekomendasi_restock_silungkang.csv",
                    mime="text/csv",
                    use_container_width=True,
                )
            with dl2:
                json_payload = json.dumps(
                    build_web_integration_payload(df_pred_sorted),
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
                st.download_button(
                    label="⬇️ Unduh Payload Integrasi Web (JSON)",
                    data=json_payload.encode("utf-8"),
                    file_name="rekomendasi_restock_web.json",
                    mime="application/json",
                    use_container_width=True,
                )


if __name__ == "__main__":
    main()
