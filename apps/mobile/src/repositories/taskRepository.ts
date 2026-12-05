import type { SQLiteDatabase } from 'expo-sqlite';
import { getDb } from '@/db/client';
import type {
  ChecklistItem,
  LocalChecklistItem,
  LocalTask,
  Task,
  TaskStatus,
} from '@/types';
import { outboxRepository } from './outboxRepository';
import { uuid } from '@/utils/id';

interface TaskRow {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  organizationId: string;
  userId: string | null;
  version: number;
  isDeleted: number;
  createdAt: string;
  updatedAt: string;
  hasLocalChanges: number;
}

interface ChecklistRow {
  id: string;
  taskId: string;
  content: string;
  isCompleted: number;
  version: number;
  isDeleted: number;
  createdAt: string;
  updatedAt: string;
  hasLocalChanges: number;
}

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    organizationId: row.organizationId,
    userId: row.userId,
    version: row.version,
    isDeleted: Boolean(row.isDeleted),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapChecklist(row: ChecklistRow): ChecklistItem {
  return {
    id: row.id,
    taskId: row.taskId,
    content: row.content,
    isCompleted: Boolean(row.isCompleted),
    version: row.version,
    isDeleted: Boolean(row.isDeleted),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface TaskFilters {
  statuses?: TaskStatus[];
  search?: string;
}

export interface CreateLocalTaskInput {
  title: string;
  description: string;
  checkListItems: { id?: string; content: string }[];
}

async function loadRelations(db: SQLiteDatabase, taskIds: string[]) {
  if (taskIds.length === 0) return { checklist: new Map<string, LocalChecklistItem[]>(), };
  const placeholders = taskIds.map(() => '?').join(',');
  const checklistRows = await db.getAllAsync<ChecklistRow>(
    `SELECT * FROM checklist_items WHERE taskId IN (${placeholders}) AND isDeleted = 0 ORDER BY createdAt ASC`,
    taskIds,
  );
  const checklistByTask = new Map<string, LocalChecklistItem[]>();
  for (const row of checklistRows) {
    const list = checklistByTask.get(row.taskId) ?? [];
    list.push({ ...mapChecklist(row), hasLocalChanges: Boolean(row.hasLocalChanges) });
    checklistByTask.set(row.taskId, list);
  }
  return { checklist: checklistByTask };
}

export const taskRepository = {
  async getTasks(filters: TaskFilters = {}): Promise<LocalTask[]> {
    const db = await getDb();
    const where: string[] = ['isDeleted = 0'];
    const params: (string | number)[] = [];

    if (filters.statuses && filters.statuses.length > 0) {
      where.push(`status IN (${filters.statuses.map(() => '?').join(',')})`);
      params.push(...filters.statuses);
    }
    if (filters.search) {
      const q = `%${filters.search.toLowerCase()}%`;
      where.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ?)');
      params.push(q, q);
    }

    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks WHERE ${where.join(' AND ')} ORDER BY updatedAt DESC`,
      params,
    );

    const { checklist } = await loadRelations(db, rows.map((r) => r.id));

    return rows.map((row) => {
      const task = mapTask(row);
      return {
        ...task,
        checkListItems: checklist.get(row.id) ?? [],
        attachments: [],
        hasLocalChanges: Boolean(row.hasLocalChanges),
      };
    });
  },

  async getTask(id: string): Promise<LocalTask | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<TaskRow>(
      'SELECT * FROM tasks WHERE id = ? AND isDeleted = 0',
      id,
    );
    if (!row) return null;

    const { checklist } = await loadRelations(db, [id]);
    const { attachmentRepository } = await import('./attachmentRepository');
    const attachments = await attachmentRepository.getForTask(id);

    return {
      ...mapTask(row),
      checkListItems: checklist.get(id) ?? [],
      attachments,
      hasLocalChanges: Boolean(row.hasLocalChanges),
    };
  },

  async createLocalTask(input: CreateLocalTaskInput): Promise<LocalTask> {
    const db = await getDb();
    const now = new Date().toISOString();
    const taskId = uuid();

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO tasks (id, title, description, status, organizationId, userId, version, isDeleted, createdAt, updatedAt, hasLocalChanges)
         VALUES (?, ?, ?, 'PENDING', '', NULL, 1, 0, ?, ?, 1)`,
        taskId,
        input.title,
        input.description,
        now,
        now,
      );
      const itemIds: { id: string; content: string }[] = [];
      for (const item of input.checkListItems) {
        const itemId = item.id ?? uuid();
        itemIds.push({ id: itemId, content: item.content });
        await db.runAsync(
          `INSERT INTO checklist_items (id, taskId, content, isCompleted, version, isDeleted, createdAt, updatedAt, hasLocalChanges)
           VALUES (?, ?, ?, 0, 1, 0, ?, ?, 1)`,
          itemId,
          taskId,
          item.content,
          now,
          now,
        );
      }

      await outboxRepository.enqueue({
        recordId: taskId,
        table: 'Task',
        action: 'CREATE',
        clientVersion: 1,
        payload: {
          title: input.title,
          description: input.description,
          assignedUserId: null,
        },
      });

      // Enqueue child checklist creates AFTER the task create so the server
      // sees the parent task exist before validating the children.
      for (const item of itemIds) {
        await outboxRepository.enqueue({
          recordId: item.id,
          table: 'CheckListItem',
          action: 'CREATE',
          clientVersion: 1,
          payload: { taskId, content: item.content },
        });
      }
    });

    return (await this.getTask(taskId))!;
  },

  async setStatus(taskId: string, status: TaskStatus): Promise<void> {
    const db = await getDb();
    const now = new Date().toISOString();
    const row = await db.getFirstAsync<TaskRow>(
      'SELECT * FROM tasks WHERE id = ?',
      taskId,
    );
    if (!row) return;

    await db.runAsync(
      `UPDATE tasks SET status = ?, updatedAt = ?, hasLocalChanges = 1 WHERE id = ?`,
      status,
      now,
      taskId,
    );

    await outboxRepository.enqueue({
      recordId: taskId,
      table: 'Task',
      action: 'UPDATE',
      clientVersion: row.version,
      payload: { status },
    });
  },

  async escalate(
    taskId: string,
    input: { reason?: string; aiChatId?: string },
  ): Promise<void> {
    const db = await getDb();
    const now = new Date().toISOString();
    const row = await db.getFirstAsync<TaskRow>('SELECT * FROM tasks WHERE id = ?', taskId);
    if (!row) throw new Error('Task not found');

    await db.runAsync(
      `UPDATE tasks SET status = 'ESCALATED', updatedAt = ?, hasLocalChanges = 1 WHERE id = ?`,
      now,
      taskId,
    );

    await outboxRepository.enqueue({
      recordId: taskId,
      table: 'Escalation',
      action: 'CREATE',
      clientVersion: row.version,
      payload: {
        reason: input.reason ?? null,
        aiChatId: input.aiChatId && input.aiChatId.length > 0 ? input.aiChatId : null,
      },
    });
  },

  async toggleChecklistItem(taskId: string, itemId: string): Promise<ChecklistItem> {
    const db = await getDb();
    const now = new Date().toISOString();

    const row = await db.getFirstAsync<ChecklistRow>(
      'SELECT * FROM checklist_items WHERE id = ? AND isDeleted = 0',
      itemId,
    );
    if (!row) throw new Error('Checklist item not found');

    const nextCompleted = !Boolean(row.isCompleted);

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `UPDATE checklist_items SET isCompleted = ?, updatedAt = ?, hasLocalChanges = 1 WHERE id = ?`,
        nextCompleted ? 1 : 0,
        now,
        itemId,
      );
      await db.runAsync(
        `UPDATE tasks SET updatedAt = ? WHERE id = ?`,
        now,
        taskId,
      );
    });

    await outboxRepository.enqueue({
      recordId: itemId,
      table: 'CheckListItem',
      action: 'UPDATE',
      clientVersion: row.version,
      payload: { taskId, isCompleted: nextCompleted },
    });

    return { ...mapChecklist(row), isCompleted: nextCompleted };
  },

  async applyServerTask(task: Task): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO tasks (id, title, description, status, organizationId, userId, version, isDeleted, createdAt, updatedAt, hasLocalChanges)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         status = excluded.status,
         organizationId = excluded.organizationId,
         userId = excluded.userId,
         version = excluded.version,
         isDeleted = excluded.isDeleted,
         createdAt = excluded.createdAt,
         updatedAt = excluded.updatedAt,
         hasLocalChanges = 0`,
      task.id,
      task.title,
      task.description,
      task.status,
      task.organizationId,
      task.userId,
      task.version,
      task.isDeleted ? 1 : 0,
      task.createdAt,
      task.updatedAt,
    );
  },

  async applyServerChecklist(item: ChecklistItem): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO checklist_items (id, taskId, content, isCompleted, version, isDeleted, createdAt, updatedAt, hasLocalChanges)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET
         taskId = excluded.taskId,
         content = excluded.content,
         isCompleted = excluded.isCompleted,
         version = excluded.version,
         isDeleted = excluded.isDeleted,
         createdAt = excluded.createdAt,
         updatedAt = excluded.updatedAt,
         hasLocalChanges = 0`,
      item.id,
      item.taskId,
      item.content,
      item.isCompleted ? 1 : 0,
      item.version,
      item.isDeleted ? 1 : 0,
      item.createdAt,
      item.updatedAt,
    );
  },

  async markSynced(recordId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      'UPDATE tasks SET hasLocalChanges = 0 WHERE id = ? AND NOT EXISTS (SELECT 1 FROM outbox WHERE recordId = ? AND status != "DONE")',
      recordId,
      recordId,
    );
  },
};
