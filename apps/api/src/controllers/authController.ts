import type { Request, Response } from 'express';
import { prisma } from '@opspilot/database';
import { authCrypto } from '@opspilot/auth';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  signUpSchema,
  loginSchema,
  refreshTokenSchema,
  logoutSchema,
  acceptInviteSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '@opspilot/validation';
import {
  issueSessionTokens,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserSessions,
} from '../services/sessionService.js';
import { emailSender } from '../services/emailService.js';
import { env } from '../config/env.js';

// Pre-computed bcrypt hash used when a user email is not found so login
// response timing stays uniform and resists user-enumeration probes.
const DUMMY_PASSWORD_HASH =
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const PASSWORD_RESET_TTL_MINUTES = 60;

export const handleSignUp = asyncHandler(async (req: Request, res: Response) => {
  const { email, password, organizationName, name } = signUpSchema.parse(req.body);

  const hashedPassword = await authCrypto.hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const newOrganization = await tx.organization.create({
      data: {
        name: organizationName,
      },
    });

    const newUser = await tx.user.create({
      data: {
        email,
        password: hashedPassword,
        role: 'SUPERVISOR',
        name,
        organizationId: newOrganization.id,
      },
      select: {
        id: true,
        email: true,
        role: true,
        name: true,
        organizationId: true,
        tokenVersion: true,
      },
    });

    return { user: newUser, organization: newOrganization };
  });

  const { token, refreshToken } = await issueSessionTokens(
    result.user,
    req.get('user-agent'),
  );

  return res.status(201).json(
    new ApiResponse(201, 'User created successfully', {
      token,
      refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        name: result.user.name,
        organizationId: result.user.organizationId,
      },
    }),
  );
});

export const handleLogin = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    await authCrypto.comparePassword(password, DUMMY_PASSWORD_HASH);
    throw new ApiError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await authCrypto.comparePassword(password, user.password);

  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account has been deactivated', 'ACCOUNT_DISABLED');
  }

  const { token, refreshToken } = await issueSessionTokens(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organizationId: user.organizationId,
      tokenVersion: user.tokenVersion,
    },
    req.get('user-agent'),
  );

  return res.status(200).json(
    new ApiResponse(200, 'Login successful', {
      token,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        organizationId: user.organizationId,
      },
    }),
  );
});

export const handleRefresh = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = refreshTokenSchema.parse(req.body);
  const rotated = await rotateRefreshToken(refreshToken, req.get('user-agent'));

  return res.status(200).json(
    new ApiResponse(200, 'Session refreshed', {
      token: rotated.token,
      refreshToken: rotated.refreshToken,
      user: {
        id: rotated.user.id,
        email: rotated.user.email,
        role: rotated.user.role,
        name: rotated.user.name,
        organizationId: rotated.user.organizationId,
      },
    }),
  );
});

export const handleLogout = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = logoutSchema.parse(req.body ?? {});

  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }

  return res.status(200).json(new ApiResponse(200, 'Logged out successfully', null));
});

export const handleLogoutAll = asyncHandler(async (req: Request, res: Response) => {
  await revokeAllUserSessions(req.user!.id);

  return res
    .status(200)
    .json(new ApiResponse(200, 'All active sessions revoked', null));
});

export const handleGetMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      organizationId: true,
      organization: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!user) {
    throw new ApiError(401, 'Unauthorized: User not found', 'UNAUTHORIZED');
  }

  return res.status(200).json(new ApiResponse(200, 'Current session retrieved', user));
});

export const handleAcceptInvite = asyncHandler(async (req: Request, res: Response) => {
  const { token: rawInviteToken, password, name } = acceptInviteSchema.parse(req.body);
  const tokenHash = authCrypto.hashOpaqueToken(rawInviteToken);
  const now = new Date();

  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash },
  });

  if (!invite || invite.usedAt !== null || invite.expiresAt < now) {
    throw new ApiError(400, 'Invite link is invalid or has expired', 'INVALID_INVITE');
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: invite.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new ApiError(
      409,
      'An account with this email already exists',
      'EMAIL_ALREADY_REGISTERED',
    );
  }

  const hashedPassword = await authCrypto.hashPassword(password);

  const createdUser = await prisma.$transaction(async (tx) => {
    const claimed = await tx.inviteToken.updateMany({
      where: { id: invite.id, usedAt: null },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw new ApiError(400, 'Invite link has already been used', 'INVITE_ALREADY_USED');
    }

    return tx.user.create({
      data: {
        email: invite.email,
        password: hashedPassword,
        name: name ?? invite.name,
        role: invite.role,
        organizationId: invite.organizationId,
      },
      select: {
        id: true,
        email: true,
        role: true,
        name: true,
        organizationId: true,
        tokenVersion: true,
      },
    });
  });

  const { token, refreshToken } = await issueSessionTokens(
    createdUser,
    req.get('user-agent'),
  );

  return res.status(201).json(
    new ApiResponse(201, 'Invite accepted successfully', {
      token,
      refreshToken,
      user: {
        id: createdUser.id,
        email: createdUser.email,
        role: createdUser.role,
        name: createdUser.name,
        organizationId: createdUser.organizationId,
      },
    }),
  );
});

export const handleForgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, isActive: true },
  });

  if (user && user.isActive) {
    const rawResetToken = authCrypto.generateOpaqueToken(48);
    const tokenHash = authCrypto.hashOpaqueToken(rawResetToken);
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + PASSWORD_RESET_TTL_MINUTES);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    const resetUrl = `${env.APP_WEB_URL.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawResetToken)}`;
    await emailSender.sendPasswordReset({
      toEmail: user.email,
      toName: user.name,
      resetUrl,
      expiresAt,
    });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        'If an account exists for that email, password reset instructions have been sent.',
        null,
      ),
    );
});

export const handleResetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token: rawResetToken, newPassword } = resetPasswordSchema.parse(req.body);
  const tokenHash = authCrypto.hashOpaqueToken(rawResetToken);
  const now = new Date();

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: { id: true, isActive: true },
      },
    },
  });

  if (!record || record.usedAt !== null || record.expiresAt < now || !record.user.isActive) {
    throw new ApiError(400, 'Password reset token is invalid or expired', 'INVALID_RESET_TOKEN');
  }

  const hashedPassword = await authCrypto.hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw new ApiError(400, 'Password reset token has already been used', 'INVALID_RESET_TOKEN');
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
      },
    });

    await tx.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  return res
    .status(200)
    .json(new ApiResponse(200, 'Password has been reset successfully', null));
});
