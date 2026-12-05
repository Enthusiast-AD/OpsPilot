import { BlobServiceClient, BlobSASPermissions, type ContainerClient } from '@azure/storage-blob';
import { prisma } from '@opspilot/database';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';

const CONTAINER_NAME = 'opspilot-attachments';

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const MAX_SIZE_BY_TYPE: Record<string, number> = {
  'image/jpeg': 25 * 1024 * 1024,
  'image/png': 25 * 1024 * 1024,
  'image/webp': 25 * 1024 * 1024,
  'application/pdf': 50 * 1024 * 1024,
};

const UUID_PREFIX_RE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i;

let cachedContainerClient: ContainerClient | null = null;

function getContainerClient(): ContainerClient {
  if (!cachedContainerClient) {
    if (!env.AZURE_STORAGE_CONNECTION_STRING) {
      throw new ApiError(503, 'Attachment storage is not configured', 'STORAGE_UNAVAILABLE');
    }
    const blobServiceClient = BlobServiceClient.fromConnectionString(
      env.AZURE_STORAGE_CONNECTION_STRING,
    );
    cachedContainerClient = blobServiceClient.getContainerClient(CONTAINER_NAME);
  }
  return cachedContainerClient;
}

function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9.\-_]/g, '_')
    .replace(/\.\.+/g, '.');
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

function assertTenantAttachmentKey(
  storageKey: string,
  organizationId: string,
  taskId: string,
): void {
  assertSafeStorageKey(storageKey);
  const expectedPrefix = `tenants/${organizationId}/tasks/${taskId}/`;
  if (!storageKey.startsWith(expectedPrefix)) {
    throw new ApiError(
      403,
      'Invalid storage key for organization or task',
      'INVALID_STORAGE_KEY',
    );
  }
}

export async function generateUploadUrl(
  organizationId: string,
  taskId: string,
  fileName: string,
  fileType: string,
) {
  const containerClient = getContainerClient();
  const extension = MIME_TO_EXTENSION[fileType] || 'bin';
  const uniqueId = crypto.randomUUID();
  const sanitizedName = sanitizeFileName(fileName);

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const storageKey = `tenants/${organizationId}/tasks/${taskId}/${year}/${month}/${uniqueId}-${sanitizedName}.${extension}`;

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
    permanentUrl: blockBlobClient.url,
  };
}

export async function verifyAndRecordAttachment(
  organizationId: string,
  taskId: string,
  storageKey: string,
  fileName: string,
  fileType: string,
  _clientFileSize: number,
) {
  assertTenantAttachmentKey(storageKey, organizationId, taskId);

  const containerClient = getContainerClient();
  const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

  let actualSize = 0;
  try {
    const props = await blockBlobClient.getProperties();
    actualSize = props.contentLength ?? 0;
  } catch {
    throw new ApiError(400, 'Uploaded file does not exist in storage.', 'FILE_NOT_FOUND');
  }

  const maxAllowed = MAX_SIZE_BY_TYPE[fileType] ?? 25 * 1024 * 1024;
  if (actualSize <= 0 || actualSize > maxAllowed) {
    throw new ApiError(
      400,
      `Uploaded file size (${actualSize} bytes) is invalid or exceeds the allowed limit.`,
      'INVALID_FILE_SIZE',
    );
  }

  const keyParts = storageKey.split('/');
  const lastPart = keyParts[keyParts.length - 1] ?? '';
  const uuidMatch = UUID_PREFIX_RE.exec(lastPart);
  const fileId = uuidMatch?.[1] ?? crypto.randomUUID();

  return prisma.attachment.create({
    data: {
      id: fileId,
      taskId,
      fileName: sanitizeFileName(fileName),
      fileType,
      fileSize: actualSize,
      fileUrl: blockBlobClient.url,
      storageKey,
      isSynced: true,
    },
  });
}

export async function generateDownloadUrl(
  organizationId: string,
  attachmentId: string,
  role: 'SUPERVISOR' | 'WORKER',
  userId: string,
): Promise<{ url: string; expiresAt: string }> {
  const attachment = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      task: {
        organizationId,
        isDeleted: false,
        ...(role === 'WORKER' ? { userId } : {}),
      },
    },
  });

  if (!attachment) {
    throw new ApiError(404, 'Attachment not found', 'ATTACHMENT_NOT_FOUND');
  }

  const storageKey =
    attachment.storageKey ??
    (() => {
      const urlParts = attachment.fileUrl.split(`/${CONTAINER_NAME}/`);
      return urlParts[1] ? decodeURIComponent(urlParts[1]) : null;
    })();

  if (!storageKey) {
    throw new ApiError(500, 'Stored attachment reference is malformed', 'MALFORMED_STORAGE_URL');
  }

  assertSafeStorageKey(storageKey);
  if (!storageKey.startsWith(`tenants/${organizationId}/`)) {
    throw new ApiError(403, 'Unauthorized attachment storage scope', 'INVALID_STORAGE_KEY');
  }

  const containerClient = getContainerClient();
  const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

  const expiresOn = new Date();
  expiresOn.setMinutes(expiresOn.getMinutes() + 15);

  const url = await blockBlobClient.generateSasUrl({
    permissions: BlobSASPermissions.parse('r'),
    expiresOn,
  });

  return {
    url,
    expiresAt: expiresOn.toISOString(),
  };
}

export async function removeAttachment(
  organizationId: string,
  attachmentId: string,
): Promise<void> {
  const attachment = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      task: {
        organizationId,
      },
    },
  });

  if (!attachment) {
    throw new ApiError(
      404,
      'Attachment not found or does not belong to the specified organization.',
      'ATTACHMENT_NOT_FOUND',
    );
  }

  const storageKey =
    attachment.storageKey ??
    (() => {
      const urlParts = attachment.fileUrl.split(`/${CONTAINER_NAME}/`);
      return urlParts[1] ? decodeURIComponent(urlParts[1]) : null;
    })();

  if (storageKey) {
    assertSafeStorageKey(storageKey);
    if (!storageKey.startsWith(`tenants/${organizationId}/`)) {
      throw new ApiError(403, 'Unauthorized attachment storage scope', 'INVALID_STORAGE_KEY');
    }

    const containerClient = getContainerClient();
    const blockBlobClient = containerClient.getBlockBlobClient(storageKey);

    await blockBlobClient.deleteIfExists().catch((error: unknown) => {
      logger.error({ err: error, storageKey }, 'Failed to delete blob from storage');
    });
  }

  await prisma.attachment.delete({
    where: {
      id: attachmentId,
    },
  });
}
