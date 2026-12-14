import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth.js';
import { getToken, setToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  const applyAuth = useCallback((data) => {
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const login = useCallback(
    async (credentials) => applyAuth(await authApi.login(credentials)),
    [applyAuth],
  );

  const register = useCallback(
    async (data) => applyAuth(await authApi.register(data)),
    [applyAuth],
  );

  const loginDemo = useCallback(async () => applyAuth(await authApi.demo()), [applyAuth]);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    authApi
      .me()
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('pulsewatch:unauthorized', onUnauthorized);
    return () => window.removeEventListener('pulsewatch:unauthorized', onUnauthorized);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, loginDemo, logout }),
    [user, loading, login, register, loginDemo, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

export default AuthContext;
