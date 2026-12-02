import axios from 'axios';

export const PRODUCT_CATEGORIES = [
  'Gitar',
  'Keyboard',
  'Drum',
  'Speaker',
  'Kabel & Konektor',
  'Aksesoris & Part',
];

export const PRODUCT_UNITS = ['Unit', 'Roll', 'Set', 'Pcs', 'Pasang'];
export const STOCK_STATUSES = ['Tersedia', 'Menipis', 'Habis'];

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

export function formatRupiah(value) {
  const num = Number(value) || 0;
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export function extractErrorMessage(error, fallback = 'Terjadi kesalahan saat memproses permintaan') {
  const data = error?.response?.data;
  if (data?.errors?.length) {
    return data.errors.map((e) => e.message).join(', ');
  }
  return data?.message || error?.message || fallback;
}

export async function getProducts(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
  const { data } = await api.get('/products', { params: cleanParams });
  return data;
}

export async function getProductById(productId) {
  const { data } = await api.get(`/products/${productId}`);
  return data;
}

export async function createProduct(payload) {
  const { data } = await api.post('/products', payload);
  return data;
}

export async function updateProduct(productId, payload) {
  const { data } = await api.put(`/products/${productId}`, payload);
  return data;
}

export async function patchProduct(productId, payload) {
  const { data } = await api.patch(`/products/${productId}`, payload);
  return data;
}

export async function deleteProduct(productId) {
  const { data } = await api.delete(`/products/${productId}`);
  return data;
}

export async function getStockMovements(productId, params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
  const { data } = await api.get(`/products/${productId}/stock-movements`, { params: cleanParams });
  return data;
}
