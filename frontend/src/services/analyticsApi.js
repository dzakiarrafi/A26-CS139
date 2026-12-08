import axios from 'axios';

export const RESTOCK_PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];

export const RESTOCK_SORT_OPTIONS = [
  { value: 'days_of_supply', label: 'Ketahanan Stok' },
  { value: 'stok_tersedia', label: 'Stok Tersedia' },
  { value: 'sales_velocity', label: 'Kecepatan Jual' },
];

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

function cleanQuery(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
}

export async function getAnalyticsSummary(params = {}) {
  const { data } = await api.get('/analytics/summary', { params: cleanQuery(params) });
  return data;
}

export async function getRestockPriorities(params = {}) {
  const { data } = await api.get('/analytics/restock-priorities', { params: cleanQuery(params) });
  return data;
}

export async function downloadRestockReport(params = {}) {
  const response = await api.get('/analytics/restock-priorities/export', {
    params: cleanQuery(params),
    responseType: 'blob',
  });
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `laporan_restock_silungkang_${new Date().toLocaleDateString('sv-SE')}.xlsx`;

  const blob = new Blob([response.data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function importTransactionsCsv(file) {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post('/analytics/import-csv', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return data;
}

export function formatCompactRupiah(value) {
  const num = Number(value) || 0;
  if (num >= 1_000_000_000) return `Rp ${(num / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  if (num >= 1_000_000) return `Rp ${(num / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  if (num >= 1_000) return `Rp ${Math.round(num / 1_000)} Rb`;
  return `Rp ${num}`;
}

export function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
}
