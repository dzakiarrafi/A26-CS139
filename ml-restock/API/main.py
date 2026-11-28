
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from pathlib import Path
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


@app.get("/")
def home():
    return {
        "status": "online",
        "application": "Silungkang Music Restock API"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/predict")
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
