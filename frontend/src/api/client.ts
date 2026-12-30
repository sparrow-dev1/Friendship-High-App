import { Platform } from 'react-native';
import { DEFAULT_API_BASE_URL, getApiBaseUrl } from '../config';
import { ApiResponse, UploadFileAsset } from './types';

/**
 * 65-second request timeout to accommodate Render free-tier cold starts (30-60s).
 */
export const API_TIMEOUT_MS = 65000;

export class ApiError extends Error {
  readonly status: number;
  readonly isNetworkError: boolean;
  readonly isUnauthorized: boolean;
  readonly isForbidden: boolean;

  constructor(
    message: string,
    options: {
      status?: number;
      isNetworkError?: boolean;
    } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isUnauthorized = this.status === 401;
    this.isForbidden = this.status === 403;
  }
}

type UnauthorizedHandler = () => void;

let authToken: string | null = null;
let onUnauthorizedHandler: UnauthorizedHandler | null = null;

export function setApiAuthToken(token: string | null): void {
  authToken = token;
}

export function getApiAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
  timeoutMs?: number;
}

function logApiResponseError(params: {
  method: string;
  url: string;
  status: number | string;
  message: string;
}): void {
  console.error(
    `[API Error] ${params.method} ${params.url} | status: ${params.status} | message: ${params.message}`,
    {
      url: params.url,
      status: params.status,
      message: params.message,
    }
  );
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string {
  const base = (getApiBaseUrl() || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${base}${cleanPath}`;

  if (query) {
    const params: string[] = [];
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
    }
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }
  }
  return url;
}

async function fetchWithTimeout(
  method: string,
  url: string,
  init: RequestInit,
  timeoutMs: number = API_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    const isAbortTimeout =
      controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
    const rawDetail = err instanceof Error ? err.message : String(err);

    if (isAbortTimeout) {
      const timeoutMessage = `Server took longer than ${Math.round(timeoutMs / 1000)}s to respond. If waking from sleep, please try again.`;
      logApiResponseError({
        method,
        url,
        status: 'TIMEOUT',
        message: `${timeoutMessage} (${rawDetail})`,
      });
      throw new ApiError(timeoutMessage, {
        isNetworkError: true,
      });
    }

    logApiResponseError({
      method,
      url,
      status: 'NETWORK_ERROR',
      message: rawDetail || 'Unable to reach server.',
    });
    throw new ApiError('Unable to reach server. Check your connection.', {
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parseJsonSafe<T>(response: Response): Promise<ApiResponse<T> | null> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as ApiResponse<T>;
  } catch {
    return null;
  }
}

function handleErrorResponse<T>(
  method: string,
  url: string,
  status: number,
  payload: ApiResponse<T> | null
): never {
  if (status === 401) {
    const message = payload?.message || 'Session expired. Please sign in again.';
    logApiResponseError({ method, url, status: 401, message });
    onUnauthorizedHandler?.();
    throw new ApiError(message, {
      status: 401,
    });
  }

  if (status === 403) {
    const message = payload?.message || 'Access denied';
    logApiResponseError({ method, url, status: 403, message });
    throw new ApiError(message, {
      status: 403,
    });
  }

  const message = payload?.message || `Request failed (${status})`;
  logApiResponseError({ method, url, status, message });
  throw new ApiError(message, {
    status,
  });
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    method = 'GET',
    body,
    query,
    skipAuth = false,
    timeoutMs = API_TIMEOUT_MS,
  } = options;
  const url = buildUrl(path, query);
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth && authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetchWithTimeout(
    method,
    url,
    {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    timeoutMs
  );

  const payload = await parseJsonSafe<T>(response);

  if (!response.ok) {
    handleErrorResponse(method, url, response.status, payload);
  }

  if (!payload) {
    return { success: true, message: 'Success' };
  }

  if (payload.success === false) {
    const message = payload.message || 'Request failed';
    logApiResponseError({
      method,
      url,
      status: response.status,
      message,
    });
    throw new ApiError(message, {
      status: response.status,
    });
  }

  return payload;
}

function inferMimeType(fileName: string, providedType?: string): string {
  const cleaned = providedType?.trim().toLowerCase() ?? '';
  if (cleaned && cleaned !== 'application/octet-stream') {
    return cleaned === 'image/jpg' ? 'image/jpeg' : cleaned;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return cleaned || 'application/octet-stream';
}

function normalizeNativeUri(uri: string): string {
  const trimmed = uri.trim();
  if (trimmed.startsWith('/')) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

function uploadWithXhr(
  url: string,
  formData: FormData,
  token: string | null
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.timeout = API_TIMEOUT_MS;
    xhr.onload = () => {
      resolve({ status: xhr.status, text: xhr.responseText ?? '' });
    };
    xhr.onerror = () => {
      const message = 'Unable to upload file to server. Check your connection and server URL.';
      logApiResponseError({
        method: 'POST',
        url,
        status: xhr.status || 'NETWORK_ERROR',
        message,
      });
      reject(
        new ApiError(message, {
          isNetworkError: true,
        })
      );
    };
    xhr.ontimeout = () => {
      const message = `File upload timed out after ${Math.round(API_TIMEOUT_MS / 1000)}s. Try a smaller file or check your connection.`;
      logApiResponseError({
        method: 'POST',
        url,
        status: 'TIMEOUT',
        message,
      });
      reject(
        new ApiError(message, {
          isNetworkError: true,
        })
      );
    };
    xhr.send(formData);
  });
}

export async function apiUpload<T>(
  path: string,
  file: UploadFileAsset,
  extraFields?: Record<string, string | number>
): Promise<ApiResponse<T>> {
  const url = buildUrl(path);
  const formData = new FormData();
  const safeName = file.name && file.name.trim().length > 0 ? file.name.trim() : 'upload.bin';
  const safeType = inferMimeType(safeName, file.type);

  if (Platform.OS === 'web') {
    if (file.file instanceof Blob) {
      formData.append('file', file.file, safeName);
    } else {
      const blobRes = await fetch(file.uri);
      const blob = await blobRes.blob();
      const typedBlob =
        blob.type && blob.type !== 'application/octet-stream'
          ? blob
          : new Blob([blob], { type: safeType });
      formData.append('file', typedBlob, safeName);
    }
  } else {
    // React Native (Android / iOS) FormData expects { uri, name, type }
    formData.append('file', {
      uri: normalizeNativeUri(file.uri),
      name: safeName,
      type: safeType,
    } as unknown as Blob);
  }

  if (extraFields) {
    for (const [key, value] of Object.entries(extraFields)) {
      formData.append(key, String(value));
    }
  }

  let status = 0;
  let responseText = '';

  if (Platform.OS === 'web') {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const response = await fetchWithTimeout('POST', url, {
      method: 'POST',
      headers,
      body: formData,
    });
    status = response.status;
    responseText = await response.text();
  } else {
    // Use XMLHttpRequest on Android/iOS for reliable multipart file:// and content:// uploads
    const res = await uploadWithXhr(url, formData, authToken);
    status = res.status;
    responseText = res.text;
  }

  let payload: ApiResponse<T> | null = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText) as ApiResponse<T>;
    } catch {
      payload = null;
    }
  }

  if (status < 200 || status >= 300) {
    handleErrorResponse('POST', url, status, payload);
  }

  if (!payload) {
    return { success: true, message: 'Success' };
  }

  if (payload.success === false) {
    const message = payload.message || 'Upload failed';
    logApiResponseError({
      method: 'POST',
      url,
      status,
      message,
    });
    throw new ApiError(message, {
      status,
    });
  }

  return payload;
}
