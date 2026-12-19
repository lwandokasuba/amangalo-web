'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from './api';
import { useRequiredSession } from './hooks';

/**
 * GET a signed-in API route once the session is known. `path` null waits.
 * Returns the data, a plain-words error, and reload for "Try again".
 */
export function useApi<T>(path: string | null) {
  const { status, user } = useRequiredSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [path]);
  useEffect(() => {
    if (user) void reload();
  }, [user, reload]);
  return { data, error, reload, status, user, loading: status === 'unknown' || (!!user && !data && !error) };
}
