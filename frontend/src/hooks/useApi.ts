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

/**
 * Lightweight data-fetching hook with offline resilience:
 * keeps previously fetched data visible when a network error occurs.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: ReadonlyArray<unknown> = []): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  const hasLoadedOnce = useRef(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const execute = useCallback(async (isManualRefresh: boolean) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else if (!hasLoadedOnce.current) {
      setLoading(true);
    }

    try {
      const result = await fetcherRef.current();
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
    hasLoadedOnce.current = false;
    void execute(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const refresh = useCallback(async () => {
    await execute(true);
  }, [execute]);

  return { data, loading, refreshing, error, isOffline, refresh };
}
