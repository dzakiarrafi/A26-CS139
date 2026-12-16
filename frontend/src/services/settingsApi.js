import apiClient from './apiClient';

export async function getPublicStoreSettings() {
  const { data } = await apiClient.get('/settings/public');
  return data;
}

export async function getStoreSettings() {
  const { data } = await apiClient.get('/settings');
  return data;
}

export async function updateStoreSettings(payload) {
  const { data } = await apiClient.put('/settings', payload);
  return data;
}
