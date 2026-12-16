"""4-intent classification service backed by scikit-learn TF-IDF + classifier."""

from __future__ import annotations

import json
import math
from pathlib import Path
import re
from typing import Dict, Optional, Tuple

import joblib


def normalize_text(text: str) -> str:
    """Normalize incoming customer text to match Cycle 1 teks_clean format."""
    lowered = text.lower().strip()
    return re.sub(r"\s+", " ", lowered)


def _softmax(scores: list[float]) -> list[float]:
    max_score = max(scores)
    exps = [math.exp(s - max_score) for s in scores]
    total = sum(exps) or 1.0
    return [val / total for val in exps]


class IntentService:
    """Loads the exported joblib intent pipeline and runs inference."""

    def __init__(self, model_path: Path, metadata_path: Optional[Path] = None) -> None:
        self.model_path = Path(model_path)
        self.metadata_path = Path(metadata_path) if metadata_path else None
        self.pipeline = None
        self.metadata: dict = {}
        self.load()

    def load(self) -> None:
        if not self.model_path.exists():
            raise FileNotFoundError(
                f"Model intent tidak ditemukan di {self.model_path}. "
                "Jalankan scripts/train_intent.py terlebih dahulu."
            )
        self.pipeline = joblib.load(self.model_path)

        if self.metadata_path and self.metadata_path.exists():
            with open(self.metadata_path, "r", encoding="utf-8") as f:
                self.metadata = json.load(f)

    @property
    def is_loaded(self) -> bool:
        return self.pipeline is not None

    @property
    def model_name(self) -> str:
        return str(self.metadata.get("model_name", "TF-IDF + Logistic Regression"))

    def predict(self, text: str) -> Tuple[str, float, Dict[str, float]]:
        """Predict intent label, confidence (0-1), and class probabilities."""
        if self.pipeline is None:
            raise RuntimeError("Intent model belum dimuat.")

        cleaned = normalize_text(text)
        classes = [str(c) for c in self.pipeline.classes_]

        if hasattr(self.pipeline, "predict_proba"):
            probs_raw = self.pipeline.predict_proba([cleaned])[0]
            probs_list = [float(p) for p in probs_raw]
        elif hasattr(self.pipeline, "decision_function"):
            decision = self.pipeline.decision_function([cleaned])[0]
            scores = [float(x) for x in decision]
            probs_list = _softmax(scores)
        else:
            pred_label = str(self.pipeline.predict([cleaned])[0])
            probs_list = [1.0 if c == pred_label else 0.0 for c in classes]

        probabilities = {
            label: round(prob, 4) for label, prob in zip(classes, probs_list)
        }
        best_idx = max(range(len(classes)), key=lambda i: probs_list[i])
        intent = classes[best_idx]
        confidence = round(probs_list[best_idx], 4)
        return intent, confidence, probabilities
