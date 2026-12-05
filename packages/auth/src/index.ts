import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: 'SUPERVISOR' | 'WORKER';
  organizationId: string;
  tokenVersion: number;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  const minLength = process.env.NODE_ENV === 'production' ? 32 : 16;

  if (!secret || secret.length < minLength) {
    throw new Error(
      `JWT_SECRET environment variable must be set and at least ${minLength} characters long.`,
    );
  }
  return secret;
}

function isValidPayload(decoded: unknown): decoded is AuthTokenPayload {
  if (typeof decoded !== 'object' || decoded === null) {
    return false;
  }
  const record = decoded as Record<string, unknown>;
  return (
    typeof record.userId === 'string' &&
    record.userId.length > 0 &&
    typeof record.email === 'string' &&
    record.email.length > 0 &&
    typeof record.organizationId === 'string' &&
    record.organizationId.length > 0 &&
    (record.role === 'SUPERVISOR' || record.role === 'WORKER') &&
    typeof record.tokenVersion === 'number' &&
    Number.isInteger(record.tokenVersion) &&
    record.tokenVersion >= 0
  );
}

export const authCrypto = {
  hashPassword: async (password: string): Promise<string> => {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  },

  comparePassword: async (password: string, hash: string): Promise<boolean> => {
    return bcrypt.compare(password, hash);
  },

  generateToken: (payload: AuthTokenPayload): string => {
    return jwt.sign(payload, getJwtSecret(), {
      algorithm: 'HS256',
      expiresIn: '15m',
    });
  },

  verifyToken: (token: string): AuthTokenPayload | null => {
    try {
      const decoded = jwt.verify(token, getJwtSecret(), {
        algorithms: ['HS256'],
      });
      return isValidPayload(decoded) ? decoded : null;
    } catch {
      return null;
    }
  },

  generateOpaqueToken: (bytes: number = 48): string => {
    return crypto.randomBytes(bytes).toString('base64url');
  },

  hashOpaqueToken: (rawToken: string): string => {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  },
};
