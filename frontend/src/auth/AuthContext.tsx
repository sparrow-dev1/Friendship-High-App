import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setApiAuthToken, setUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { LoginResponse } from '../api/types';
import { loadApiBaseUrl } from '../config';
import { clearApiCache } from '../hooks/useApi';
import { useTheme } from '../theme/ThemeContext';
import { DEFAULT_PRIMARY_COLOR } from '../theme/tokens';
import { deleteStoredItem, getStoredItem, setStoredItem } from '../utils/storage';
import { AppRole, isSuperAdminRole, resolvePrimaryRole } from './roleTabs';

const TOKEN_KEY = 'fhs_auth_token';
const USER_KEY = 'fhs_auth_user';

export interface AuthUser {
  username: string;
  fullName: string;
  leadershipTitle?: string | null;
  roles: string[];
  primaryRole: AppRole;
  schoolId?: number | null;
  schoolName?: string | null;
  schoolPrimaryColor?: string | null;
  schoolLatitude?: number | null;
  schoolLongitude?: number | null;
  geofenceRadiusMeters?: number | null;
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
  const primaryRole = resolvePrimaryRole(roles);
  return {
    username: response.username,
    fullName: response.fullName || response.username,
    leadershipTitle: response.leadershipTitle ?? null,
    roles,
    primaryRole,
    schoolId: response.schoolId ?? null,
    schoolName: response.schoolName ?? null,
    schoolPrimaryColor: isSuperAdminRole(primaryRole)
      ? DEFAULT_PRIMARY_COLOR
      : response.schoolPrimaryColor ?? DEFAULT_PRIMARY_COLOR,
    schoolLatitude: response.schoolLatitude ?? null,
    schoolLongitude: response.schoolLongitude ?? null,
    geofenceRadiusMeters: response.geofenceRadiusMeters ?? 150,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setPrimaryColor, resetPrimaryColor } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(true);

  const clearSession = useCallback(async () => {
    clearApiCache();
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    resetPrimaryColor();
    await Promise.all([deleteStoredItem(TOKEN_KEY), deleteStoredItem(USER_KEY)]);
  }, [resetPrimaryColor]);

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
          const resolvedRole = resolvePrimaryRole(parsed.roles ?? []);
          const restoredUser: AuthUser = {
            ...parsed,
            primaryRole: resolvedRole,
          };
          setApiAuthToken(savedToken);
          setToken(savedToken);
          setUser(restoredUser);

          if (isSuperAdminRole(resolvedRole)) {
            resetPrimaryColor();
          } else {
            setPrimaryColor(restoredUser.schoolPrimaryColor ?? DEFAULT_PRIMARY_COLOR);
          }

          // Background sync with /auth/me to pick up any updated school theme color or geofence
          authApi
            .me()
            .then((profile) => {
              if (!active) return;
              const nextRole = resolvePrimaryRole(profile.roles ?? []);
              const syncedUser: AuthUser = {
                ...restoredUser,
                fullName: profile.fullName || restoredUser.fullName,
                leadershipTitle: profile.leadershipTitle ?? restoredUser.leadershipTitle ?? null,
                roles: profile.roles ?? restoredUser.roles,
                primaryRole: nextRole,
                schoolId: profile.schoolId ?? restoredUser.schoolId ?? null,
                schoolName: profile.schoolName ?? restoredUser.schoolName ?? null,
                schoolPrimaryColor: isSuperAdminRole(nextRole)
                  ? DEFAULT_PRIMARY_COLOR
                  : profile.schoolPrimaryColor ?? restoredUser.schoolPrimaryColor ?? DEFAULT_PRIMARY_COLOR,
                schoolLatitude: profile.schoolLatitude ?? restoredUser.schoolLatitude ?? null,
                schoolLongitude: profile.schoolLongitude ?? restoredUser.schoolLongitude ?? null,
                geofenceRadiusMeters:
                  profile.geofenceRadiusMeters ?? restoredUser.geofenceRadiusMeters ?? 150,
              };
              setUser(syncedUser);
              void setStoredItem(USER_KEY, JSON.stringify(syncedUser));
              if (isSuperAdminRole(nextRole)) {
                resetPrimaryColor();
              } else {
                setPrimaryColor(syncedUser.schoolPrimaryColor ?? DEFAULT_PRIMARY_COLOR);
              }
            })
            .catch(() => {
              // Non-blocking if offline during cold boot
            });
        } else {
          resetPrimaryColor();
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
  }, [clearSession, resetPrimaryColor, setPrimaryColor]);

  const login = useCallback(
    async (username: string, password: string) => {
      clearApiCache();
      const response = await authApi.login({ username: username.trim(), password });
      const nextUser = toAuthUser(response);

      setApiAuthToken(response.token);
      setToken(response.token);
      setUser(nextUser);

      if (isSuperAdminRole(nextUser.primaryRole)) {
        resetPrimaryColor();
      } else {
        setPrimaryColor(nextUser.schoolPrimaryColor ?? DEFAULT_PRIMARY_COLOR);
      }

      await Promise.all([
        setStoredItem(TOKEN_KEY, response.token),
        setStoredItem(USER_KEY, JSON.stringify(nextUser)),
      ]);
    },
    [resetPrimaryColor, setPrimaryColor]
  );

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
