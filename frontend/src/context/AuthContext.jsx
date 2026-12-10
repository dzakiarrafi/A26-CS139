import { useCallback, useEffect, useMemo, useState } from 'react';
import { getCurrentUser, loginStaff, logoutStaff } from '../services/authApi';
import {
  AUTH_EXPIRED_EVENT,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  setAuthSession,
} from '../services/authStorage';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()));
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setChecking(false);
      return undefined;
    }

    async function verifySession() {
      try {
        const res = await getCurrentUser();
        if (!active) return;
        const verifiedUser = res?.data || null;
        if (verifiedUser) {
          setAuthSession({ accessToken: token, user: verifiedUser });
          setUser(verifiedUser);
        } else {
          clearAuthSession();
          setUser(null);
        }
      } catch {
        if (!active) return;
        clearAuthSession();
        setUser(null);
      } finally {
        if (active) setChecking(false);
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      clearAuthSession();
      setUser(null);
      setSessionExpired(true);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = useCallback(async ({ username, password }) => {
    const res = await loginStaff({ username, password });
    const accessToken = res?.data?.access_token;
    const nextUser = res?.data?.user;
    if (!accessToken || !nextUser) {
      throw new Error('Respons login tidak lengkap');
    }
    setAuthSession({ accessToken, user: nextUser });
    setUser(nextUser);
    setSessionExpired(false);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    await logoutStaff();
    clearAuthSession();
    setUser(null);
    setSessionExpired(false);
  }, []);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user && getAuthToken()),
      checking,
      sessionExpired,
      clearSessionExpired,
      login,
      logout,
    }),
    [user, checking, sessionExpired, clearSessionExpired, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
