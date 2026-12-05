import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().min(1).optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    CORS_ORIGINS: z.string().optional().default(''),
    AZURE_STORAGE_CONNECTION_STRING: optionalNonEmptyString,
    OPENAI_API_KEY: optionalNonEmptyString,
    OPENAI_MODEL: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.string().min(1).default('gpt-4o-mini'),
    ),
    APP_WEB_URL: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.string().url().default('http://localhost:3001'),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be at least 32 characters in production',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const invalidKeys = Array.from(
    new Set(parsed.error.issues.map((issue) => issue.path.join('.') || 'ENV')),
  );
  console.error(
    `[env] Invalid or missing environment variables: ${invalidKeys.join(', ')}`,
  );
  process.exit(1);
}

const corsOrigins = parsed.data.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

export const env = {
  ...parsed.data,
  corsOrigins,
} as const;
