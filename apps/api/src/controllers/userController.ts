import type { Request, Response } from 'express';
import { authCrypto } from '@opspilot/auth';
import { prisma } from '@opspilot/database';
import {
  inviteWorkerSchema,
  paginationQuerySchema,
  workerIdParamSchema,
} from '@opspilot/validation';
import { env } from '../config/env.js';
import { emailSender } from '../services/emailService.js';
import { revokeAllUserSessions } from '../services/sessionService.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const INVITE_TTL_HOURS = 48;

export const handleGetWorkers = asyncHandler(async (req: Request, res: Response) => {
  const organizationId = req.user!.organizationId;
  const { limit, offset } = paginationQuerySchema.parse(req.query);

  const workers = await prisma.user.findMany({
    where: {
      organizationId,
      role: 'WORKER',
    },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: limit,
    skip: offset,
  });

  return res.status(200).json(new ApiResponse(200, 'Workers retrieved successfully', { workers }));
});

export const handleInviteWorker = asyncHandler(async (req: Request, res: Response) => {
  const { email, name } = inviteWorkerSchema.parse(req.body);
  const { organizationId, id: invitedById } = req.user!;

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new ApiError(409, 'A user with this email already exists', 'USER_ALREADY_EXISTS');
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  });

  if (!org) {
    throw new ApiError(404, 'Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  const rawToken = authCrypto.generateOpaqueToken(48);
  const tokenHash = authCrypto.hashOpaqueToken(rawToken);
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + INVITE_TTL_HOURS);

  const invite = await prisma.$transaction(async (tx) => {
    await tx.inviteToken.deleteMany({
      where: {
        organizationId,
        email,
        usedAt: null,
      },
    });

    return tx.inviteToken.create({
      data: {
        organizationId,
        invitedById,
        email,
        name,
        role: 'WORKER',
        tokenHash,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  });

  const inviteUrl = `${env.APP_WEB_URL.replace(/\/+$/, '')}/accept-invite?token=${encodeURIComponent(rawToken)}`;

  await emailSender.sendWorkerInvite({
    toEmail: invite.email,
    toName: invite.name,
    organizationName: org.name,
    inviteUrl,
    expiresAt: invite.expiresAt,
  });

  return res.status(201).json(
    new ApiResponse(201, 'Worker invitation created', {
      invite,
      inviteUrl,
    }),
  );
});

export const handleListInvites = asyncHandler(async (req: Request, res: Response) => {
  const organizationId = req.user!.organizationId;
  const { limit, offset } = paginationQuerySchema.parse(req.query);

  const invites = await prisma.inviteToken.findMany({
    where: {
      organizationId,
      usedAt: null,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      expiresAt: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: limit,
    skip: offset,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, 'Pending invites retrieved successfully', { invites }));
});

export const handleRevokeInvite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = workerIdParamSchema.parse(req.params);
  const organizationId = req.user!.organizationId;

  const deleted = await prisma.inviteToken.deleteMany({
    where: {
      id,
      organizationId,
      usedAt: null,
    },
  });

  if (deleted.count === 0) {
    throw new ApiError(404, 'Pending invite not found', 'INVITE_NOT_FOUND');
  }

  return res.status(200).json(new ApiResponse(200, 'Invite revoked successfully', null));
});

export const handleDeactivateWorker = asyncHandler(async (req: Request, res: Response) => {
  const { id } = workerIdParamSchema.parse(req.params);
  const organizationId = req.user!.organizationId;

  const worker = await prisma.user.findFirst({
    where: {
      id,
      organizationId,
      role: 'WORKER',
    },
    select: { id: true, isActive: true },
  });

  if (!worker) {
    throw new ApiError(404, 'Worker not found in organization', 'WORKER_NOT_FOUND');
  }

  if (worker.isActive) {
    await prisma.user.update({
      where: { id: worker.id },
      data: { isActive: false },
    });
  }

  await revokeAllUserSessions(worker.id);

  return res
    .status(200)
    .json(new ApiResponse(200, 'Worker deactivated and sessions revoked', null));
});
