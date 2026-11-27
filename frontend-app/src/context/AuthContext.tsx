import React, { createContext, useContext, useState } from 'react';
import { api, SessionStartResponse, UserProfile } from '@/lib/api';

interface AuthContextValue {
  user: UserProfile | null;
  token: string;
  isAuthed: boolean;
  activeSession: SessionStartResponse | null;
  setActiveSession: (s: SessionStartResponse | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const raw = localStorage.getItem('ai_user') || localStorage.getItem('ai_iv_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string>(
    () => localStorage.getItem('ai_token') || localStorage.getItem('ai_iv_token') || '',
  );
  const [activeSession, setActiveSession] = useState<SessionStartResponse | null>(null);

  const persist = (u: UserProfile, t: string) => {
    setUser(u);
    setToken(t);
    localStorage.setItem('ai_user', JSON.stringify(u));
    localStorage.setItem('ai_token', t);
  };

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    const me = await api.me(res.access_token);
    persist(me, res.access_token);
  };

  const register = async (fullName: string, email: string, password: string) => {
    await api.register(fullName, email, password);
    await login(email, password);
  };

  const logout = () => {
    setUser(null);
    setToken('');
    setActiveSession(null);
    localStorage.removeItem('ai_user');
    localStorage.removeItem('ai_token');
    localStorage.removeItem('ai_iv_user');
    localStorage.removeItem('ai_iv_token');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthed: Boolean(user && token),
        activeSession,
        setActiveSession,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
