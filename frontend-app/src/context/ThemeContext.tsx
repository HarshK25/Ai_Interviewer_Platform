import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (t: ThemeMode) => void;
  resolved: 'dark' | 'light';
  autoTts: boolean;
  setAutoTts: (v: boolean) => void;
  notifications: boolean;
  setNotifications: (v: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(
    () => (localStorage.getItem('ai_theme') as ThemeMode) || 'dark',
  );
  const [resolved, setResolved] = useState<'dark' | 'light'>('dark');
  const [autoTts, setAutoTts] = useState<boolean>(() => {
    try {
      const p = JSON.parse(localStorage.getItem('ai_prefs') || '{}');
      return Boolean(p.tts);
    } catch {
      return false;
    }
  });
  const [notifications, setNotifications] = useState<boolean>(() => {
    try {
      const p = JSON.parse(localStorage.getItem('ai_prefs') || '{}');
      return p.notifs !== false;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    localStorage.setItem('ai_theme', mode);
    const res: 'dark' | 'light' =
      mode === 'system'
        ? window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : mode;
    setResolved(res);
    document.documentElement.setAttribute('data-theme', res);
    document.documentElement.classList.toggle('dark', res === 'dark');
    document.documentElement.classList.toggle('light', res === 'light');
  }, [mode]);

  useEffect(() => {
    localStorage.setItem('ai_prefs', JSON.stringify({ tts: autoTts, notifs: notifications }));
  }, [autoTts, notifications]);

  return (
    <ThemeContext.Provider
      value={{ mode, setMode, resolved, autoTts, setAutoTts, notifications, setNotifications }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
