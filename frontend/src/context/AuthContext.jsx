import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setUnauthorizedHandler, tokenStore } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    queryClient.clear(); // forget cached data of the previous user
  }, [queryClient]);

  // On first load, if a token is saved, ask the API who we are.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  const saveSession = (res) => {
    tokenStore.set(res.token);
    setUser(res.user);
  };

  const login = async (email, password) => saveSession(await api('/auth/login', { method: 'POST', body: { email, password } }));
  const register = async (form) => saveSession(await api('/auth/register', { method: 'POST', body: form }));

  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, isStaff, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
