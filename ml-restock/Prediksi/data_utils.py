"""Utilitas pemuatan data, validasi CSV, feature engineering, dan inferensi restock.

Seluruh skema kolom dan aturan pembersihan mengikuti Data Dictionary pada
`ml-restock/README.md` serta pipeline fitur pada `ml-restock/Prediksi/train_model.py`.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import requests

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DATASET_DIR = PROJECT_ROOT / "Dataset"
DATA_MODEL_DIR = PROJECT_ROOT / "Data Model"
API_DIR = PROJECT_ROOT / "API"

DEFAULT_API_URL = "https://api-ml.dzakilabs.my.id"

REQUIRED_PRODUCT_COLS = [
    "product_id",
    "nama_produk_standar",
    "kategori",
    "harga_jual_standar",
    "stok_tersedia",
    "stok_minimum",
]

ALL_PRODUCT_COLS = [
    "product_id",
    "nama_produk_standar",
    "alias_utama_buku",
    "kategori",
    "satuan",
    "harga_jual_standar",
    "stok_tersedia",
    "stok_minimum",
    "lokasi_rak",
    "sumber_data",
]

REQUIRED_TX_COLS = [
    "tanggal",
    "product_id",
    "qty_terjual",
]

ALL_TX_COLS = [
    "transaction_id",
    "tanggal",
    "product_id",
    "qty_terjual",
    "harga_satuan",
    "uang_masuk",
    "uang_keluar",
    "metode_bayar",
    "status_pembayaran",
    "sumber_data",
]

NUM_FEATURES = [
    "harga_jual_standar",
    "stok_saat_ini",
    "stok_minimum",
    "qty_terjual_7d",
    "qty_terjual_14d",
    "qty_terjual_30d",
    "std_qty_30d",
    "sales_velocity",
    "days_of_supply",
    "rasio_stok_minimum",
    "frekuensi_transaksi_30d",
]
CAT_FEATURES = ["kategori"]
FEATURE_COLS = NUM_FEATURES + CAT_FEATURES


def load_default_datasets() -> Tuple[pd.DataFrame, pd.DataFrame, Optional[pd.DataFrame]]:
    """Memuat dataset bersih bawaan dari folder `ml-restock/Dataset/`."""
    df_produk = pd.read_csv(DATASET_DIR / "clean_master_produk.csv")
    df_tx = pd.read_csv(DATASET_DIR / "clean_transaksi_penjualan.csv")
    df_tx["tanggal"] = pd.to_datetime(df_tx["tanggal"], errors="coerce")
    df_tx = df_tx.dropna(subset=["tanggal"]).reset_index(drop=True)

    wa_path = DATASET_DIR / "clean_pesan_wa.csv"
    df_wa = pd.read_csv(wa_path) if wa_path.exists() else None
    return df_produk, df_tx, df_wa


def validate_and_prepare_products(df_raw: pd.DataFrame) -> Tuple[pd.DataFrame, List[str]]:
    """Validasi dan normalisasi CSV master produk sesuai kamus data README."""
    missing = [col for col in REQUIRED_PRODUCT_COLS if col not in df_raw.columns]
    if missing:
        raise ValueError(
            f"Kolom wajib master produk tidak ditemukan: {', '.join(missing)}"
        )

    df = df_raw.copy()
    warnings: List[str] = []

    defaults = {
        "alias_utama_buku": "-",
        "satuan": "Unit",
        "lokasi_rak": "Belum Ditentukan",
        "sumber_data": "Upload_CSV",
    }
    for col, default_val in defaults.items():
        if col not in df.columns:
            df[col] = default_val
            warnings.append(f"Kolom `{col}` tidak ada, diisi nilai default `{default_val}`.")

    for num_col in ["harga_jual_standar", "stok_tersedia", "stok_minimum"]:
        df[num_col] = pd.to_numeric(df[num_col], errors="coerce").fillna(0)

    df["stok_tersedia"] = df["stok_tersedia"].clip(lower=0).astype(int)
    df["stok_minimum"] = df["stok_minimum"].clip(lower=0).astype(int)
    df["product_id"] = df["product_id"].astype(str).str.strip()
    df = df.drop_duplicates(subset=["product_id"], keep="last").reset_index(drop=True)

    return df, warnings


def validate_and_prepare_transactions(
    df_raw: pd.DataFrame, df_produk: pd.DataFrame
) -> Tuple[pd.DataFrame, List[str]]:
    """Validasi, bersihkan, dan imputasi CSV transaksi penjualan sesuai kamus data README."""
    missing = [col for col in REQUIRED_TX_COLS if col not in df_raw.columns]
    if missing:
        raise ValueError(
            f"Kolom wajib transaksi tidak ditemukan: {', '.join(missing)}"
        )

    df = df_raw.copy()
    warnings: List[str] = []

    df["tanggal"] = pd.to_datetime(df["tanggal"], errors="coerce")
    invalid_dates = int(df["tanggal"].isna().sum())
    if invalid_dates > 0:
        warnings.append(f"{invalid_dates} baris dengan tanggal tidak valid dihapus.")
        df = df.dropna(subset=["tanggal"]).copy()

    df["product_id"] = df["product_id"].astype(str).str.strip()
    valid_ids = set(df_produk["product_id"].astype(str))
    unknown_ids = int((~df["product_id"].isin(valid_ids)).sum())
    if unknown_ids > 0:
        warnings.append(
            f"{unknown_ids} baris memiliki `product_id` yang tidak terdaftar di master produk."
        )

    df["qty_terjual"] = pd.to_numeric(df["qty_terjual"], errors="coerce").fillna(1).clip(lower=1).astype(int)

    price_map = df_produk.set_index("product_id")["harga_jual_standar"].to_dict()
    if "harga_satuan" not in df.columns:
        df["harga_satuan"] = df["product_id"].map(price_map).fillna(0.0)
        warnings.append("Kolom `harga_satuan` diimputasi dari `harga_jual_standar` master produk.")
    else:
        df["harga_satuan"] = pd.to_numeric(df["harga_satuan"], errors="coerce")
        df["harga_satuan"] = df["harga_satuan"].fillna(df["product_id"].map(price_map)).fillna(0.0)

    if "uang_masuk" not in df.columns:
        df["uang_masuk"] = df["qty_terjual"] * df["harga_satuan"]
        warnings.append("Kolom `uang_masuk` dihitung otomatis dari `qty_terjual * harga_satuan`.")
    else:
        df["uang_masuk"] = pd.to_numeric(df["uang_masuk"], errors="coerce").fillna(
            df["qty_terjual"] * df["harga_satuan"]
        )

    if "uang_keluar" not in df.columns:
        df["uang_keluar"] = 0.0
    else:
        df["uang_keluar"] = pd.to_numeric(df["uang_keluar"], errors="coerce").fillna(0.0)

    if "transaction_id" not in df.columns:
        df["transaction_id"] = [f"TRX-UPL-{i + 1:04d}" for i in range(len(df))]
        warnings.append("Kolom `transaction_id` dibuat otomatis dengan format `TRX-UPL-XXXX`.")

    defaults = {
        "metode_bayar": "Tidak Tercatat",
        "status_pembayaran": "Lunas",
        "sumber_data": "Upload_CSV",
    }
    for col, default_val in defaults.items():
        if col not in df.columns:
            df[col] = default_val
        else:
            df[col] = df[col].fillna(default_val).astype(str)

    df = df.sort_values(["tanggal", "transaction_id"]).reset_index(drop=True)
    return df, warnings


def merge_transactions_with_products(
    df_tx: pd.DataFrame, df_produk: pd.DataFrame
) -> pd.DataFrame:
    """Gabungkan transaksi dengan master produk berdasarkan `product_id` (README Section 4.3)."""
    cols_produk = [
        c
        for c in [
            "product_id",
            "nama_produk_standar",
            "alias_utama_buku",
            "kategori",
            "satuan",
            "harga_jual_standar",
            "stok_tersedia",
            "stok_minimum",
            "lokasi_rak",
        ]
        if c in df_produk.columns
    ]
    merged = df_tx.merge(df_produk[cols_produk], on="product_id", how="left")
    merged["kategori"] = merged["kategori"].fillna("Lainnya")
    merged["nama_produk_standar"] = merged["nama_produk_standar"].fillna(merged["product_id"])
    return merged


def build_sku_feature_table(
    df_tx: pd.DataFrame,
    df_produk: pd.DataFrame,
    reference_date: Optional[pd.Timestamp] = None,
    period_start: Optional[pd.Timestamp] = None,
) -> pd.DataFrame:
    """Hitung metrik EDA per SKU (selaras dengan notebook EDA) dan 12 fitur model ML."""
    if df_tx.empty:
        ref_date = pd.Timestamp.today().normalize() if reference_date is None else pd.to_datetime(reference_date)
        start_date = ref_date if period_start is None else pd.to_datetime(period_start)
    else:
        ref_date = df_tx["tanggal"].max() if reference_date is None else pd.to_datetime(reference_date)
        start_date = df_tx["tanggal"].min() if period_start is None else pd.to_datetime(period_start)

    total_days = max(1, int((ref_date - start_date).days) + 1)

    # Agregat keseluruhan periode terfilter (untuk metrik EDA Pertanyaan 3 & 5)
    agg_all = df_tx.groupby("product_id", as_index=False).agg(
        total_trx=("transaction_id", "nunique"),
        total_qty=("qty_terjual", "sum"),
        total_omzet=("uang_masuk", "sum"),
    )

    w7_start = ref_date - pd.Timedelta(days=6)
    w14_start = ref_date - pd.Timedelta(days=13)
    w30_start = ref_date - pd.Timedelta(days=29)

    tx_30 = df_tx[(df_tx["tanggal"] >= w30_start) & (df_tx["tanggal"] <= ref_date)].copy()
    tx_14 = tx_30[tx_30["tanggal"] >= w14_start]
    tx_7 = tx_30[tx_30["tanggal"] >= w7_start]

    agg_7 = tx_7.groupby("product_id")["qty_terjual"].sum().rename("qty_terjual_7d")
    agg_14 = tx_14.groupby("product_id")["qty_terjual"].sum().rename("qty_terjual_14d")
    agg_30 = tx_30.groupby("product_id")["qty_terjual"].sum().rename("qty_terjual_30d")
    freq_30 = tx_30.groupby("product_id")["transaction_id"].nunique().rename("frekuensi_transaksi_30d")

    # Standar deviasi mingguan dalam 30 hari terakhir (selaras dengan rolling 4 minggu pada train_model.py)
    if not tx_30.empty:
        tx_30["minggu"] = tx_30["tanggal"].dt.to_period("W").apply(lambda r: r.start_time)
        weekly = (
            tx_30.groupby(["product_id", "minggu"])["qty_terjual"]
            .sum()
            .reset_index()
        )
        std_30 = weekly.groupby("product_id")["qty_terjual"].std().fillna(0.0).rename("std_qty_30d")
    else:
        std_30 = pd.Series(dtype=float, name="std_qty_30d")

    df_sku = df_produk.copy()
    df_sku["stok_saat_ini"] = df_sku["stok_tersedia"].astype(float)
    df_sku = df_sku.merge(agg_all, on="product_id", how="left")
    df_sku = df_sku.merge(agg_7, on="product_id", how="left")
    df_sku = df_sku.merge(agg_14, on="product_id", how="left")
    df_sku = df_sku.merge(agg_30, on="product_id", how="left")
    df_sku = df_sku.merge(freq_30, on="product_id", how="left")
    df_sku = df_sku.merge(std_30, on="product_id", how="left")

    for col in [
        "total_trx",
        "total_qty",
        "total_omzet",
        "qty_terjual_7d",
        "qty_terjual_14d",
        "qty_terjual_30d",
        "frekuensi_transaksi_30d",
        "std_qty_30d",
    ]:
        df_sku[col] = df_sku[col].fillna(0.0)

    # Metrik EDA (Pertanyaan 3 & 5)
    df_sku["avg_daily_sales"] = df_sku["total_qty"] / float(total_days)
    df_sku["rasio_stok_vs_min"] = df_sku["stok_tersedia"] / df_sku["stok_minimum"].replace(0, 1)
    df_sku["est_hari_habis"] = np.where(
        df_sku["avg_daily_sales"] > 0,
        df_sku["stok_tersedia"] / df_sku["avg_daily_sales"],
        999.0,
    )
    df_sku["usulan_stok_minimum"] = np.maximum(
        df_sku["stok_minimum"],
        np.ceil(df_sku["avg_daily_sales"] * 14.0),
    ).astype(int)
    df_sku["selisih_rekomendasi_min"] = (
        df_sku["usulan_stok_minimum"] - df_sku["stok_minimum"]
    ).astype(int)

    # 12 Fitur Model ML (selaras dengan train_model.py & API/main.py)
    df_sku["sales_velocity"] = df_sku["qty_terjual_30d"] / 30.0
    df_sku["days_of_supply"] = df_sku["stok_saat_ini"] / (df_sku["sales_velocity"] + 0.01)
    df_sku["rasio_stok_minimum"] = df_sku["stok_saat_ini"] / (df_sku["stok_minimum"] + 0.01)

    return df_sku


def _train_fallback_model(df_tx: pd.DataFrame, df_produk: pd.DataFrame) -> Any:
    """Latih ulang model Gradient Boosting di memori jika joblib lokal tidak kompatibel."""
    from sklearn.compose import ColumnTransformer
    from sklearn.ensemble import GradientBoostingClassifier
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import OneHotEncoder, StandardScaler

    df = df_tx.copy()
    df["tanggal"] = pd.to_datetime(df["tanggal"])
    df = df.sort_values(["tanggal", "transaction_id"]).reset_index(drop=True)
    df["minggu"] = df["tanggal"].dt.to_period("W").apply(lambda r: r.start_time)

    weekly_sales = df.groupby(["product_id", "minggu"], as_index=False).agg(
        qty_mingguan=("qty_terjual", "sum"),
        frekuensi_mingguan=("transaction_id", "nunique"),
    )

    if weekly_sales.empty:
        raise ValueError("Data transaksi kosong untuk melatih model.")

    grid = pd.MultiIndex.from_product(
        [
            df_produk["product_id"].unique(),
            pd.date_range(weekly_sales["minggu"].min(), weekly_sales["minggu"].max(), freq="W-MON"),
        ],
        names=["product_id", "minggu"],
    ).to_frame(index=False)

    df_panel = (
        grid.merge(weekly_sales, on=["product_id", "minggu"], how="left")
        .fillna({"qty_mingguan": 0, "frekuensi_mingguan": 0})
        .merge(
            df_produk[
                ["product_id", "kategori", "harga_jual_standar", "stok_tersedia", "stok_minimum"]
            ],
            on="product_id",
            how="left",
        )
        .sort_values(["product_id", "minggu"])
        .reset_index(drop=True)
    )

    grp = df_panel.groupby("product_id")
    df_panel["qty_terjual_7d"] = df_panel["qty_mingguan"]
    df_panel["qty_terjual_14d"] = grp["qty_mingguan"].transform(lambda s: s.rolling(2, min_periods=1).sum())
    df_panel["qty_terjual_30d"] = grp["qty_mingguan"].transform(lambda s: s.rolling(4, min_periods=1).sum())
    df_panel["std_qty_30d"] = grp["qty_mingguan"].transform(
        lambda s: s.rolling(4, min_periods=1).std().fillna(0)
    )
    df_panel["frekuensi_transaksi_30d"] = grp["frekuensi_mingguan"].transform(
        lambda s: s.rolling(4, min_periods=1).sum()
    )
    df_panel["sales_velocity"] = df_panel["qty_terjual_30d"] / 30.0

    rng = np.random.default_rng(42)
    avg_qty = df_panel.groupby("product_id")["qty_mingguan"].mean()
    base_scale = np.maximum(df_panel["stok_minimum"], df_panel["product_id"].map(avg_qty) * 2.0)
    df_panel["stok_saat_ini"] = np.round(base_scale * rng.uniform(0.3, 3.5, len(df_panel))).astype(int)
    df_panel["days_of_supply"] = df_panel["stok_saat_ini"] / (df_panel["sales_velocity"] + 0.01)
    df_panel["rasio_stok_minimum"] = df_panel["stok_saat_ini"] / (df_panel["stok_minimum"] + 0.01)

    df_panel["qty_minggu_depan"] = grp["qty_mingguan"].shift(-1)
    df_feat = df_panel.dropna(subset=["qty_minggu_depan"]).reset_index(drop=True)

    sisa_t1 = df_feat["stok_saat_ini"] - df_feat["qty_minggu_depan"]
    dos_t1 = sisa_t1.clip(lower=0) / (df_feat["sales_velocity"] + 0.01)
    df_feat["prioritas_restock"] = np.select(
        [
            (sisa_t1 <= df_feat["stok_minimum"]) | (dos_t1 <= 7),
            (sisa_t1 <= df_feat["stok_minimum"] * 1.5) | (dos_t1 <= 14),
        ],
        ["Tinggi", "Sedang"],
        default="Rendah",
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUM_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore"), CAT_FEATURES),
        ]
    )
    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "classifier",
                GradientBoostingClassifier(n_estimators=150, max_depth=5, random_state=42),
            ),
        ]
    )
    pipeline.fit(df_feat[FEATURE_COLS], df_feat["prioritas_restock"])
    return pipeline


def load_local_model(
    df_tx: Optional[pd.DataFrame] = None, df_produk: Optional[pd.DataFrame] = None
) -> Tuple[Optional[Any], str]:
    """Muat `model_restock.joblib` jika kompatibel, atau fallback ke training di memori."""
    candidates = [
        BASE_DIR / "model_restock.joblib",
        DATA_MODEL_DIR / "model_restock.joblib",
        API_DIR / "model_restock.joblib",
    ]
    try:
        import joblib

        for path in candidates:
            if path.exists():
                try:
                    model = joblib.load(path)
                    return model, f"Model joblib lokal (`{path.relative_to(PROJECT_ROOT)}`)"
                except Exception:
                    continue
    except ImportError:
        pass

    if df_tx is not None and df_produk is not None and not df_tx.empty:
        try:
            model = _train_fallback_model(df_tx, df_produk)
            return model, "Model Gradient Boosting (re-trained otomatis sesuai versi scikit-learn lokal)"
        except Exception:
            pass

    return None, "Rule-based fallback"


def predict_restock_local(model: Any, df_sku: pd.DataFrame) -> pd.DataFrame:
    """Jalankan prediksi batch menggunakan model scikit-learn lokal."""
    result = df_sku.copy()
    if model is None:
        sisa_est = result["stok_saat_ini"] - result["qty_terjual_7d"]
        dos = result["days_of_supply"]
        result["prioritas_restock"] = np.select(
            [
                (sisa_est <= result["stok_minimum"]) | (dos <= 7),
                (sisa_est <= result["stok_minimum"] * 1.5) | (dos <= 14),
            ],
            ["Tinggi", "Sedang"],
            default="Rendah",
        )
        result["prob_tinggi"] = np.where(result["prioritas_restock"] == "Tinggi", 90.0, 10.0)
        result["prob_sedang"] = np.where(result["prioritas_restock"] == "Sedang", 80.0, 10.0)
        result["prob_rendah"] = np.where(result["prioritas_restock"] == "Rendah", 90.0, 10.0)
        return result

    X = result[FEATURE_COLS]
    preds = model.predict(X)
    probs = model.predict_proba(X)
    classes = [str(c) for c in model.classes_]

    result["prioritas_restock"] = [str(p) for p in preds]
    for label in ["Tinggi", "Sedang", "Rendah"]:
        col_name = f"prob_{label.lower()}"
        if label in classes:
            idx = classes.index(label)
            result[col_name] = np.round(probs[:, idx] * 100.0, 2)
        else:
            result[col_name] = 0.0

    return result


def predict_restock_api(
    df_sku: pd.DataFrame,
    api_url: str = DEFAULT_API_URL,
    api_key: Optional[str] = None,
    timeout: int = 15,
) -> Tuple[pd.DataFrame, Optional[str]]:
    """Kirim batch fitur ke endpoint `/predict-batch` FastAPI produksi."""
    items: List[Dict[str, Any]] = []
    for _, row in df_sku.iterrows():
        item: Dict[str, Any] = {"product_id": str(row["product_id"])}
        for col in NUM_FEATURES:
            val = float(row[col]) if pd.notna(row[col]) else 0.0
            item[col] = val if np.isfinite(val) else 0.0
        item["kategori"] = str(row["kategori"])
        items.append(item)

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["X-API-Key"] = api_key.strip()

    endpoint = f"{api_url.rstrip('/')}/predict-batch"
    try:
        resp = requests.post(endpoint, json={"items": items}, headers=headers, timeout=timeout)
    except requests.RequestException as exc:
        return df_sku, f"Gagal menghubungi server FastAPI: {exc}"

    if resp.status_code != 200:
        return df_sku, f"HTTP {resp.status_code}: {resp.text}"

    try:
        data = resp.json()
    except ValueError as exc:
        return df_sku, f"Respons FastAPI bukan JSON valid: {exc}"
    pred_map = {r["product_id"]: r for r in data.get("results", [])}

    result = df_sku.copy()
    result["prioritas_restock"] = result["product_id"].map(
        lambda pid: pred_map.get(pid, {}).get("prediction", "Rendah")
    )
    for label in ["Tinggi", "Sedang", "Rendah"]:
        result[f"prob_{label.lower()}"] = result["product_id"].map(
            lambda pid, lbl=label: pred_map.get(pid, {}).get("probabilities", {}).get(lbl, 0.0)
        )
    return result, None
