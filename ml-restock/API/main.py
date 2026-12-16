
from fastapi import Depends, FastAPI, HTTPException, Security
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field
from pathlib import Path
from typing import List, Optional
import os
import secrets
import pandas as pd
import joblib

app = FastAPI(
    title="Silungkang Music - Restock Prediction API",
    description="API prediksi prioritas restock produk",
    version="1.0.0"
)

# Load model
MODEL_PATH = Path(__file__).parent / "model_restock.joblib"
model = joblib.load(MODEL_PATH)

API_KEY_HEADER = APIKeyHeader(name="X-API-Key", auto_error=False)


def verify_api_key(api_key: Optional[str] = Security(API_KEY_HEADER)):
    expected_key = os.getenv("ML_API_KEY")
    # Jika ML_API_KEY tidak diset (mis. mode dev lokal), lewati autentikasi
    if not expected_key:
        return
    if not api_key or not secrets.compare_digest(api_key, expected_key):
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing X-API-Key header"
        )


# Input sesuai 12 fitur training
class RestockInput(BaseModel):
    harga_jual_standar: float = Field(ge=0)
    stok_saat_ini: float = Field(ge=0)
    stok_minimum: float = Field(ge=0)
    qty_terjual_7d: float = Field(ge=0)
    qty_terjual_14d: float = Field(ge=0)
    qty_terjual_30d: float = Field(ge=0)
    std_qty_30d: float = Field(ge=0)
    sales_velocity: float = Field(ge=0)
    days_of_supply: float = Field(ge=0)
    rasio_stok_minimum: float = Field(ge=0)
    frekuensi_transaksi_30d: float = Field(ge=0)
    kategori: str


class BatchRestockItem(RestockInput):
    product_id: Optional[str] = None


class BatchRestockRequest(BaseModel):
    items: List[BatchRestockItem] = Field(min_length=1, max_length=100)


@app.get("/")
def home():
    return {
        "status": "online",
        "application": "Silungkang Music Restock API"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/predict", dependencies=[Depends(verify_api_key)])
def predict(data: RestockInput):

    try:
        # Ubah input menjadi DataFrame
        input_data = pd.DataFrame([data.model_dump()])

        # Prediksi kelas
        prediction = model.predict(input_data)[0]

        # Prediksi probabilitas
        probabilities = model.predict_proba(input_data)[0]

        probability_result = {
            str(label): round(float(prob) * 100, 2)
            for label, prob in zip(model.classes_, probabilities)
        }

        return {
            "success": True,
            "product_category": data.kategori,
            "prediction": str(prediction),
            "probabilities": probability_result
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


@app.post("/predict-batch", dependencies=[Depends(verify_api_key)])
def predict_batch(payload: BatchRestockRequest):
    try:
        feature_rows = [
            item.model_dump(exclude={"product_id"})
            for item in payload.items
        ]
        input_df = pd.DataFrame(feature_rows)

        predictions = model.predict(input_df)
        probabilities_list = model.predict_proba(input_df)

        results = []
        for item, pred, probs in zip(payload.items, predictions, probabilities_list):
            probability_result = {
                str(label): round(float(prob) * 100, 2)
                for label, prob in zip(model.classes_, probs)
            }
            results.append({
                "product_id": item.product_id,
                "product_category": item.kategori,
                "prediction": str(pred),
                "probabilities": probability_result,
            })

        return {
            "success": True,
            "total": len(results),
            "results": results,
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
