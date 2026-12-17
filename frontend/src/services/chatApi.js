import axios from 'axios';

export const CHAT_SESSION_TTL_MS = 30 * 60 * 1000;
const LEGACY_SESSION_KEY = 'silungkang_chat_session_id';
const SESSION_KEY = 'silungkang_chat_session_v2';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

function generateSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sess-${crypto.randomUUID()}`;
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clearLegacySession() {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed
      || typeof parsed.id !== 'string'
      || parsed.id.length < 8
      || typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(id, expiresAt = Date.now() + CHAT_SESSION_TTL_MS) {
  const payload = { id, expiresAt };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  } catch {
    return payload;
  }
  return payload;
}

export function isSessionExpired() {
  const stored = readStoredSession();
  if (!stored) return true;
  return Date.now() >= stored.expiresAt;
}

export function getSessionRemainingMs() {
  const stored = readStoredSession();
  if (!stored) return 0;
  return Math.max(0, stored.expiresAt - Date.now());
}

export function getOrCreateSessionId() {
  clearLegacySession();
  const stored = readStoredSession();
  if (stored && Date.now() < stored.expiresAt) {
    return stored.id;
  }
  const created = generateSessionId();
  writeStoredSession(created);
  return created;
}

export function touchChatSession() {
  const stored = readStoredSession();
  const id = stored && Date.now() < stored.expiresAt ? stored.id : generateSessionId();
  writeStoredSession(id, Date.now() + CHAT_SESSION_TTL_MS);
  return id;
}

export function resetSessionId() {
  clearLegacySession();
  const created = generateSessionId();
  writeStoredSession(created);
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
