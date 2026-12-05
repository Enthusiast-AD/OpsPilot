import crypto from 'node:crypto';
import { authCrypto } from '@opspilot/auth';
import { prisma } from '@opspilot/database';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';

const REFRESH_TOKEN_TTL_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'SUPERVISOR' | 'WORKER';
  organizationId: string;
  tokenVersion: number;
}

function getRefreshExpiryDate(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_TTL_DAYS);
  return expiresAt;
}

export async function issueSessionTokens(
  user: SessionUser,
  userAgent?: string,
): Promise<{ token: string; refreshToken: string }> {
  const token = authCrypto.generateToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    tokenVersion: user.tokenVersion,
  });

  const refreshToken = authCrypto.generateOpaqueToken(48);
  const tokenHash = authCrypto.hashOpaqueToken(refreshToken);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      familyId: crypto.randomUUID(),
      expiresAt: getRefreshExpiryDate(),
      userAgent: userAgent ?? null,
    },
  });

  return { token, refreshToken };
}

export async function rotateRefreshToken(
  rawToken: string,
  userAgent?: string,
  db: typeof prisma = prisma,
): Promise<{ token: string; refreshToken: string; user: SessionUser }> {
  const tokenHash = authCrypto.hashOpaqueToken(rawToken);
  const now = new Date();

  const record = await db.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          organizationId: true,
          isActive: true,
          tokenVersion: true,
        },
      },
    },
  });

  if (!record) {
    throw new ApiError(401, 'Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (record.revokedAt !== null) {
    await db.refreshToken.updateMany({
      where: { familyId: record.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    logger.warn(
      { userId: record.userId, familyId: record.familyId },
      'Refresh token reuse detected; revoked entire token family',
    );
    throw new ApiError(
      401,
      'Refresh token reuse detected. Session revoked.',
      'REFRESH_TOKEN_REUSED',
    );
  }

  if (record.expiresAt < now || !record.user.isActive) {
    await db.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new ApiError(
      401,
      'Refresh token expired or account disabled',
      'REFRESH_TOKEN_EXPIRED',
    );
  }

  const nextRefreshToken = authCrypto.generateOpaqueToken(48);
  const nextTokenHash = authCrypto.hashOpaqueToken(nextRefreshToken);

  const txResult = await db.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: now },
    });

    if (claimed.count === 0) {
      return { reused: true as const };
    }

    await tx.refreshToken.create({
      data: {
        userId: record.userId,
        tokenHash: nextTokenHash,
        familyId: record.familyId,
        expiresAt: getRefreshExpiryDate(),
        userAgent: userAgent ?? null,
      },
    });

    return { reused: false as const };
  });

  if (txResult.reused) {
    await db.refreshToken.updateMany({
      where: { familyId: record.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    logger.warn(
      { userId: record.userId, familyId: record.familyId },
      'Concurrent refresh token replay detected; revoked token family',
    );
    throw new ApiError(
      401,
      'Refresh token reuse detected. Session revoked.',
      'REFRESH_TOKEN_REUSED',
    );
  }

  const token = authCrypto.generateToken({
    userId: record.user.id,
    email: record.user.email,
    role: record.user.role,
    organizationId: record.user.organizationId,
    tokenVersion: record.user.tokenVersion,
  });

  return {
    token,
    refreshToken: nextRefreshToken,
    user: {
      id: record.user.id,
      email: record.user.email,
      name: record.user.name,
      role: record.user.role,
      organizationId: record.user.organizationId,
      tokenVersion: record.user.tokenVersion,
    },
  };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = authCrypto.hashOpaqueToken(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
}
