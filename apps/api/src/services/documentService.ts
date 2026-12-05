import { BlobServiceClient, BlobSASPermissions, type ContainerClient } from '@azure/storage-blob';
import { prisma } from '@opspilot/database';
import crypto from 'node:crypto';
import { processDocumentToVectors } from '@opspilot/ai';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';
import { enqueueDocumentIngestion } from './jobQueue.js';

const CONTAINER_NAME = 'opspilot-knowledge-base';
const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024; // 50 MB

let cachedContainerClient: ContainerClient | null = null;

function getContainerClient(): ContainerClient {
  if (!cachedContainerClient) {
    if (!env.AZURE_STORAGE_CONNECTION_STRING) {
      throw new ApiError(503, 'Document storage is not configured', 'STORAGE_UNAVAILABLE');
    }
    const blobServiceClient = BlobServiceClient.fromConnectionString(
      env.AZURE_STORAGE_CONNECTION_STRING,
    );
    cachedContainerClient = blobServiceClient.getContainerClient(CONTAINER_NAME);
  }
  return cachedContainerClient;
}

function assertSafeStorageKey(storageKey: string): void {
  if (
    storageKey.includes('..') ||
    storageKey.includes('\\') ||
    storageKey.startsWith('/') ||
    /[\x00-\x1f]/.test(storageKey)
  ) {
    throw new ApiError(403, 'Invalid storage key format', 'INVALID_STORAGE_KEY');
  }
}

function assertTenantDocumentKey(storageKey: string, organizationId: string): void {
  assertSafeStorageKey(storageKey);
  const expectedPrefix = `tenants/${organizationId}/knowledge/`;
  if (!storageKey.startsWith(expectedPrefix)) {
    throw new ApiError(
      403,
      'Invalid document storage key for organization',
      'INVALID_STORAGE_KEY',
    );
  }
}

async function streamToBuffer(
  readableStream: NodeJS.ReadableStream,
  maxBytes: number = MAX_DOCUMENT_BYTES,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    readableStream.on('data', (data: Buffer | Uint8Array | string) => {
      if (settled) return;
      const buf = data instanceof Buffer ? data : Buffer.from(data);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        settled = true;
        if ('destroy' in readableStream && typeof readableStream.destroy === 'function') {
          readableStream.destroy();
        }
        reject(new Error('Document exceeds maximum allowed size of 50MB'));
        return;
      }
      chunks.push(buf);
    });
    readableStream.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    readableStream.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

export async function generateDocumentUploadUrl(
  organizationId: string,
  fileName: string,
  fileType: string,
) {
  const containerClient = getContainerClient();
  const extension = fileType === 'application/pdf' ? 'pdf' : 'txt';
  const uniqueId = crypto.randomUUID();
  const normalizedName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, '_').replace(/\.\.+/g, '.');

  const storageKey = `tenants/${organizationId}/knowledge/${uniqueId}-${normalizedName}.${extension}`;
  const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

  const expiresOn = new Date();
  expiresOn.setMinutes(expiresOn.getMinutes() + 15);

  const uploadUrl = await blockBlobClient.generateSasUrl({
    permissions: BlobSASPermissions.parse('cw'),
    expiresOn,
  });

  return {
    storageKey,
    uploadUrl,
  };
}

export async function verifyAndIngestDocument(
  organizationId: string,
  storageKey: string,
  title: string,
  fileType: string,
) {
  assertTenantDocumentKey(storageKey, organizationId);

  const containerClient = getContainerClient();
  const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

  let actualSize = 0;
  try {
    const props = await blockBlobClient.getProperties();
    actualSize = props.contentLength ?? 0;
  } catch {
    throw new ApiError(400, 'Document does not exist in Azure Blob Storage.', 'FILE_NOT_FOUND');
  }

  if (actualSize <= 0 || actualSize > MAX_DOCUMENT_BYTES) {
    throw new ApiError(
      400,
      `Document size (${actualSize} bytes) is invalid or exceeds the 50MB limit.`,
      'INVALID_FILE_SIZE',
    );
  }

  const document = await prisma.document.create({
    data: {
      title,
      fileUrl: blockBlobClient.url,
      storageKey,
      status: 'PENDING',
      organizationId,
    },
  });

  await enqueueDocumentIngestion({
    documentId: document.id,
    organizationId,
    storageKey,
    fileType,
  });

  return document;
}

export async function removeDocument(organizationId: string, documentId: string): Promise<void> {
  const document = await prisma.document.findFirst({
    where: {
      id: documentId,
      organizationId,
    },
  });

  if (!document) {
    throw new ApiError(
      404,
      'Document not found or does not belong to the organization.',
      'DOCUMENT_NOT_FOUND',
    );
  }

  const resolvedKey =
    document.storageKey ??
    (() => {
      const urlParts = document.fileUrl.split(`/${CONTAINER_NAME}/`);
      return urlParts[1] ? decodeURIComponent(urlParts[1]) : null;
    })();

  if (resolvedKey) {
    assertTenantDocumentKey(resolvedKey, organizationId);

    const containerClient = getContainerClient();
    const blockBlobClient = containerClient.getBlockBlobClient(resolvedKey);
    await blockBlobClient.deleteIfExists();
  }

  await prisma.document.delete({
    where: {
      id: documentId,
    },
  });
}

export async function runDocumentIngestionJob(
  documentId: string,
  storageKey: string,
  fileType: string,
): Promise<number> {
  const containerClient = getContainerClient();
  const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

  const downloadResponse = await blockBlobClient.download();

  if (!downloadResponse.readableStreamBody) {
    throw new Error(`Failed to initialize download stream channel for cloud key: ${storageKey}`);
  }

  const fileBuffer = await streamToBuffer(downloadResponse.readableStreamBody, MAX_DOCUMENT_BYTES);
  const chunkCount = await processDocumentToVectors(documentId, fileBuffer, fileType);

  logger.info(
    { documentId, chunkCount },
    'AI ingestion complete: document chunked, vectorized, and stored',
  );
  return chunkCount;
}
