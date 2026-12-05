import { getDb } from '@/db/client';
import { attachmentRepository } from '@/repositories/attachmentRepository';
import { chatRepository } from '@/repositories/chatRepository';
import { outboxRepository, syncStateRepository } from '@/repositories/outboxRepository';
import { taskRepository } from '@/repositories/taskRepository';
import {
  ApiClientError,
  NetworkError,
  UnauthorizedError,
  apiClient,
} from './apiClient';
import { authService } from './authService';
import { notifyNewTasks } from './notifications';
import { uploadService } from './uploadService';
import { useAuthStore } from '@/state/authStore';
import { useNetworkStore } from '@/state/networkStore';
import { useSyncStore } from '@/state/syncStore';
import type { OutboxEntry, SyncOperation, SyncPullResult } from '@/types';

let running = false;
let scheduledTimer: ReturnType<typeof setTimeout> | null = null;

interface OutboxRowForDrain {
  recordId: string;
  payload: string;
}

function toOperations(entries: OutboxEntry[]): SyncOperation[] {
  return entries
    .filter((entry) => entry.table === 'Task' || entry.table === 'CheckListItem')
    .map((entry) => ({
      id: entry.recordId,
      table: entry.table as 'Task' | 'CheckListItem',
      action: entry.action,
      clientVersion: entry.clientVersion,
      clientTimestamp: entry.clientTimestamp,
      payload: entry.payload,
    }));
}

async function drainEscalations(): Promise<void> {
  const db = await getDb();
  const rows = await db.getAllAsync<OutboxRowForDrain>(
    `SELECT recordId, payload FROM outbox WHERE tableName = 'Escalation' AND status = 'PENDING'`,
  );

  for (const row of rows) {
    const payload = row.payload ? (JSON.parse(row.payload) as Record<string, unknown>) : {};
    const body: { reason?: string; aiChatId?: string } = {};
    if (typeof payload.reason === 'string' && payload.reason.trim().length >= 10) {
      body.reason = payload.reason;
    }
    if (typeof payload.aiChatId === 'string' && payload.aiChatId.length > 0) {
      body.aiChatId = payload.aiChatId;
    }

    try {
      await apiClient.escalateTask(row.recordId, body);
      await outboxRepository.markDone(row.recordId, 'Escalation');
    } catch (error) {
      if (error instanceof NetworkError) throw error;
      await outboxRepository.markFailed(
        row.recordId,
        'Escalation',
        error instanceof Error ? error.message : 'Failed',
      );
    }
  }
}

async function applyPull(pull: SyncPullResult): Promise<void> {
  const dirty = await outboxRepository.getDirtyRecordIds();
  const db = await getDb();

  await db.withTransactionAsync(async () => {
    for (const task of pull.changes.tasks) {
      if (dirty.has(task.id)) continue;
      await taskRepository.applyServerTask(task);

      for (const attachment of task.attachments ?? []) {
        await attachmentRepository.applyServerAttachment(attachment);
      }
    }
    for (const item of pull.changes.checklistItems) {
      if (dirty.has(item.id)) continue;
      await taskRepository.applyServerChecklist(item);
    }
  });
}

async function handleSyncError(error: unknown): Promise<void> {
  const store = useSyncStore.getState();

  if (error instanceof UnauthorizedError) {
    await authService.expireSession();
    store.setStatus('error');
    store.setLastError('Your session expired. Please log in again.');
    return;
  }
  if (error instanceof NetworkError) {
    store.setStatus('offline');
    store.setLastError(error.message);
  } else if (error instanceof ApiClientError) {
    store.setStatus('error');
    store.setLastError(error.message);
  } else {
    store.setStatus('error');
    store.setLastError('Unexpected error while syncing');
  }
  await store.refreshCounts();
}

export const syncEngine = {
  async syncNow(
    trigger: 'manual' | 'netinfo' | 'timer' | 'write' | 'login' | 'background',
  ): Promise<void> {
    const auth = useAuthStore.getState();
    if (auth.status !== 'signedIn' || !auth.token) {
      useSyncStore.getState().setInitialSyncDone(true);
      return;
    }
    if (running) return;

    const store = useSyncStore.getState();
    const online = useNetworkStore.getState().isOnline;

    if (!online) {
      store.setStatus('offline');
      store.setInitialSyncDone(true);
      await store.refreshCounts();
      return;
    }

    running = true;
    store.setRunning(true);
    store.setStatus('syncing');
    store.recordAttempt();
    store.setLastError(null);

    try {
      // 1. Push local Task / CheckListItem mutations first so any referenced
      //    tasks exist server-side before escalations or attachment uploads.
      const pending = await outboxRepository.getPending();
      const operations = toOperations(pending);
      if (operations.length > 0) {
        store.setPhase('push');
        const result = await apiClient.push(operations);
        await outboxRepository.applyPushResult(result);
      }

      // 2. Drain escalations through the dedicated endpoint.
      await drainEscalations();

      // 3. Upload queued photo/PDF evidence directly to Azure Blob Storage.
      await uploadService.drainPendingUploads();

      // 4. Pull delta updates from server and apply cleanly to SQLite.
      store.setPhase('pull');
      const lastSyncedAt = await syncStateRepository.getLastSyncedAt();
      const pull = await apiClient.pull(lastSyncedAt);
      await applyPull(pull);
      await syncStateRepository.setLastSyncedAt(pull.serverTimestamp);

      // 5. Hydrate Copilot chat history on login or initial sync (non-fatal).
      if (trigger === 'login' || !lastSyncedAt) {
        await apiClient
          .getChatHistory()
          .then((history) => chatRepository.upsertMany(history))
          .catch(() => {});
      }

      await notifyNewTasks(lastSyncedAt, pull.changes.tasks);

      useSyncStore.getState().setLastSyncedAt(pull.serverTimestamp);
      await useSyncStore.getState().refreshCounts();

      const summary = useSyncStore.getState();
      summary.setStatus(summary.conflictCount > 0 ? 'conflict' : 'synced');
    } catch (error) {
      await handleSyncError(error);
    } finally {
      running = false;
      useSyncStore.getState().setRunning(false);
      useSyncStore.getState().setPhase('none');
      useSyncStore.getState().setInitialSyncDone(true);
    }
  },

  scheduleSync(): void {
    if (scheduledTimer) clearTimeout(scheduledTimer);
    scheduledTimer = setTimeout(() => {
      scheduledTimer = null;
      void syncEngine.syncNow('write');
    }, 600);
  },

  isRunning(): boolean {
    return running;
  },
};
