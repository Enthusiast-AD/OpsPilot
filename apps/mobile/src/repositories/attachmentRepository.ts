import type { SQLiteDatabase } from 'expo-sqlite';
import { getDb } from '@/db/client';
import type { Attachment, LocalAttachment } from '@/types';
import { uuid } from '@/utils/id';

interface AttachmentRow {
  id: string;
  taskId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  localUri: string | null;
  uploadStatus: 'PENDING' | 'UPLOADING' | 'UPLOADED' | 'FAILED';
  isSynced: number;
  createdAt: string;
  updatedAt: string;
}

function mapRow(row: AttachmentRow): LocalAttachment {
  return {
    id: row.id,
    taskId: row.taskId,
    fileName: row.fileName,
    fileType: row.fileType,
    fileSize: row.fileSize,
    fileUrl: row.fileUrl,
    localUri: row.localUri,
    uploadStatus: row.uploadStatus,
    isSynced: Boolean(row.isSynced),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    isPending: row.uploadStatus !== 'UPLOADED',
  };
}

export const attachmentRepository = {
  async addPending(input: {
    taskId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    localUri: string;
  }): Promise<LocalAttachment> {
    const db = await getDb();
    const now = new Date().toISOString();
    const id = uuid();
    await db.runAsync(
      `INSERT INTO attachments (id, taskId, fileName, fileType, fileSize, fileUrl, localUri, uploadStatus, isSynced, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, '', ?, 'PENDING', 0, ?, ?)`,
      id,
      input.taskId,
      input.fileName,
      input.fileType,
      input.fileSize,
      input.localUri,
      now,
      now,
    );
    return (await this.getForTask(input.taskId)).find((a) => a.id === id)!;
  },

  async getForTask(taskId: string): Promise<LocalAttachment[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<AttachmentRow>(
      `SELECT * FROM attachments WHERE taskId = ? ORDER BY createdAt DESC`,
      taskId,
    );
    return rows.map(mapRow);
  },

  async getPendingUploads(): Promise<LocalAttachment[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<AttachmentRow>(
      `SELECT * FROM attachments WHERE uploadStatus IN ('PENDING', 'FAILED') ORDER BY createdAt ASC`,
    );
    return rows.map(mapRow);
  },

  async markUploading(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE attachments SET uploadStatus = 'UPLOADING', updatedAt = ? WHERE id = ?`,
      new Date().toISOString(),
      id,
    );
  },

  async markUploaded(id: string, fileUrl: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE attachments SET uploadStatus = 'UPLOADED', fileUrl = ?, isSynced = 1, updatedAt = ? WHERE id = ?`,
      fileUrl,
      new Date().toISOString(),
      id,
    );
  },

  async reconcileUploaded(localId: string, serverAttachment: Attachment): Promise<void> {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      if (serverAttachment.id !== localId) {
        await db.runAsync(`DELETE FROM attachments WHERE id = ?`, serverAttachment.id);
      }
      await db.runAsync(
        `UPDATE attachments
         SET id = ?, fileUrl = ?, fileSize = ?, uploadStatus = 'UPLOADED', isSynced = 1, updatedAt = ?
         WHERE id = ?`,
        serverAttachment.id,
        serverAttachment.fileUrl,
        serverAttachment.fileSize,
        serverAttachment.updatedAt,
        localId,
      );
    });
  },

  async markFailed(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE attachments SET uploadStatus = 'FAILED', updatedAt = ? WHERE id = ?`,
      new Date().toISOString(),
      id,
    );
  },

  async markPending(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE attachments SET uploadStatus = 'PENDING', updatedAt = ? WHERE id = ?`,
      new Date().toISOString(),
      id,
    );
  },

  async applyServerAttachment(attachment: Attachment): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO attachments (id, taskId, fileName, fileType, fileSize, fileUrl, localUri, uploadStatus, isSynced, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 'UPLOADED', 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         taskId = excluded.taskId,
         fileName = excluded.fileName,
         fileType = excluded.fileType,
         fileSize = excluded.fileSize,
         fileUrl = excluded.fileUrl,
         uploadStatus = 'UPLOADED',
         isSynced = 1,
         createdAt = excluded.createdAt,
         updatedAt = excluded.updatedAt`,
      attachment.id,
      attachment.taskId,
      attachment.fileName,
      attachment.fileType,
      attachment.fileSize,
      attachment.fileUrl,
      attachment.createdAt,
      attachment.updatedAt,
    );
  },

  async remove(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`DELETE FROM attachments WHERE id = ?`, id);
  },
};

export type { SQLiteDatabase };
