import { getDb } from '@/db/client';
import type { OutboxEntry, OutboxStatus, SyncPushResult } from '@/types';

interface OutboxRow {
  id: number;
  recordId: string;
  tableName: 'Task' | 'CheckListItem' | 'Escalation';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  clientVersion: number;
  clientTimestamp: string;
  payload: string;
  status: OutboxStatus;
  attempts: number;
  error: string | null;
  serverRecord: string | null;
  createdAt: string;
}

interface EnqueueInput {
  recordId: string;
  table: 'Task' | 'CheckListItem' | 'Escalation';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  clientVersion: number;
  payload: Record<string, unknown>;
}

function mapRow(row: OutboxRow): OutboxEntry {
  return {
    id: row.id,
    recordId: row.recordId,
    table: row.tableName,
    action: row.action,
    clientVersion: row.clientVersion,
    clientTimestamp: row.clientTimestamp,
    payload: row.payload ? (JSON.parse(row.payload) as Record<string, unknown>) : {},
    status: row.status,
    attempts: row.attempts,
    error: row.error,
    serverRecord: row.serverRecord
      ? (JSON.parse(row.serverRecord) as Record<string, unknown>)
      : null,
    createdAt: row.createdAt,
  };
}

async function markRecordSynced(table: 'Task' | 'CheckListItem', recordId: string) {
  const db = await getDb();
  if (table === 'Task') {
    await db.runAsync(
      `UPDATE tasks SET hasLocalChanges = 0 WHERE id = ?
       AND NOT EXISTS (SELECT 1 FROM outbox WHERE recordId = ? AND status != 'DONE')`,
      recordId,
      recordId,
    );
  } else {
    await db.runAsync(
      `UPDATE checklist_items SET hasLocalChanges = 0 WHERE id = ?
       AND NOT EXISTS (SELECT 1 FROM outbox WHERE recordId = ? AND status != 'DONE')`,
      recordId,
      recordId,
    );
  }
}

export const outboxRepository = {
  /**
   * Write-through outbox enqueue. Coalesces multiple offline edits to the same
   * (recordId, table) by merging payloads, preserving CREATE actions, and
   * keeping the original server base version so conflict detection stays accurate.
   */
  async enqueue(input: EnqueueInput): Promise<void> {
    const db = await getDb();
    const now = new Date().toISOString();

    const existing = await db.getFirstAsync<OutboxRow>(
      `SELECT * FROM outbox WHERE recordId = ? AND tableName = ? AND status IN ('PENDING', 'FAILED')`,
      input.recordId,
      input.table,
    );

    if (existing) {
      let existingPayload: Record<string, unknown> = {};
      try {
        existingPayload = existing.payload
          ? (JSON.parse(existing.payload) as Record<string, unknown>)
          : {};
      } catch {
        existingPayload = {};
      }

      const mergedPayload = { ...existingPayload, ...input.payload };
      const nextAction =
        existing.action === 'CREATE' && input.action === 'UPDATE' ? 'CREATE' : input.action;
      const nextClientVersion =
        existing.action === 'CREATE' || existing.action === 'UPDATE'
          ? existing.clientVersion
          : input.clientVersion;

      await db.runAsync(
        `UPDATE outbox
         SET action = ?, clientVersion = ?, clientTimestamp = ?, payload = ?, status = 'PENDING', attempts = 0, error = NULL, serverRecord = NULL
         WHERE id = ?`,
        nextAction,
        nextClientVersion,
        now,
        JSON.stringify(mergedPayload),
        existing.id,
      );
      return;
    }

    await db.runAsync(
      `INSERT INTO outbox (recordId, tableName, action, clientVersion, clientTimestamp, payload, status, attempts, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0, ?)`,
      input.recordId,
      input.table,
      input.action,
      input.clientVersion,
      now,
      JSON.stringify(input.payload),
      now,
    );
  },

  async getPending(): Promise<OutboxEntry[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<OutboxRow>(
      `SELECT * FROM outbox WHERE status = 'PENDING' ORDER BY id ASC`,
    );
    return rows.map(mapRow);
  },

  async getByStatus(status: OutboxStatus): Promise<OutboxEntry[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<OutboxRow>(
      `SELECT * FROM outbox WHERE status = ? ORDER BY id ASC`,
      status,
    );
    return rows.map(mapRow);
  },

  async getDirtyRecordIds(): Promise<Set<string>> {
    const db = await getDb();
    const rows = await db.getAllAsync<{ recordId: string }>(
      `SELECT DISTINCT recordId FROM outbox WHERE status != 'DONE'`,
    );
    return new Set(rows.map((r) => r.recordId));
  },

  async getSummary(): Promise<{ pending: number; conflicts: number; failed: number }> {
    const db = await getDb();
    const row = await db.getFirstAsync<{
      pending: number;
      conflicts: number;
      failed: number;
    }>(
      `SELECT
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'CONFLICT' THEN 1 ELSE 0 END) AS conflicts,
        SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed
       FROM outbox`,
    );
    return {
      pending: row?.pending ?? 0,
      conflicts: row?.conflicts ?? 0,
      failed: row?.failed ?? 0,
    };
  },

  async applyPushResult(result: SyncPushResult): Promise<void> {
    const db = await getDb();
    const SERVER_TABLES = `tableName IN ('Task', 'CheckListItem')`;

    for (const id of result.acceptedIds) {
      await db.runAsync(
        `UPDATE outbox SET status = 'DONE', serverRecord = NULL, error = NULL
         WHERE recordId = ? AND status = 'PENDING' AND ${SERVER_TABLES}`,
        id,
      );
      await markRecordSynced('Task', id);
      await markRecordSynced('CheckListItem', id);
    }

    for (const conflict of result.conflicts) {
      const serverJson = JSON.stringify(conflict.serverRecord ?? {});
      const rows = await db.getAllAsync<OutboxRow>(
        `SELECT * FROM outbox WHERE recordId = ? AND status = 'PENDING' AND ${SERVER_TABLES}`,
        conflict.id,
      );
      for (const row of rows) {
        await db.runAsync(
          `UPDATE outbox SET status = 'CONFLICT', serverRecord = ? WHERE id = ?`,
          serverJson,
          row.id,
        );
        await db.runAsync(
          `INSERT INTO conflicts (recordId, tableName, serverRecord, createdAt) VALUES (?, ?, ?, ?)`,
          row.recordId,
          row.tableName,
          serverJson,
          new Date().toISOString(),
        );
      }
    }

    for (const failure of result.failedIds) {
      await db.runAsync(
        `UPDATE outbox SET status = 'FAILED', error = ? WHERE recordId = ? AND status = 'PENDING' AND ${SERVER_TABLES}`,
        failure.error,
        failure.id,
      );
    }
  },

  async markDone(recordId: string, table: 'Task' | 'CheckListItem' | 'Escalation'): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE outbox SET status = 'DONE', serverRecord = NULL, error = NULL WHERE recordId = ? AND tableName = ?`,
      recordId,
      table,
    );
    if (table === 'Task' || table === 'CheckListItem') {
      await markRecordSynced(table, recordId);
    }
  },

  async markFailed(
    recordId: string,
    table: 'Task' | 'CheckListItem' | 'Escalation',
    error: string,
  ): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE outbox SET status = 'FAILED', error = ?, attempts = attempts + 1 WHERE recordId = ? AND tableName = ? AND status = 'PENDING'`,
      error,
      recordId,
      table,
    );
  },

  async resolveConflict(entry: OutboxEntry, resolution: 'KEEP_MINE' | 'KEEP_SERVER'): Promise<void> {
    const db = await getDb();

    if (resolution === 'KEEP_MINE') {
      const serverVersion =
        (entry.serverRecord?.version as number | undefined) ?? entry.clientVersion;
      await db.runAsync(
        `UPDATE outbox SET status = 'PENDING', clientVersion = ?, serverRecord = NULL, attempts = 0, error = NULL WHERE id = ?`,
        serverVersion,
        entry.id,
      );
      await db.runAsync(`DELETE FROM conflicts WHERE recordId = ?`, entry.recordId);
      return;
    }

    if (entry.serverRecord && (entry.table === 'Task' || entry.table === 'CheckListItem')) {
      const { taskRepository } = await import('./taskRepository');
      if (entry.table === 'Task') {
        await taskRepository.applyServerTask(entry.serverRecord as never);
      } else {
        await taskRepository.applyServerChecklist(entry.serverRecord as never);
      }
    }
    await db.runAsync(
      `UPDATE outbox SET status = 'DONE', serverRecord = NULL, error = NULL WHERE id = ?`,
      entry.id,
    );
    await db.runAsync(`DELETE FROM conflicts WHERE recordId = ?`, entry.recordId);
  },
};

export const syncStateRepository = {
  async getLastSyncedAt(): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM sync_state WHERE key = 'lastSyncedAt'`,
    );
    return row?.value ?? null;
  },
  async setLastSyncedAt(iso: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO sync_state (key, value) VALUES ('lastSyncedAt', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      iso,
    );
  },
  async getLastUserId(): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM sync_state WHERE key = 'lastUserId'`,
    );
    return row?.value ?? null;
  },
  async setLastUserId(userId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO sync_state (key, value) VALUES ('lastUserId', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      userId,
    );
  },
};
