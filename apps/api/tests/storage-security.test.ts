import './helpers/testEnv.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { verifyAndRecordAttachment } from '../src/services/attachmentService.js';
import { verifyAndIngestDocument } from '../src/services/documentService.js';
import { ApiError } from '../src/utils/ApiError.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
const TASK_1 = '33333333-3333-4333-8333-333333333333';
const TASK_2 = '44444444-4444-4444-8444-444444444444';

describe('Azure Blob storageKey tenant & traversal isolation', () => {
  it('blocks cross-tenant and cross-task storageKey on attachment confirm', async () => {
    await assert.rejects(
      () =>
        verifyAndRecordAttachment(
          ORG_B,
          TASK_1,
          `tenants/${ORG_A}/tasks/${TASK_1}/2026/12/file.jpg`,
          'photo.jpg',
          'image/jpeg',
          1024,
        ),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 403 && err.code === 'INVALID_STORAGE_KEY',
    );

    await assert.rejects(
      () =>
        verifyAndRecordAttachment(
          ORG_A,
          TASK_1,
          `tenants/${ORG_A}/tasks/${TASK_2}/2026/12/file.jpg`,
          'photo.jpg',
          'image/jpeg',
          1024,
        ),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 403 && err.code === 'INVALID_STORAGE_KEY',
    );
  });

  it('blocks path traversal and cross-tenant storageKey on document ingest', async () => {
    await assert.rejects(
      () =>
        verifyAndIngestDocument(
          ORG_B,
          `tenants/${ORG_A}/knowledge/secret-manual.pdf`,
          'Stolen Manual',
          'application/pdf',
        ),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 403 && err.code === 'INVALID_STORAGE_KEY',
    );

    await assert.rejects(
      () =>
        verifyAndIngestDocument(
          ORG_A,
          `tenants/${ORG_A}/knowledge/../../other/secret.pdf`,
          'Traversal Manual',
          'application/pdf',
        ),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 403 && err.code === 'INVALID_STORAGE_KEY',
    );
  });
});
