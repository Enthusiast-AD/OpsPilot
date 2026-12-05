import './helpers/testEnv.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { afterEach, describe, it } from 'node:test';
import { authCrypto } from '@opspilot/auth';

const ORIGINAL_SECRET = process.env.JWT_SECRET;
const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

afterEach(() => {
  process.env.JWT_SECRET = ORIGINAL_SECRET;
  process.env.NODE_ENV = ORIGINAL_NODE_ENV;
});

function signLegacyHs256(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

describe('authCrypto JWT & opaque token security', () => {
  it('signs and verifies HS256 payload including tokenVersion', () => {
    const token = authCrypto.generateToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'sup@opspilot.test',
      role: 'SUPERVISOR',
      organizationId: '22222222-2222-4222-8222-222222222222',
      tokenVersion: 3,
    });

    const decoded = authCrypto.verifyToken(token);
    assert.ok(decoded);
    assert.equal(decoded.userId, '11111111-1111-4111-8111-111111111111');
    assert.equal(decoded.role, 'SUPERVISOR');
    assert.equal(decoded.tokenVersion, 3);
  });

  it('throws when JWT_SECRET is missing or too short', () => {
    delete process.env.JWT_SECRET;
    assert.throws(() =>
      authCrypto.generateToken({
        userId: 'u1',
        email: 'a@b.com',
        role: 'WORKER',
        organizationId: 'o1',
        tokenVersion: 0,
      }),
    );

    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'short_20_char_secret';
    assert.throws(() =>
      authCrypto.generateToken({
        userId: 'u1',
        email: 'a@b.com',
        role: 'WORKER',
        organizationId: 'o1',
        tokenVersion: 0,
      }),
    );
  });

  it('rejects tampered signatures, alg=none tokens, and missing tokenVersion', () => {
    const valid = authCrypto.generateToken({
      userId: 'u1',
      email: 'a@b.com',
      role: 'WORKER',
      organizationId: 'o1',
      tokenVersion: 0,
    });

    const parts = valid.split('.');
    const tampered = `${parts[0]}.${parts[1]}.invalidsignature`;
    assert.equal(authCrypto.verifyToken(tampered), null);

    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(
      JSON.stringify({
        userId: 'u1',
        email: 'a@b.com',
        role: 'SUPERVISOR',
        organizationId: 'o1',
        tokenVersion: 0,
      }),
    ).toString('base64url');
    assert.equal(authCrypto.verifyToken(`${header}.${body}.`), null);

    const legacySigned = signLegacyHs256(
      { userId: 'u1', email: 'a@b.com', role: 'SUPERVISOR', organizationId: 'o1' },
      process.env.JWT_SECRET!,
    );
    assert.equal(authCrypto.verifyToken(legacySigned), null);
  });

  it('generates distinct opaque tokens and deterministic 64-char SHA-256 hashes', () => {
    const t1 = authCrypto.generateOpaqueToken();
    const t2 = authCrypto.generateOpaqueToken();
    assert.notEqual(t1, t2);
    assert.ok(t1.length >= 40);

    const h1 = authCrypto.hashOpaqueToken(t1);
    const h2 = authCrypto.hashOpaqueToken(t1);
    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, t1);
  });
});
