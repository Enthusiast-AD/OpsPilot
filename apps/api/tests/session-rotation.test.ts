import './helpers/testEnv.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { authCrypto } from '@opspilot/auth';
import type { prisma } from '@opspilot/database';
import { rotateRefreshToken } from '../src/services/sessionService.js';
import { ApiError } from '../src/utils/ApiError.js';

describe('Refresh token rotation & reuse detection', () => {
  it('rotates a valid refresh token and issues a new token in the same family', async () => {
    const rawToken = authCrypto.generateOpaqueToken();
    let createdHash = '';
    let createdFamilyId = '';

    const fakeDb = {
      refreshToken: {
        findUnique: async () => ({
          id: 'rt-1',
          userId: 'user-1',
          tokenHash: authCrypto.hashOpaqueToken(rawToken),
          familyId: 'fam-1',
          expiresAt: new Date(Date.now() + 60_000),
          revokedAt: null,
          user: {
            id: 'user-1',
            email: 'sup@opspilot.test',
            name: 'Supervisor',
            role: 'SUPERVISOR' as const,
            organizationId: 'org-1',
            isActive: true,
            tokenVersion: 2,
          },
        }),
        updateMany: async () => ({ count: 1 }),
      },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          refreshToken: {
            updateMany: async () => ({ count: 1 }),
            create: async (args: { data: { tokenHash: string; familyId: string } }) => {
              createdHash = args.data.tokenHash;
              createdFamilyId = args.data.familyId;
              return { id: 'rt-2' };
            },
          },
        }),
    } as unknown as typeof prisma;

    const rotated = await rotateRefreshToken(rawToken, 'TestAgent/1.0', fakeDb);
    assert.ok(rotated.token.length > 20);
    assert.notEqual(rotated.refreshToken, rawToken);
    assert.equal(createdFamilyId, 'fam-1');
    assert.equal(createdHash, authCrypto.hashOpaqueToken(rotated.refreshToken));
    assert.equal(rotated.user.id, 'user-1');
  });

  it('revokes entire token family when a revoked refresh token is replayed', async () => {
    const rawToken = authCrypto.generateOpaqueToken();
    let revokedFamilyWhere: unknown = null;

    const fakeDb = {
      refreshToken: {
        findUnique: async () => ({
          id: 'rt-old',
          userId: 'user-1',
          tokenHash: authCrypto.hashOpaqueToken(rawToken),
          familyId: 'fam-compromised',
          expiresAt: new Date(Date.now() + 60_000),
          revokedAt: new Date(Date.now() - 5_000),
          user: {
            id: 'user-1',
            email: 'worker@opspilot.test',
            name: 'Worker',
            role: 'WORKER' as const,
            organizationId: 'org-1',
            isActive: true,
            tokenVersion: 0,
          },
        }),
        updateMany: async (args: { where: unknown }) => {
          revokedFamilyWhere = args.where;
          return { count: 2 };
        },
      },
    } as unknown as typeof prisma;

    await assert.rejects(
      () => rotateRefreshToken(rawToken, undefined, fakeDb),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 401 && err.code === 'REFRESH_TOKEN_REUSED',
    );

    assert.deepEqual(revokedFamilyWhere, {
      familyId: 'fam-compromised',
      revokedAt: null,
    });
  });

  it('rejects refresh tokens for deactivated accounts', async () => {
    const rawToken = authCrypto.generateOpaqueToken();

    const fakeDb = {
      refreshToken: {
        findUnique: async () => ({
          id: 'rt-disabled',
          userId: 'user-disabled',
          tokenHash: authCrypto.hashOpaqueToken(rawToken),
          familyId: 'fam-2',
          expiresAt: new Date(Date.now() + 60_000),
          revokedAt: null,
          user: {
            id: 'user-disabled',
            email: 'disabled@opspilot.test',
            name: 'Disabled Worker',
            role: 'WORKER' as const,
            organizationId: 'org-1',
            isActive: false,
            tokenVersion: 1,
          },
        }),
        updateMany: async () => ({ count: 1 }),
      },
    } as unknown as typeof prisma;

    await assert.rejects(
      () => rotateRefreshToken(rawToken, undefined, fakeDb),
      (err: unknown) =>
        err instanceof ApiError && err.statusCode === 401 && err.code === 'REFRESH_TOKEN_EXPIRED',
    );
  });
});
