import apiClient from './apiClient';

export async function loginStaff({ username, password }) {
  const { data } = await apiClient.post('/auth/login', { username, password });
  return data;
}

export async function getCurrentUser() {
  const { data } = await apiClient.get('/auth/me');
  return data;
}

export async function changePassword(payload) {
  const { data } = await apiClient.patch('/auth/change-password', payload);
  return data;
}

export async function logoutStaff() {
  try {
    await apiClient.post('/auth/logout');
  } catch {
    // Client session clearance still proceeds cleanly if server/token already expired.
  }
}
