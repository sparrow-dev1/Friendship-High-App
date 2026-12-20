import { getApiBaseUrl } from '../config';
import { ApiResponse, UploadFileAsset } from './types';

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

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string {
  const base = getApiBaseUrl().replace(/\/+$/, '');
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

function handleErrorResponse<T>(status: number, payload: ApiResponse<T> | null): never {
  if (status === 401) {
    onUnauthorizedHandler?.();
    throw new ApiError(payload?.message || 'Session expired. Please sign in again.', {
      status: 401,
    });
  }

  if (status === 403) {
    throw new ApiError(payload?.message || 'Access denied', {
      status: 403,
    });
  }

  throw new ApiError(payload?.message || `Request failed (${status})`, {
    status,
  });
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const { method = 'GET', body, query, skipAuth = false } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth && authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Unable to reach server. Check your connection.', {
      isNetworkError: true,
    });
  }

  const payload = await parseJsonSafe<T>(response);

  if (!response.ok) {
    handleErrorResponse(response.status, payload);
  }

  if (!payload) {
    return { success: true, message: 'Success' };
  }

  if (payload.success === false) {
    throw new ApiError(payload.message || 'Request failed', {
      status: response.status,
    });
  }

  return payload;
}

export async function apiUpload<T>(
  path: string,
  file: UploadFileAsset,
  extraFields?: Record<string, string | number>
): Promise<ApiResponse<T>> {
  const formData = new FormData();

  // React Native FormData accepts { uri, name, type } objects; on web we convert blob if needed
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);

  if (extraFields) {
    for (const [key, value] of Object.entries(extraFields)) {
      formData.append(key, String(value));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError('Unable to reach server. Check your connection.', {
      isNetworkError: true,
    });
  }

  const payload = await parseJsonSafe<T>(response);

  if (!response.ok) {
    handleErrorResponse(response.status, payload);
  }

  if (!payload) {
    return { success: true, message: 'Success' };
  }

  if (payload.success === false) {
    throw new ApiError(payload.message || 'Upload failed', {
      status: response.status,
    });
  }

  return payload;
}
