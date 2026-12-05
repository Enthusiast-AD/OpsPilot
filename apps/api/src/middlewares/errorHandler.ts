import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { normalizeError } from '../utils/normalizeError.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const globalErrorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const normalized = normalizeError(err);

  logger.error({ err: normalized, path: req.path, method: req.method }, 'API Error');

  if (
    normalized instanceof SyntaxError &&
    'status' in normalized &&
    (normalized as { status?: unknown }).status === 400
  ) {
    return res.status(400).json({
      data: null,
      error: {
        message: 'Malformed JSON request body',
        code: 'INVALID_JSON',
      },
    });
  }

  if (normalized instanceof ApiError) {
    return res.status(normalized.statusCode).json({
      data: null,
      error: {
        message: normalized.message,
        code: normalized.code || 'API_ERROR',
      },
    });
  }

  if (normalized instanceof ZodError) {
    return res.status(400).json({
      data: null,
      error: {
        message: normalized.issues[0]?.message || 'Validation error',
        code: 'VALIDATION_ERROR',
        details: normalized.issues,
      },
    });
  }

  const rawMessage =
    normalized instanceof Error && normalized.message
      ? normalized.message
      : 'Internal Server Error';

  return res.status(500).json({
    data: null,
    error: {
      message: env.NODE_ENV === 'development' ? rawMessage : 'Internal Server Error',
      code: 'INTERNAL_SERVER_ERROR',
    },
  });
};
