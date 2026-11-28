from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BASE_DIR = Path(__file__).resolve().parent

print(f"Melatih model Gradient Boosting menggunakan scikit-learn versi {sklearn.__version__}...")

# 1. Muat dataset bersih & lakukan temporal split 80:20 (sama seperti Data_wrangling & MODEL_DS.ipynb)
DATA_DIR = BASE_DIR if (BASE_DIR / 'clean_transaksi_penjualan.csv').exists() else BASE_DIR.parent / 'Dataset'

df_tx = pd.read_csv(DATA_DIR / 'clean_transaksi_penjualan.csv')
df_produk = pd.read_csv(DATA_DIR / 'clean_master_produk.csv')

df_tx['tanggal'] = pd.to_datetime(df_tx['tanggal'])
df_tx = df_tx.sort_values(['tanggal', 'transaction_id']).reset_index(drop=True)

split_idx = int(len(df_tx) * 0.8)
df_tx['split'] = np.where(df_tx.index < split_idx, 'train', 'test')
df_tx['minggu'] = df_tx['tanggal'].dt.to_period('W').apply(lambda r: r.start_time)

# 2. Agregasi mingguan (>= 10 transaksi/minggu) & grid lengkap terisolasi per split
tx_week = df_tx.groupby(['split', 'minggu'])['transaction_id'].nunique()
active_weeks = tx_week[tx_week >= 10].reset_index()[['split', 'minggu']]
df_active = df_tx.merge(active_weeks, on=['split', 'minggu'])

weekly_sales = df_active.groupby(['split', 'product_id', 'minggu'], as_index=False).agg(
    qty_mingguan=('qty_terjual', 'sum'),
    frekuensi_mingguan=('transaction_id', 'nunique')
)

grids = [
    pd.MultiIndex.from_product(
        [[s], df_produk['product_id'].unique(), pd.date_range(g['minggu'].min(), g['minggu'].max(), freq='W-MON')],
        names=['split', 'product_id', 'minggu']
    ).to_frame(index=False)
    for s, g in weekly_sales.groupby('split')
]

df_panel = (
    pd.concat(grids, ignore_index=True)
    .merge(weekly_sales, on=['split', 'product_id', 'minggu'], how='left')
    .fillna({'qty_mingguan': 0, 'frekuensi_mingguan': 0})
    .merge(
        df_produk[['product_id', 'nama_produk_standar', 'kategori', 'harga_jual_standar', 'stok_tersedia', 'stok_minimum']],
        on='product_id',
        how='left'
    )
    .sort_values(['split', 'product_id', 'minggu'])
    .reset_index(drop=True)
)

# 3. Feature Engineering (terisolasi per split & SKU)
grp = df_panel.groupby(['split', 'product_id'])
df_panel['qty_terjual_7d'] = df_panel['qty_mingguan']
df_panel['qty_terjual_14d'] = grp['qty_mingguan'].transform(lambda s: s.rolling(2, min_periods=1).sum())
df_panel['qty_terjual_30d'] = grp['qty_mingguan'].transform(lambda s: s.rolling(4, min_periods=1).sum())
df_panel['std_qty_30d'] = grp['qty_mingguan'].transform(lambda s: s.rolling(4, min_periods=1).std().fillna(0))
df_panel['frekuensi_transaksi_30d'] = grp['frekuensi_mingguan'].transform(lambda s: s.rolling(4, min_periods=1).sum())
df_panel['sales_velocity'] = df_panel['qty_terjual_30d'] / 30.0

np.random.seed(42)
train_avg = df_panel[df_panel['split'] == 'train'].groupby('product_id')['qty_mingguan'].mean()
base_scale = np.maximum(df_panel['stok_minimum'], df_panel['product_id'].map(train_avg) * 2.0)
df_panel['stok_saat_ini'] = np.round(base_scale * np.random.uniform(0.3, 3.5, len(df_panel))).astype(int)
df_panel['days_of_supply'] = df_panel['stok_saat_ini'] / (df_panel['sales_velocity'] + 0.01)
df_panel['rasio_stok_minimum'] = df_panel['stok_saat_ini'] / (df_panel['stok_minimum'] + 0.01)

# 4. Pelabelan Target (t+1 terisolasi per split)
df_panel['qty_minggu_depan'] = grp['qty_mingguan'].shift(-1)
df_features = df_panel.dropna(subset=['qty_minggu_depan']).sort_values(['minggu', 'product_id']).reset_index(drop=True)

sisa_t1 = df_features['stok_saat_ini'] - df_features['qty_minggu_depan']
dos_t1 = sisa_t1.clip(lower=0) / (df_features['sales_velocity'] + 0.01)
df_features['prioritas_restock'] = np.select(
    [
        (sisa_t1 <= df_features['stok_minimum']) | (dos_t1 <= 7),
        (sisa_t1 <= df_features['stok_minimum'] * 1.5) | (dos_t1 <= 14)
    ],
    ['Tinggi', 'Sedang'],
    default='Rendah'
)

num_features = [
    'harga_jual_standar', 'stok_saat_ini', 'stok_minimum',
    'qty_terjual_7d', 'qty_terjual_14d', 'qty_terjual_30d',
    'std_qty_30d', 'sales_velocity', 'days_of_supply',
    'rasio_stok_minimum', 'frekuensi_transaksi_30d'
]
cat_features = ['kategori']

train_df = df_features[df_features['split'] == 'train']
test_df = df_features[df_features['split'] == 'test']

X_train, y_train = train_df[num_features + cat_features], train_df['prioritas_restock']
X_test, y_test = test_df[num_features + cat_features], test_df['prioritas_restock']

# 5. Training Pipeline Gradient Boosting
preprocessor = ColumnTransformer(
    transformers=[
        ('num', StandardScaler(), num_features),
        ('cat', OneHotEncoder(handle_unknown='ignore'), cat_features)
    ]
)

gb_pipeline = Pipeline(steps=[
    ('preprocessor', preprocessor),
    ('classifier', GradientBoostingClassifier(
        n_estimators=150,
        max_depth=5,
        random_state=42
    ))
])

gb_pipeline.fit(X_train, y_train)
y_pred = gb_pipeline.predict(X_test)

print(
    f"Accuracy: {accuracy_score(y_test, y_pred):.4f} | "
    f"Macro F1: {f1_score(y_test, y_pred, average='macro'):.4f} | "
    f"Weighted F1: {f1_score(y_test, y_pred, average='weighted'):.4f}"
)
print(classification_report(y_test, y_pred))

# 6. Simpan model_restock.joblib versi lokal
joblib.dump(gb_pipeline, BASE_DIR / 'model_restock.joblib')
print("Sukses! File model_restock.joblib (Gradient Boosting) berhasil diperbarui untuk environment lokal.")

