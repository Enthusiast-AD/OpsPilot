import { Prisma } from '@opspilot/database';
import { ApiError } from './ApiError.js';

export function normalizeError(err: unknown): unknown {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const fields = err.meta?.target;
        const fieldText = Array.isArray(fields) ? fields.join(', ') : 'resource';
        return new ApiError(409, `Duplicate value for ${fieldText}.`, 'DUPLICATE_RESOURCE');
      }
      case 'P2025':
        return new ApiError(404, 'Requested resource was not found.', 'RESOURCE_NOT_FOUND');
      default:
        return new ApiError(400, 'An unexpected database error occurred.', 'DATABASE_ERROR');
    }
  }
  return err;
}
