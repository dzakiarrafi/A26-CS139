import axios from 'axios';

const SESSION_KEY = 'silungkang_chat_session_id';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

export function getOrCreateSessionId() {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const created = `sess-${crypto.randomUUID()}`;
    localStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function resetSessionId() {
  const created = `sess-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`;
  try {
    localStorage.setItem(SESSION_KEY, created);
  } catch {
    return created;
  }
  return created;
}

export async function sendChatMessage({ session_id: sessionId, message, product_id: productId }) {
  const payload = {
    session_id: sessionId,
    message,
  };
  if (productId) payload.product_id = productId;
  const { data } = await api.post('/chat', payload);
  return data;
}

export async function getChatHistory(sessionId, limit = 50) {
  const { data } = await api.get(`/chat/history/${sessionId}`, { params: { limit } });
  return data;
}
