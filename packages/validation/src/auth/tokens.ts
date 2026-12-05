import { z } from 'zod';

export const refreshTokenSchema = z
  .object({
    refreshToken: z.string().min(20, { error: 'Refresh token is required' }),
  })
  .strict();

export const logoutSchema = z
  .object({
    refreshToken: z.string().min(20).optional(),
  })
  .strict();

export const acceptInviteSchema = z
  .object({
    token: z.string().min(20, { error: 'Invite token is required' }),
    password: z
      .string()
      .min(8, { error: 'Password must be at least 8 characters long' })
      .max(128, { error: 'Password must be at most 128 characters long' }),
    name: z
      .string()
      .trim()
      .min(2, { error: 'Name must be at least 2 characters long' })
      .max(100, { error: 'Name must be less than 100 characters' })
      .optional(),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'Invalid email address' })),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20, { error: 'Reset token is required' }),
    newPassword: z
      .string()
      .min(8, { error: 'Password must be at least 8 characters long' })
      .max(128, { error: 'Password must be at most 128 characters long' }),
  })
  .strict();

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
