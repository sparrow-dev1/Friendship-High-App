import { getStoredItem, setStoredItem } from './utils/storage';

/**
 * Single source of truth for the Spring Boot 3 REST API base URL.
 * Default targets the PC's LAN IP (192.168.0.156:8080) for physical Android/iOS devices on LAN;
 * overrideable at runtime in SettingsScreen.
 */
export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://192.168.0.156:8080/api/v1';

const API_URL_STORAGE_KEY = 'fhs_api_base_url';

let currentApiBaseUrl = DEFAULT_API_BASE_URL;

export function normalizeApiBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : DEFAULT_API_BASE_URL;
}

export function getApiBaseUrl(): string {
  return currentApiBaseUrl;
}

export async function loadApiBaseUrl(): Promise<string> {
  const saved = await getStoredItem(API_URL_STORAGE_KEY);
  if (saved && saved.trim().length > 0) {
    currentApiBaseUrl = normalizeApiBaseUrl(saved);
  }
  return currentApiBaseUrl;
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  const normalized = normalizeApiBaseUrl(url);
  currentApiBaseUrl = normalized;
  await setStoredItem(API_URL_STORAGE_KEY, normalized);
  return normalized;
}
