import 'dotenv/config';
import { env } from './config/env.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { prisma } from '@opspilot/database';
import { logger } from './config/logger.js';
import { startJobQueue, stopJobQueue } from './services/jobQueue.js';
import { globalRateLimiter } from './middlewares/loginRateLimiter.js';
import { globalErrorHandler } from './middlewares/errorHandler.js';
import { ApiError } from './utils/ApiError.js';
import authRoute from './routes/authRoute.js';
import userRoute from './routes/userRoute.js';
import taskRoute from './routes/taskRoute.js';
import syncRoute from './routes/syncRoute.js';
import escalationRoute from './routes/escalationRoute.js';
import documentRoutes from './routes/documentRoute.js';
import chatRoutes from './routes/chatRoute.js';

const DEV_LOCAL_ORIGIN_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      if (
        env.NODE_ENV === 'development' &&
        env.corsOrigins.length === 0 &&
        DEV_LOCAL_ORIGIN_PATTERN.test(origin)
      ) {
        callback(null, true);
        return;
      }
      callback(new ApiError(403, 'Origin not allowed by CORS', 'CORS_FORBIDDEN'));
    },
  }),
);
app.use(pinoHttp({ logger }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'not_ready' });
  }
});

app.use('/api', globalRateLimiter);
app.use('/api/v1/auth', authRoute);
app.use('/api/v1/users', userRoute);
app.use('/api/v1/tasks', taskRoute);
app.use('/api/v1/sync', syncRoute);
app.use('/api/v1/escalations', escalationRoute);
app.use('/api/v1/documents', documentRoutes);
app.use('/api/v1/chat', chatRoutes);

app.get('/', (_req, res) => {
  res.send('OpsPilot API is running');
});

app.use(globalErrorHandler);

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'OpsPilot API listening');
  void startJobQueue().catch((err: unknown) => {
    logger.error({ err }, 'Failed to start pg-boss job queue');
  });
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down OpsPilot API');

  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, 'Error closing HTTP server');
    }
    try {
      await stopJobQueue();
    } catch (queueErr) {
      logger.error({ err: queueErr }, 'Error stopping pg-boss job queue');
    }
    try {
      await prisma.$disconnect();
    } catch (dbErr) {
      logger.error({ err: dbErr }, 'Error disconnecting Prisma');
    }
    process.exit(closeErr ? 1 : 0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
