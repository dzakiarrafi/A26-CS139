import axios from 'axios';
import {
  clearAuthSession,
  getAuthToken,
  notifyAuthExpired,
} from './authStorage';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    if (status === 401 && !url.includes('/auth/login')) {
      const hadToken = Boolean(getAuthToken());
      clearAuthSession();
      if (hadToken) {
        notifyAuthExpired();
      }
    }
    return Promise.reject(error);
  },
);

export default apiClient;
