import apiClient from './apiClient';

export const PAYMENT_METHODS = ['Tunai', 'Transfer Mandiri'];
export const FILTER_PAYMENT_METHODS = ['Tunai', 'Transfer Mandiri', 'Tidak Tercatat'];
export const PAYMENT_STATUSES = ['Lunas', 'DP', 'Belum Bayar'];

export async function getTransactions(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
  const { data } = await apiClient.get('/transactions', { params: cleanParams });
  return data;
}

export async function createTransaction(payload) {
  const { data } = await apiClient.post('/transactions', payload);
  return data;
}

export async function createTransactionPayment(transactionId, payload) {
  const { data } = await apiClient.post(`/transactions/${transactionId}/payments`, payload);
  return data;
}
