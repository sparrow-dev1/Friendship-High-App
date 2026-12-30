import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { deleteStoredItem, getStoredItem, setStoredItem } from '../utils/storage';
import {
  buildThemeColors,
  DEFAULT_PRIMARY_COLOR,
  normalizeHexColor,
  ThemeColors,
  ThemeMode,
} from './tokens';

const THEME_STORAGE_KEY = 'fhs_theme_mode';
const TENANT_COLOR_STORAGE_KEY = 'fhs_tenant_primary_color';

interface ThemeContextValue {
  mode: ThemeMode;
  colors: ThemeColors;
  isDark: boolean;
  primaryColor: string;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setPrimaryColor: (hex?: string | null) => void;
  resetPrimaryColor: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [primaryColor, setPrimaryColorState] = useState<string>(DEFAULT_PRIMARY_COLOR);

  useEffect(() => {
    let active = true;
    Promise.all([
      getStoredItem(THEME_STORAGE_KEY),
      getStoredItem(TENANT_COLOR_STORAGE_KEY),
    ]).then(([savedMode, savedColor]) => {
      if (!active) return;
      if (savedMode === 'light' || savedMode === 'dark') {
        setModeState(savedMode);
      }
      if (savedColor) {
        setPrimaryColorState(normalizeHexColor(savedColor));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void setStoredItem(THEME_STORAGE_KEY, next);
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      void setStoredItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setPrimaryColor = useCallback((hex?: string | null) => {
    const normalized = normalizeHexColor(hex);
    setPrimaryColorState(normalized);
    void setStoredItem(TENANT_COLOR_STORAGE_KEY, normalized);
  }, []);

  const resetPrimaryColor = useCallback(() => {
    setPrimaryColorState(DEFAULT_PRIMARY_COLOR);
    void deleteStoredItem(TENANT_COLOR_STORAGE_KEY);
  }, []);

  const colors = useMemo(
    () => buildThemeColors(mode, primaryColor),
    [mode, primaryColor]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colors,
      isDark: mode === 'dark',
      primaryColor,
      setMode,
      toggleMode,
      setPrimaryColor,
      resetPrimaryColor,
    }),
    [mode, colors, primaryColor, setMode, toggleMode, setPrimaryColor, resetPrimaryColor]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
