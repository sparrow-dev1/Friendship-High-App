import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setApiAuthToken, setUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { LoginResponse } from '../api/types';
import { loadApiBaseUrl } from '../config';
import { clearApiCache } from '../hooks/useApi';
import { deleteStoredItem, getStoredItem, setStoredItem } from '../utils/storage';
import { AppRole, resolvePrimaryRole } from './roleTabs';

const TOKEN_KEY = 'fhs_auth_token';
const USER_KEY = 'fhs_auth_user';

export interface AuthUser {
  username: string;
  fullName: string;
  roles: string[];
  primaryRole: AppRole;
  schoolId?: number | null;
  schoolName?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isRestoring: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(response: LoginResponse): AuthUser {
  const roles = Array.isArray(response.roles) ? response.roles : [];
  return {
    username: response.username,
    fullName: response.fullName || response.username,
    roles,
    primaryRole: resolvePrimaryRole(roles),
    schoolId: response.schoolId ?? null,
    schoolName: response.schoolName ?? null,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(true);

  const clearSession = useCallback(async () => {
    clearApiCache();
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    await Promise.all([deleteStoredItem(TOKEN_KEY), deleteStoredItem(USER_KEY)]);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession();
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const [, savedToken, savedUserRaw] = await Promise.all([
          loadApiBaseUrl(),
          getStoredItem(TOKEN_KEY),
          getStoredItem(USER_KEY),
        ]);

        if (!active) return;

        if (savedToken && savedUserRaw) {
          const parsed = JSON.parse(savedUserRaw) as AuthUser;
          setApiAuthToken(savedToken);
          setToken(savedToken);
          setUser({
            ...parsed,
            primaryRole: resolvePrimaryRole(parsed.roles ?? []),
          });
        }
      } catch {
        if (active) {
          await clearSession();
        }
      } finally {
        if (active) {
          setIsRestoring(false);
        }
      }
    }

    void restore();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (username: string, password: string) => {
    clearApiCache();
    const response = await authApi.login({ username: username.trim(), password });
    const nextUser = toAuthUser(response);

    setApiAuthToken(response.token);
    setToken(response.token);
    setUser(nextUser);

    await Promise.all([
      setStoredItem(TOKEN_KEY, response.token),
      setStoredItem(USER_KEY, JSON.stringify(nextUser)),
    ]);
  }, []);

  const logout = useCallback(async () => {
    await clearSession();
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isRestoring,
      login,
      logout,
    }),
    [user, token, isRestoring, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
