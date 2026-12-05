import { useDbQuery } from './useDbQuery';
import { taskRepository, type TaskFilters } from '@/repositories/taskRepository';
import { getDb } from '@/db/client';

export function useTasks(filters: TaskFilters = {}) {
  return useDbQuery(
    ['tasks', 'checklist_items', 'attachments'],
    () => taskRepository.getTasks(filters),
    [JSON.stringify(filters)],
  );
}

export function useTask(id: string) {
  return useDbQuery(
    ['tasks', 'checklist_items', 'attachments'],
    () => taskRepository.getTask(id),
    [id],
  );
}

/**
 * Returns true when the server rejected one of this task's queued operations
 * because the Web Dashboard modified the task while the worker was offline.
 */
export function useTaskConflict(ids: string[]): boolean {
  const key = ids.sort().join(',');
  const { data } = useDbQuery(
    ['outbox', 'conflicts'],
    async () => {
      if (ids.length === 0) return false;
      const db = await getDb();
      const placeholders = ids.map(() => '?').join(',');
      const row = await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(*) AS c FROM outbox
         WHERE recordId IN (${placeholders}) AND status = 'CONFLICT'`,
        ids,
      );
      return (row?.c ?? 0) > 0;
    },
    [key],
  );
  return data ?? false;
}
