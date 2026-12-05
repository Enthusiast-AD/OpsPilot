import type { Request, Response, NextFunction } from 'express';
import { authCrypto } from '@opspilot/auth';
import { prisma } from '@opspilot/database';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireAuth = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(
        new ApiError(401, 'Unauthorized: Missing or invalid Authorization header', 'UNAUTHORIZED'),
      );
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return next(new ApiError(401, 'Unauthorized: Missing token', 'UNAUTHORIZED'));
    }

    const decoded = authCrypto.verifyToken(token);
    if (!decoded) {
      return next(new ApiError(401, 'Unauthorized: Invalid token', 'UNAUTHORIZED'));
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        role: true,
        organizationId: true,
        isActive: true,
        tokenVersion: true,
      },
    });

    if (!user || !user.isActive || user.tokenVersion !== decoded.tokenVersion) {
      return next(new ApiError(401, 'Unauthorized: Session is no longer valid', 'UNAUTHORIZED'));
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      tokenVersion: user.tokenVersion,
    };
    next();
  },
);

export const requireRole = (role: 'SUPERVISOR' | 'WORKER') => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new ApiError(401, 'Unauthorized: User not authenticated', 'UNAUTHORIZED'));
    }
    if (req.user.role !== role) {
      return next(new ApiError(403, 'Forbidden: Insufficient permissions', 'FORBIDDEN'));
    }
    next();
  };
};
