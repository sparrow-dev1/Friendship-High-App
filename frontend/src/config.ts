import { getStoredItem, setStoredItem } from './utils/storage';

/**
 * Live Render Spring Boot 3 REST API base URL (no trailing slash).
 */
export const FALLBACK_API_BASE_URL = 'https://friendship-high-backend.onrender.com/api/v1';

const LEGACY_LAN_API_BASE_URL = 'http://192.168.0.156:8080/api/v1';

// Static dot-notation access so Expo / Metro inlines EXPO_PUBLIC_API_URL at bundle time.
const rawEnvApiUrl = process.env.EXPO_PUBLIC_API_URL;
const cleanedEnvApiUrl = rawEnvApiUrl ? rawEnvApiUrl.trim().replace(/\/+$/, '') : '';

/**
 * Single source of truth for the Spring Boot 3 REST API base URL.
 * Uses EXPO_PUBLIC_API_URL when defined, falling back to the live Render backend.
 * Overrideable at runtime in SettingsScreen during development (__DEV__).
 */
export const DEFAULT_API_BASE_URL =
  cleanedEnvApiUrl.length > 0 ? cleanedEnvApiUrl : FALLBACK_API_BASE_URL;

const API_URL_STORAGE_KEY = 'fhs_api_base_url';

let currentApiBaseUrl = DEFAULT_API_BASE_URL;

export function normalizeApiBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : DEFAULT_API_BASE_URL;
}

export function getApiBaseUrl(): string {
  if (!__DEV__) {
    return DEFAULT_API_BASE_URL;
  }
  return currentApiBaseUrl;
}

export async function loadApiBaseUrl(): Promise<string> {
  // In preview/production APK & Web builds (!__DEV__), SettingsScreen hides the dev URL override,
  // so always enforce DEFAULT_API_BASE_URL and ignore any stale SecureStore/localStorage value.
  if (!__DEV__) {
    currentApiBaseUrl = DEFAULT_API_BASE_URL;
    return currentApiBaseUrl;
  }

  const saved = await getStoredItem(API_URL_STORAGE_KEY);
  if (saved && saved.trim().length > 0) {
    const normalized = normalizeApiBaseUrl(saved);
    if (normalized !== LEGACY_LAN_API_BASE_URL) {
      currentApiBaseUrl = normalized;
    }
  }
  return currentApiBaseUrl;
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  if (!__DEV__) {
    currentApiBaseUrl = DEFAULT_API_BASE_URL;
    return DEFAULT_API_BASE_URL;
  }
  const normalized = normalizeApiBaseUrl(url);
  currentApiBaseUrl = normalized;
  await setStoredItem(API_URL_STORAGE_KEY, normalized);
  return normalized;
}
