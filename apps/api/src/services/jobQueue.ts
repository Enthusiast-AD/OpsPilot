import { PgBoss } from 'pg-boss';
import { prisma } from '@opspilot/database';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { runDocumentIngestionJob } from './documentService.js';

export const DOCUMENT_INGEST_QUEUE = 'document-ingest';

export interface DocumentIngestJobData {
  documentId: string;
  organizationId: string;
  storageKey: string;
  fileType: string;
}

let bossInstance: PgBoss | null = null;
let startPromise: Promise<PgBoss> | null = null;

async function ensureBoss(): Promise<PgBoss> {
  if (bossInstance) {
    return bossInstance;
  }
  if (startPromise) {
    return startPromise;
  }

  startPromise = (async () => {
    const boss = new PgBoss(env.DATABASE_URL);
    boss.on('error', (err: unknown) => {
      logger.error({ err }, 'pg-boss runtime error');
    });

    await boss.start();
    await boss.createQueue(DOCUMENT_INGEST_QUEUE, {
      retryLimit: 3,
      retryDelay: 10,
      retryBackoff: true,
    });

    await boss.work<DocumentIngestJobData>(DOCUMENT_INGEST_QUEUE, async (jobs) => {
      for (const job of jobs) {
        const { documentId, storageKey, fileType } = job.data;

        const existing = await prisma.document.findUnique({
          where: { id: documentId },
          select: { id: true },
        });
        if (!existing) {
          logger.info({ documentId }, 'Skipping ingestion for deleted document');
          continue;
        }

        await prisma.document.update({
          where: { id: documentId },
          data: { status: 'PROCESSING', errorMessage: null },
        });

        try {
          const chunkCount = await runDocumentIngestionJob(documentId, storageKey, fileType);
          await prisma.document.update({
            where: { id: documentId },
            data: {
              status: 'READY',
              chunkCount,
              processedAt: new Date(),
              errorMessage: null,
            },
          });
        } catch (err: unknown) {
          const safeError = (err instanceof Error ? err.message : 'Document ingestion failed').slice(
            0,
            500,
          );
          await prisma.document
            .update({
              where: { id: documentId },
              data: {
                status: 'FAILED',
                errorMessage: safeError,
              },
            })
            .catch((updateErr: unknown) => {
              logger.error({ err: updateErr, documentId }, 'Failed to mark document FAILED');
            });
          throw err;
        }
      }
    });

    bossInstance = boss;
    return boss;
  })();

  try {
    return await startPromise;
  } catch (err) {
    startPromise = null;
    throw err;
  }
}

export async function startJobQueue(): Promise<void> {
  await ensureBoss();
  logger.info('pg-boss job queue started');
}

export async function enqueueDocumentIngestion(payload: DocumentIngestJobData): Promise<void> {
  const boss = await ensureBoss();
  await boss.send(DOCUMENT_INGEST_QUEUE, payload, {
    singletonKey: payload.documentId,
  });
}

export async function stopJobQueue(): Promise<void> {
  if (!bossInstance) return;
  const instance = bossInstance;
  bossInstance = null;
  startPromise = null;
  await instance.stop();
  logger.info('pg-boss job queue stopped');
}
