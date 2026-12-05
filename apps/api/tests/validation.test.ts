import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  acceptInviteSchema,
  confirmUploadSchema,
  inviteWorkerSchema,
  syncPushSchema,
  updateTaskSchema,
} from '@opspilot/validation';

describe('Validation schemas', () => {
  it('caps syncPushSchema batches at 100 operations', () => {
    const baseOp = {
      id: '11111111-1111-4111-8111-111111111111',
      table: 'Task' as const,
      action: 'UPDATE' as const,
      clientVersion: 1,
      clientTimestamp: new Date().toISOString(),
      payload: { status: 'IN_PROGRESS' as const },
    };

    const ok = syncPushSchema.safeParse({ operations: Array.from({ length: 100 }, () => baseOp) });
    assert.equal(ok.success, true);

    const tooMany = syncPushSchema.safeParse({
      operations: Array.from({ length: 101 }, () => baseOp),
    });
    assert.equal(tooMany.success, false);
  });

  it('enforces MIME-specific size limits on confirmUploadSchema', () => {
    const oversizedImage = confirmUploadSchema.safeParse({
      storageKey: 'tenants/a/tasks/b/photo.jpg',
      fileName: 'photo.jpg',
      fileType: 'image/jpeg',
      fileSize: 30 * 1024 * 1024,
    });
    assert.equal(oversizedImage.success, false);

    const validPdf = confirmUploadSchema.safeParse({
      storageKey: 'tenants/a/tasks/b/manual.pdf',
      fileName: 'manual.pdf',
      fileType: 'application/pdf',
      fileSize: 40 * 1024 * 1024,
    });
    assert.equal(validPdf.success, true);
  });

  it('allows explicit null unassignment and rejects unknown keys on updateTaskSchema', () => {
    const unassign = updateTaskSchema.safeParse({ assignedUserId: null, version: 2 });
    assert.equal(unassign.success, true);

    const extraKey = updateTaskSchema.safeParse({ assignedUserId: null, organizationId: 'evil' });
    assert.equal(extraKey.success, false);
  });

  it('normalizes worker invite email and enforces password length on acceptInviteSchema', () => {
    const invite = inviteWorkerSchema.parse({
      email: '  Worker@OpsPilot.IO ',
      name: '  Maya Patel  ',
    });
    assert.equal(invite.email, 'worker@opspilot.io');
    assert.equal(invite.name, 'Maya Patel');

    const weakPassword = acceptInviteSchema.safeParse({
      token: 'a'.repeat(32),
      password: 'short',
    });
    assert.equal(weakPassword.success, false);
  });
});
