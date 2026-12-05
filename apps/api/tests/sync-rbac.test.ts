import './helpers/testEnv.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { prisma } from '@opspilot/database';
import { SyncService, type SyncActor } from '../src/services/syncService.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const WORKER_A = '22222222-2222-4222-8222-222222222222';
const SUP_A = '33333333-3333-4333-8333-333333333333';
const TASK_1 = '44444444-4444-4444-8444-444444444444';
const ITEM_1 = '55555555-5555-4555-8555-555555555555';
const OTHER_USER = '66666666-6666-4666-8666-666666666666';

const workerActor: SyncActor = { id: WORKER_A, role: 'WORKER', organizationId: ORG_A };
const supervisorActor: SyncActor = { id: SUP_A, role: 'SUPERVISOR', organizationId: ORG_A };

describe('SyncService RBAC, tenant isolation & strict concurrency', () => {
  it('scopes pullUpdates strictly to assigned tasks for WORKER and org-wide for SUPERVISOR', async () => {
    const capturedTaskWheres: Record<string, unknown>[] = [];

    const fakeDb = {
      task: {
        findMany: async (args: { where: Record<string, unknown> }) => {
          capturedTaskWheres.push(args.where);
          return [];
        },
      },
      checkListItem: {
        findMany: async () => [],
      },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(fakeDb),
    } as unknown as typeof prisma;

    await SyncService.pullUpdates(workerActor, null, fakeDb);
    await SyncService.pullUpdates(supervisorActor, null, fakeDb);

    assert.equal(capturedTaskWheres.length, 2);
    assert.equal(capturedTaskWheres[0]?.userId, WORKER_A);
    assert.equal(capturedTaskWheres[0]?.organizationId, ORG_A);
    assert.equal('userId' in (capturedTaskWheres[1] ?? {}), false);
    assert.equal(capturedTaskWheres[1]?.organizationId, ORG_A);
  });

  it('blocks WORKER from creating, deleting, or editing non-status task fields', async () => {
    const now = new Date().toISOString();
    const fakeDb = {} as typeof prisma;

    const res = await SyncService.processPushOperations(
      workerActor,
      [
        {
          id: TASK_1,
          table: 'Task',
          action: 'CREATE',
          clientVersion: 1,
          clientTimestamp: now,
          payload: { title: 'Unauthorized task', description: 'Should be blocked by RBAC' },
        },
        {
          id: TASK_1,
          table: 'Task',
          action: 'DELETE',
          clientVersion: 1,
          clientTimestamp: now,
          payload: {},
        },
        {
          id: TASK_1,
          table: 'Task',
          action: 'UPDATE',
          clientVersion: 1,
          clientTimestamp: now,
          payload: { title: 'Tampered title', status: 'COMPLETED' },
        },
        {
          id: TASK_1,
          table: 'Task',
          action: 'UPDATE',
          clientVersion: 1,
          clientTimestamp: now,
          payload: { status: 'ESCALATED' },
        },
        {
          id: ITEM_1,
          table: 'CheckListItem',
          action: 'UPDATE',
          clientVersion: 1,
          clientTimestamp: now,
          payload: { taskId: TASK_1, content: 'Tampered checklist text', isCompleted: true },
        },
      ],
      fakeDb,
    );

    assert.equal(res.acceptedIds.length, 0);
    assert.equal(res.failedIds.length, 5);
  });

  it('enforces exact clientVersion and worker ownership on WORKER task status update', async () => {
    let capturedWhere: Record<string, unknown> | null = null;
    const fakeDb = {
      task: {
        updateMany: async (args: { where: Record<string, unknown> }) => {
          capturedWhere = args.where;
          return { count: 1 };
        },
      },
    } as unknown as typeof prisma;

    const res = await SyncService.processPushOperations(
      workerActor,
      [
        {
          id: TASK_1,
          table: 'Task',
          action: 'UPDATE',
          clientVersion: 4,
          clientTimestamp: new Date().toISOString(),
          payload: { status: 'COMPLETED' },
        },
      ],
      fakeDb,
    );

    assert.deepEqual(res.acceptedIds, [TASK_1]);
    assert.ok(capturedWhere);
    assert.equal((capturedWhere as Record<string, unknown>).version, 4);
    assert.equal((capturedWhere as Record<string, unknown>).userId, WORKER_A);
    assert.equal((capturedWhere as Record<string, unknown>).organizationId, ORG_A);
    assert.equal((capturedWhere as Record<string, unknown>).isDeleted, false);
  });

  it('rejects cross-tenant assignee on SUPERVISOR task push and reports version conflicts', async () => {
    const fakeDb = {
      user: {
        findFirst: async () => null,
      },
      task: {
        updateMany: async () => ({ count: 0 }),
        findFirst: async () => ({
          id: TASK_1,
          title: 'Existing',
          version: 5,
        }),
      },
    } as unknown as typeof prisma;

    const res = await SyncService.processPushOperations(
      supervisorActor,
      [
        {
          id: TASK_1,
          table: 'Task',
          action: 'UPDATE',
          clientVersion: 2,
          clientTimestamp: new Date().toISOString(),
          payload: { assignedUserId: OTHER_USER },
        },
        {
          id: TASK_1,
          table: 'Task',
          action: 'UPDATE',
          clientVersion: 2,
          clientTimestamp: new Date().toISOString(),
          payload: { status: 'IN_PROGRESS' },
        },
      ],
      fakeDb,
    );

    assert.equal(res.failedIds.length, 1);
    assert.equal(res.conflicts.length, 1);
    assert.equal(res.conflicts[0]?.id, TASK_1);
  });
});
