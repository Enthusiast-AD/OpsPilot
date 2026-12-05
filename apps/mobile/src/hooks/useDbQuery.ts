import { useEffect, useState } from 'react';
import { subscribeToTables, type DbTable } from '@/db/client';

/**
 * Reactive query hook: loads data from SQLite, then re-runs the loader
 * whenever any of the subscribed tables change, keeping the UI in sync with
 * the local-first database.
 */
export function useDbQuery<T>(
  tables: DbTable[],
  loader: () => Promise<T>,
  deps: unknown[],
): { data: T | null; refreshing: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const load = () => {
      setRefreshing(true);
      loader().then((result) => {
        if (!active) return;
        setData(result);
        setRefreshing(false);
      });
    };

    load();
    const unsubscribe = subscribeToTables(tables, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(load, 40);
    });

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, refreshing };
}
