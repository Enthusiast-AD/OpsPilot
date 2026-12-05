import {
  type SQLiteDatabase,
  addDatabaseChangeListener,
  openDatabaseAsync,
} from 'expo-sqlite';
import { runMigrations } from './migrations';

export type DbTable =
  | 'tasks'
  | 'checklist_items'
  | 'attachments'
  | 'chats'
  | 'outbox'
  | 'conflicts'
  | 'sync_state';

let dbPromise: Promise<SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openDatabaseAsync('opspilot.db', { enableChangeListener: true }).then(
      async (db) => {
        await db.execAsync('PRAGMA journal_mode = WAL;');
        await db.execAsync('PRAGMA foreign_keys = ON;');
        await runMigrations(db);
        return db;
      },
    );
  }
  return dbPromise;
}

type Listener = (table: DbTable, rowId: number) => void;

const listeners = new Set<Listener>();
let listenerRegistered = false;

function ensureChangeListener() {
  if (listenerRegistered) return;
  listenerRegistered = true;
  addDatabaseChangeListener((event) => {
    const table = event.tableName as DbTable;
    for (const listener of listeners) listener(table, event.rowId);
  });
}

/**
 * Subscribes to local SQLite writes for a set of tables.
 * Components re-render reactively when any listed table changes.
 */
export function subscribeToTables(tables: DbTable[], callback: () => void): () => void {
  ensureChangeListener();
  const listener: Listener = (table) => {
    if (tables.includes(table)) callback();
  };
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Wipes all locally cached operational data from SQLite inside a single
 * transaction. Used on explicit sign-out or when a different operator signs in.
 */
export async function resetLocalDatabase(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM outbox;');
    await db.execAsync('DELETE FROM conflicts;');
    await db.execAsync('DELETE FROM attachments;');
    await db.execAsync('DELETE FROM checklist_items;');
    await db.execAsync('DELETE FROM tasks;');
    await db.execAsync('DELETE FROM chats;');
    await db.execAsync('DELETE FROM sync_state;');
  });
}
