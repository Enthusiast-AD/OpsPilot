import { getDb } from '@/db/client';
import type { ChatRecord } from '@/types';

interface ChatRow {
  id: string;
  question: string;
  answer: string;
  confidence: number;
  createdAt: string;
}

function mapRow(row: ChatRow): ChatRecord {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    confidence: row.confidence,
    createdAt: row.createdAt,
  };
}

export const chatRepository = {
  async add(record: ChatRecord): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO chats (id, question, answer, confidence, createdAt) VALUES (?, ?, ?, ?, ?)`,
      record.id,
      record.question,
      record.answer,
      record.confidence,
      record.createdAt,
    );
  },

  async upsertMany(records: ChatRecord[]): Promise<void> {
    if (records.length === 0) return;
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const record of records) {
        await db.runAsync(
          `INSERT OR IGNORE INTO chats (id, question, answer, confidence, createdAt) VALUES (?, ?, ?, ?, ?)`,
          record.id,
          record.question,
          record.answer,
          record.confidence,
          record.createdAt,
        );
      }
    });
  },

  async getRecent(limit = 50): Promise<ChatRecord[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<ChatRow>(
      `SELECT * FROM chats ORDER BY createdAt DESC LIMIT ?`,
      limit,
    );
    return rows.map(mapRow).reverse();
  },

  async count(): Promise<number> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM chats`);
    return row?.c ?? 0;
  },
};
