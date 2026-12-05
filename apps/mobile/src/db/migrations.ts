import type { SQLiteDatabase } from 'expo-sqlite';

const SCHEMA_VERSION = 1;

const DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PENDING',
    organizationId TEXT NOT NULL,
    userId TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    isDeleted INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    hasLocalChanges INTEGER NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_updated ON tasks(updatedAt);`,
  `CREATE TABLE IF NOT EXISTS checklist_items (
    id TEXT PRIMARY KEY NOT NULL,
    taskId TEXT NOT NULL,
    content TEXT NOT NULL,
    isCompleted INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    isDeleted INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    hasLocalChanges INTEGER NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS idx_checklist_task ON checklist_items(taskId);`,
  `CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY NOT NULL,
    taskId TEXT NOT NULL,
    fileName TEXT NOT NULL,
    fileType TEXT NOT NULL,
    fileSize INTEGER NOT NULL DEFAULT 0,
    fileUrl TEXT NOT NULL DEFAULT '',
    localUri TEXT,
    uploadStatus TEXT NOT NULL DEFAULT 'PENDING',
    isSynced INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_attachments_task ON attachments(taskId);`,
  `CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_chats_created ON chats(createdAt);`,
  `CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recordId TEXT NOT NULL,
    tableName TEXT NOT NULL,
    action TEXT NOT NULL,
    clientVersion INTEGER NOT NULL,
    clientTimestamp TEXT NOT NULL,
    payload TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'PENDING',
    attempts INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    serverRecord TEXT,
    createdAt TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_outbox_status ON outbox(status);`,
  `CREATE INDEX IF NOT EXISTS idx_outbox_record ON outbox(recordId);`,
  `CREATE TABLE IF NOT EXISTS conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recordId TEXT NOT NULL,
    tableName TEXT NOT NULL,
    serverRecord TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS sync_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );`,
];

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const statement of DDL) {
      await db.execAsync(statement);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  });
}
