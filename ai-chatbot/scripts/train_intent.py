"""Standalone training script for the 4-intent classifier (Silungkang Musik).

Trains and compares TF-IDF + Logistic Regression and TF-IDF + Linear SVM on the
Cycle 1 split, saves the best model to API/model_intent.joblib, writes evaluation
metrics to API/model_metadata.json, and ensures catalog_rag_documents.jsonl is
available inside API/ for self-contained deployment.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

BASE_DIR = Path(__file__).resolve().parents[1]
CYCLE1_DIR = BASE_DIR / "CYCLE 1" / "cycle1_outputs"
ARTIFACTS_DIR = BASE_DIR / "API" / "artifacts"

TRAIN_PATH = CYCLE1_DIR / "intent_train_model_input.csv"
TEST_PATH = CYCLE1_DIR / "intent_test_model_input.csv"
CATALOG_SRC_PATH = CYCLE1_DIR / "catalog_rag_documents.jsonl"

MODEL_OUT_PATH = ARTIFACTS_DIR / "model_intent.joblib"
METADATA_OUT_PATH = ARTIFACTS_DIR / "model_metadata.json"
CATALOG_DEST_PATH = ARTIFACTS_DIR / "catalog_rag_documents.jsonl"


def build_candidates() -> list[tuple[str, Pipeline]]:
    """Return candidate intent classification pipelines from Cycle 2."""
    lr_pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)),
        (
            "classifier",
            LogisticRegression(
                max_iter=1000,
                class_weight="balanced",
                random_state=42,
            ),
        ),
    ])

    svm_pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)),
        ("classifier", LinearSVC(class_weight="balanced", random_state=42)),
    ])

    return [
        ("TF-IDF + Logistic Regression", lr_pipeline),
        ("TF-IDF + Linear SVM", svm_pipeline),
    ]


def train_and_export() -> dict:
    """Train candidate models, evaluate on test set, and export artifacts."""
    if not TRAIN_PATH.exists() or not TEST_PATH.exists():
        raise FileNotFoundError(
            f"Dataset training/test tidak ditemukan di {CYCLE1_DIR}"
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    train_df = pd.read_csv(TRAIN_PATH)
    test_df = pd.read_csv(TEST_PATH)

    X_train = train_df["teks_clean"].astype(str)
    y_train = train_df["intent_label"].astype(str)
    X_test = test_df["teks_clean"].astype(str)
    y_test = test_df["intent_label"].astype(str)

    results = []
    best_entry = None

    for name, pipeline in build_candidates():
        pipeline.fit(X_train, y_train)
        preds = pipeline.predict(X_test)
        acc = float(accuracy_score(y_test, preds))
        macro_f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))
        report = classification_report(
            y_test, preds, output_dict=True, zero_division=0
        )

        entry = {
            "name": name,
            "pipeline": pipeline,
            "predictions": preds,
            "accuracy": round(acc, 4),
            "macro_f1": round(macro_f1, 4),
            "report": report,
        }
        results.append(entry)

        # Prefer earlier candidate (Logistic Regression, supports predict_proba) on ties
        if best_entry is None or entry["macro_f1"] > best_entry["macro_f1"]:
            best_entry = entry

    assert best_entry is not None
    best_pipeline = best_entry["pipeline"]

    joblib.dump(best_pipeline, MODEL_OUT_PATH)

    if CATALOG_SRC_PATH.exists():
        shutil.copy2(CATALOG_SRC_PATH, CATALOG_DEST_PATH)

    classes = [str(c) for c in best_pipeline.classes_]
    metadata = {
        "model_name": best_entry["name"],
        "accuracy": best_entry["accuracy"],
        "macro_f1": best_entry["macro_f1"],
        "classes": classes,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "comparison": [
            {
                "model": r["name"],
                "accuracy": r["accuracy"],
                "macro_f1": r["macro_f1"],
            }
            for r in results
        ],
        "classification_report": best_entry["report"],
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    with open(METADATA_OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, ensure_ascii=False)

    print("=== Model Comparison ===")
    for r in results:
        print(
            f"- {r['name']}: Accuracy={r['accuracy']:.4f}, Macro F1={r['macro_f1']:.4f}"
        )
    print(f"\nSelected model : {best_entry['name']}")
    print(f"Saved model to : {MODEL_OUT_PATH}")
    print(f"Saved metadata : {METADATA_OUT_PATH}")
    if CATALOG_DEST_PATH.exists():
        print(f"Copied catalog : {CATALOG_DEST_PATH}")

    return metadata


if __name__ == "__main__":
    train_and_export()
