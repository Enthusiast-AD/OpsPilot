import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface WorkerInviteEmailPayload {
  toEmail: string;
  toName: string;
  organizationName: string;
  inviteUrl: string;
  expiresAt: Date;
}

export interface PasswordResetEmailPayload {
  toEmail: string;
  toName: string;
  resetUrl: string;
  expiresAt: Date;
}

export interface EmailSender {
  sendWorkerInvite(payload: WorkerInviteEmailPayload): Promise<void>;
  sendPasswordReset(payload: PasswordResetEmailPayload): Promise<void>;
}

class LoggingEmailSender implements EmailSender {
  async sendWorkerInvite(payload: WorkerInviteEmailPayload): Promise<void> {
    logger.info(
      {
        email: payload.toEmail,
        organizationName: payload.organizationName,
        expiresAt: payload.expiresAt.toISOString(),
        ...(env.NODE_ENV === 'development' ? { inviteUrl: payload.inviteUrl } : {}),
      },
      'Worker invite prepared for delivery',
    );
  }

  async sendPasswordReset(payload: PasswordResetEmailPayload): Promise<void> {
    logger.info(
      {
        email: payload.toEmail,
        expiresAt: payload.expiresAt.toISOString(),
        ...(env.NODE_ENV === 'development' ? { resetUrl: payload.resetUrl } : {}),
      },
      'Password reset link prepared for delivery',
    );
  }
}

export const emailSender: EmailSender = new LoggingEmailSender();
