import { prisma } from '@opspilot/database';
import type { SyncOperationInput } from '@opspilot/validation';
import type { SyncResult } from '@opspilot/types';
import { logger } from '../config/logger.js';

export interface SyncActor {
  id: string;
  role: 'SUPERVISOR' | 'WORKER';
  organizationId: string;
}

type TaskSyncOp = Extract<SyncOperationInput, { table: 'Task' }>;
type ChecklistSyncOp = Extract<SyncOperationInput, { table: 'CheckListItem' }>;

export class SyncService {
  static async pullUpdates(
    actor: SyncActor,
    lastSyncedAt: string | null,
    db: typeof prisma = prisma,
  ) {
    const cutOffTime = lastSyncedAt ? new Date(lastSyncedAt) : new Date(0);
    const workerScope = actor.role === 'WORKER' ? { userId: actor.id } : {};

    return db.$transaction(async (tx) => {
      const tasks = await tx.task.findMany({
        where: {
          organizationId: actor.organizationId,
          ...workerScope,
          updatedAt: { gt: cutOffTime },
        },
        include: { attachments: true },
      });

      const checklistItems = await tx.checkListItem.findMany({
        where: {
          task: {
            organizationId: actor.organizationId,
            ...workerScope,
          },
          updatedAt: { gt: cutOffTime },
        },
      });

      return {
        changes: { tasks, checklistItems },
        serverTimestamp: new Date().toISOString(),
      };
    });
  }

  static async processPushOperations(
    actor: SyncActor,
    operations: SyncOperationInput[],
    db: typeof prisma = prisma,
  ): Promise<SyncResult> {
    const result: SyncResult = {
      acceptedIds: [],
      conflicts: [],
      failedIds: [],
    };

    for (const op of operations) {
      try {
        switch (op.table) {
          case 'Task':
            await this.processTask(actor, op as TaskSyncOp, result, db);
            break;

          case 'CheckListItem':
            await this.processChecklist(actor, op as ChecklistSyncOp, result, db);
            break;
        }
      } catch (err: unknown) {
        logger.error(
          { err, table: op.table, recordId: op.id, actorId: actor.id },
          'Sync push operation failed',
        );
        result.failedIds.push({ id: op.id, error: 'Operation processing failed' });
      }
    }

    return result;
  }

  private static async verifyOrgUser(
    organizationId: string,
    assignedUserId: string | null | undefined,
    db: typeof prisma,
  ): Promise<boolean> {
    if (!assignedUserId) return true;
    const user = await db.user.findFirst({
      where: { id: assignedUserId, organizationId },
      select: { id: true },
    });
    return user !== null;
  }

  private static async processTask(
    actor: SyncActor,
    op: TaskSyncOp,
    result: SyncResult,
    db: typeof prisma,
  ): Promise<void> {
    if (op.action === 'CREATE') {
      if (actor.role !== 'SUPERVISOR') {
        result.failedIds.push({
          id: op.id,
          error: 'Forbidden: Workers cannot create tasks',
        });
        return;
      }

      const existing = await db.task.findUnique({
        where: { id: op.id },
        select: { organizationId: true },
      });

      if (existing) {
        if (existing.organizationId !== actor.organizationId) {
          result.failedIds.push({
            id: op.id,
            error: 'Record not found or unauthorized cross-tenant attempt',
          });
          return;
        }
        result.acceptedIds.push(op.id);
        return;
      }

      const assigneeValid = await this.verifyOrgUser(
        actor.organizationId,
        op.payload.assignedUserId,
        db,
      );
      if (!assigneeValid) {
        result.failedIds.push({
          id: op.id,
          error: 'Assigned user does not exist in the organization',
        });
        return;
      }

      await db.task.create({
        data: {
          id: op.id,
          title: op.payload.title || 'Untitled',
          description: op.payload.description || '',
          status: op.payload.status || 'PENDING',
          userId: op.payload.assignedUserId ?? null,
          organizationId: actor.organizationId,
          version: 1,
        },
      });
      result.acceptedIds.push(op.id);
      return;
    }

    if (op.action === 'UPDATE') {
      if (actor.role === 'WORKER') {
        if (
          op.payload.title !== undefined ||
          op.payload.description !== undefined ||
          op.payload.assignedUserId !== undefined
        ) {
          result.failedIds.push({
            id: op.id,
            error: 'Forbidden: Workers can only update task status',
          });
          return;
        }
        if (op.payload.status === 'ESCALATED') {
          result.failedIds.push({
            id: op.id,
            error: 'Use the escalate endpoint to escalate a task',
          });
          return;
        }
        if (op.payload.status === undefined) {
          result.failedIds.push({
            id: op.id,
            error: 'No permitted fields to update',
          });
          return;
        }

        const updateBatch = await db.task.updateMany({
          where: {
            id: op.id,
            organizationId: actor.organizationId,
            userId: actor.id,
            isDeleted: false,
            version: op.clientVersion,
          },
          data: {
            status: op.payload.status,
            version: { increment: 1 },
          },
        });

        if (updateBatch.count > 0) {
          result.acceptedIds.push(op.id);
          return;
        }

        await this.detectTaskConflictOrFailure(actor, op.id, result, db);
        return;
      }

      // SUPERVISOR update
      const assigneeValid = await this.verifyOrgUser(
        actor.organizationId,
        op.payload.assignedUserId,
        db,
      );
      if (!assigneeValid) {
        result.failedIds.push({
          id: op.id,
          error: 'Assigned user does not exist in the organization',
        });
        return;
      }

      const updateBatch = await db.task.updateMany({
        where: {
          id: op.id,
          organizationId: actor.organizationId,
          isDeleted: false,
          version: op.clientVersion,
        },
        data: {
          ...(op.payload.title !== undefined && { title: op.payload.title }),
          ...(op.payload.description !== undefined && {
            description: op.payload.description,
          }),
          ...(op.payload.status !== undefined && { status: op.payload.status }),
          ...(op.payload.assignedUserId !== undefined && {
            userId: op.payload.assignedUserId,
          }),
          version: { increment: 1 },
        },
      });

      if (updateBatch.count > 0) {
        result.acceptedIds.push(op.id);
        return;
      }

      await this.detectTaskConflictOrFailure(actor, op.id, result, db);
      return;
    }

    if (op.action === 'DELETE') {
      if (actor.role !== 'SUPERVISOR') {
        result.failedIds.push({
          id: op.id,
          error: 'Forbidden: Workers cannot delete tasks',
        });
        return;
      }

      const deleteBatch = await db.task.updateMany({
        where: {
          id: op.id,
          organizationId: actor.organizationId,
          isDeleted: false,
          version: op.clientVersion,
        },
        data: { isDeleted: true, version: { increment: 1 } },
      });

      if (deleteBatch.count > 0) {
        result.acceptedIds.push(op.id);
        return;
      }

      await this.detectTaskConflictOrFailure(actor, op.id, result, db);
    }
  }

  private static async processChecklist(
    actor: SyncActor,
    op: ChecklistSyncOp,
    result: SyncResult,
    db: typeof prisma,
  ): Promise<void> {
    if (op.action === 'CREATE') {
      if (actor.role !== 'SUPERVISOR') {
        result.failedIds.push({
          id: op.id,
          error: 'Forbidden: Workers cannot create checklist items',
        });
        return;
      }

      const existing = await db.checkListItem.findUnique({
        where: { id: op.id },
        include: { task: { select: { organizationId: true } } },
      });

      if (existing) {
        if (existing.task.organizationId !== actor.organizationId) {
          result.failedIds.push({
            id: op.id,
            error: 'Target checklist not found or unauthorized',
          });
          return;
        }
        result.acceptedIds.push(op.id);
        return;
      }

      const parentTask = await db.task.findFirst({
        where: {
          id: op.payload.taskId,
          organizationId: actor.organizationId,
          isDeleted: false,
        },
        select: { id: true },
      });

      if (!parentTask) {
        result.failedIds.push({
          id: op.id,
          error: 'Parent task not found or unauthorized cross-tenant attempt',
        });
        return;
      }

      await db.$transaction([
        db.checkListItem.create({
          data: {
            id: op.id,
            taskId: op.payload.taskId,
            content: op.payload.content || '',
            isCompleted: op.payload.isCompleted || false,
            version: 1,
          },
        }),
        db.task.update({
          where: { id: op.payload.taskId },
          data: { version: { increment: 1 } },
        }),
      ]);
      result.acceptedIds.push(op.id);
      return;
    }

    if (op.action === 'DELETE') {
      if (actor.role !== 'SUPERVISOR') {
        result.failedIds.push({
          id: op.id,
          error: 'Forbidden: Workers cannot delete checklist items',
        });
        return;
      }

      const deletedCount = await db.$transaction(async (tx) => {
        const updated = await tx.checkListItem.updateMany({
          where: {
            id: op.id,
            isDeleted: false,
            version: op.clientVersion,
            task: {
              organizationId: actor.organizationId,
              isDeleted: false,
            },
          },
          data: {
            isDeleted: true,
            version: { increment: 1 },
          },
        });

        if (updated.count === 0) return 0;

        await tx.task.updateMany({
          where: {
            organizationId: actor.organizationId,
            checkListItems: { some: { id: op.id } },
          },
          data: { version: { increment: 1 } },
        });
        return updated.count;
      });

      if (deletedCount > 0) {
        result.acceptedIds.push(op.id);
        return;
      }

      await this.detectChecklistConflictOrFailure(actor, op.id, result, db);
      return;
    }

    // UPDATE
    if (actor.role === 'WORKER') {
      if (op.payload.content !== undefined) {
        result.failedIds.push({
          id: op.id,
          error: 'Forbidden: Workers can only toggle checklist completion',
        });
        return;
      }
      if (op.payload.isCompleted === undefined) {
        result.failedIds.push({
          id: op.id,
          error: 'No permitted fields to update',
        });
        return;
      }
    } else if (
      op.payload.content === undefined &&
      op.payload.isCompleted === undefined
    ) {
      result.failedIds.push({
        id: op.id,
        error: 'No fields to update',
      });
      return;
    }

    const updatedCount = await db.$transaction(async (tx) => {
      const updated = await tx.checkListItem.updateMany({
        where: {
          id: op.id,
          isDeleted: false,
          version: op.clientVersion,
          task: {
            organizationId: actor.organizationId,
            isDeleted: false,
            ...(actor.role === 'WORKER' ? { userId: actor.id } : {}),
          },
        },
        data: {
          ...(actor.role === 'SUPERVISOR' &&
            op.payload.content !== undefined && { content: op.payload.content }),
          ...(op.payload.isCompleted !== undefined && {
            isCompleted: op.payload.isCompleted,
          }),
          version: { increment: 1 },
        },
      });

      if (updated.count === 0) return 0;

      await tx.task.updateMany({
        where: {
          organizationId: actor.organizationId,
          checkListItems: { some: { id: op.id } },
        },
        data: { version: { increment: 1 } },
      });
      return updated.count;
    });

    if (updatedCount > 0) {
      result.acceptedIds.push(op.id);
      return;
    }

    await this.detectChecklistConflictOrFailure(actor, op.id, result, db);
  }

  private static async detectTaskConflictOrFailure(
    actor: SyncActor,
    id: string,
    result: SyncResult,
    db: typeof prisma,
  ): Promise<void> {
    const currentRecord = await db.task.findFirst({
      where: {
        id,
        organizationId: actor.organizationId,
        isDeleted: false,
        ...(actor.role === 'WORKER' ? { userId: actor.id } : {}),
      },
    });

    if (!currentRecord) {
      result.failedIds.push({
        id,
        error: 'Record not found or unauthorized cross-tenant attempt',
      });
    } else {
      result.conflicts.push({
        id,
        table: 'Task',
        serverRecord: currentRecord,
      });
    }
  }

  private static async detectChecklistConflictOrFailure(
    actor: SyncActor,
    id: string,
    result: SyncResult,
    db: typeof prisma,
  ): Promise<void> {
    const currentRecord = await db.checkListItem.findFirst({
      where: {
        id,
        isDeleted: false,
        task: {
          organizationId: actor.organizationId,
          isDeleted: false,
          ...(actor.role === 'WORKER' ? { userId: actor.id } : {}),
        },
      },
    });

    if (!currentRecord) {
      result.failedIds.push({
        id,
        error: 'Target checklist not found or unauthorized',
      });
    } else {
      result.conflicts.push({
        id,
        table: 'CheckListItem',
        serverRecord: currentRecord,
      });
    }
  }
}
