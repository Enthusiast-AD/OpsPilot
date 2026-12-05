import { z } from 'zod';

const normalizedEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Invalid email address' }));

export const createWorkerSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(8, { error: 'Password must be at least 8 characters long' }),
  name: z
    .string()
    .trim()
    .min(2, { error: 'Name required' })
    .max(100, { error: 'Name must be less than 100 characters' }),
});

export const inviteWorkerSchema = z
  .object({
    email: normalizedEmail,
    name: z
      .string()
      .trim()
      .min(2, { error: 'Name must be at least 2 characters long' })
      .max(100, { error: 'Name must be less than 100 characters' }),
  })
  .strict();

export const workerIdParamSchema = z
  .object({
    id: z.uuid({ error: 'Invalid worker ID' }),
  })
  .strict();

export type CreateWorker = z.infer<typeof createWorkerSchema>;
export type InviteWorkerInput = z.infer<typeof inviteWorkerSchema>;
