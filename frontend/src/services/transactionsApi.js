import axios from 'axios';

export const PAYMENT_METHODS = ['Tunai', 'Transfer Mandiri'];
export const FILTER_PAYMENT_METHODS = ['Tunai', 'Transfer Mandiri', 'Tidak Tercatat'];
export const PAYMENT_STATUSES = ['Lunas', 'DP', 'Belum Bayar'];

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

export async function getTransactions(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
  const { data } = await api.get('/transactions', { params: cleanParams });
  return data;
}

export async function createTransaction(payload) {
  const { data } = await api.post('/transactions', payload);
  return data;
}

export async function createTransactionPayment(transactionId, payload) {
  const { data } = await api.post(`/transactions/${transactionId}/payments`, payload);
  return data;
}
