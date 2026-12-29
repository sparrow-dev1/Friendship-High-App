import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';

export interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  isOffline: boolean;
  refresh: () => Promise<void>;
}

const MAX_CACHE_ENTRIES = 60;
const responseCache = new Map<string, unknown>();

/**
 * Clears all cached API responses (called on login/logout so switching accounts
 * never displays stale data from a previous user).
 */
export function clearApiCache(): void {
  responseCache.clear();
}

function serializeDeps(deps: ReadonlyArray<unknown>): string {
  try {
    return JSON.stringify(deps);
  } catch {
    return String(deps.length);
  }
}

function writeCache(key: string, value: unknown): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES && !responseCache.has(key)) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) {
      responseCache.delete(oldestKey);
    }
  }
  responseCache.set(key, value);
}

/**
 * Data-fetching hook with offline resilience and optional stale-while-revalidate caching:
 * - Pass an explicit unique `cacheKey` to cache responses across tab switches
 *   (avoids `fetcher.toString()` collisions on Hermes where compiled functions share identical strings)
 * - Keeps previously fetched data visible when a network error occurs
 */
export function useApi<T>(
  fetcher: () => Promise<T>,
  deps: ReadonlyArray<unknown> = [],
  cacheKey?: string
): UseApiState<T> {
  const depsKey = serializeDeps(deps);
  const fullCacheKey = cacheKey ? `${cacheKey}::${depsKey}` : null;
  const cachedInitial =
    fullCacheKey && responseCache.has(fullCacheKey)
      ? (responseCache.get(fullCacheKey) as T)
      : null;

  const [data, setData] = useState<T | null>(cachedInitial);
  const [loading, setLoading] = useState<boolean>(cachedInitial === null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  const hasLoadedOnce = useRef(cachedInitial !== null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const fullCacheKeyRef = useRef(fullCacheKey);
  fullCacheKeyRef.current = fullCacheKey;

  const execute = useCallback(async (isManualRefresh: boolean) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else if (!hasLoadedOnce.current) {
      setLoading(true);
    }

    try {
      const result = await fetcherRef.current();
      if (fullCacheKeyRef.current) {
        writeCache(fullCacheKeyRef.current, result);
      }
      setData(result);
      setError(null);
      setIsOffline(false);
      hasLoadedOnce.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        setIsOffline(true);
        if (!hasLoadedOnce.current) {
          setError(err.message);
        } else {
          setError(null);
        }
      } else if (err instanceof Error) {
        setIsOffline(false);
        setError(err.message);
      } else {
        setIsOffline(false);
        setError('An unexpected error occurred.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const cached =
      fullCacheKey && responseCache.has(fullCacheKey)
        ? (responseCache.get(fullCacheKey) as T)
        : null;
    if (cached !== null) {
      setData(cached);
      setLoading(false);
      hasLoadedOnce.current = true;
    } else {
      hasLoadedOnce.current = false;
    }
    void execute(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depsKey, fullCacheKey]);

  const refresh = useCallback(async () => {
    await execute(true);
  }, [execute]);

  return { data, loading, refreshing, error, isOffline, refresh };
}
