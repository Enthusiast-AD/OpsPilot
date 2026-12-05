import { useDbQuery } from './useDbQuery';
import { outboxRepository, syncStateRepository } from '@/repositories/outboxRepository';
import type { OutboxEntry } from '@/types';

export interface OutboxSnapshot {
  pending: OutboxEntry[];
  conflicts: OutboxEntry[];
  failed: OutboxEntry[];
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
}

export function useOutbox(): { data: OutboxSnapshot | null; refreshing: boolean } {
  return useDbQuery(
    ['outbox', 'conflicts', 'sync_state'],
    async () => {
      const [pending, conflicts, failed, summary, lastSyncedAt] = await Promise.all([
        outboxRepository.getByStatus('PENDING'),
        outboxRepository.getByStatus('CONFLICT'),
        outboxRepository.getByStatus('FAILED'),
        outboxRepository.getSummary(),
        syncStateRepository.getLastSyncedAt(),
      ]);
      return {
        pending,
        conflicts,
        failed,
        pendingCount: summary.pending,
        conflictCount: summary.conflicts,
        failedCount: summary.failed,
        lastSyncedAt,
      };
    },
    [],
  );
}
