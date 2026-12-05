import { File, UploadType } from 'expo-file-system';
import { NetworkError, apiClient } from './apiClient';
import { attachmentRepository } from '@/repositories/attachmentRepository';

/**
 * Uploads pending evidence attachments to Azure Blob Storage through the
 * presigned-URL flow:
 *
 *   1. POST /tasks/:id/attachments/presign  -> { storageKey, uploadUrl, permanentUrl }
 *   2. PUT  the binary to uploadUrl (SAS-write authorized)
 *   3. POST /tasks/:id/attachments/confirm  -> records the attachment server-side
 *
 * The worker sees three distinct states in the gallery:
 *   PENDING  -> "Pending sync"
 *   UPLOADING-> "Uploading to Azure..."
 *   UPLOADED -> "Uploaded"
 *   FAILED   -> retry on next sync
 */
export const uploadService = {
  async drainPendingUploads(): Promise<void> {
    const pending = await attachmentRepository.getPendingUploads();

    for (const attachment of pending) {
      if (!attachment.localUri) {
        await attachmentRepository.markFailed(attachment.id);
        continue;
      }

      try {
        await attachmentRepository.markUploading(attachment.id);

        const presign = await apiClient.presignAttachment(attachment.taskId, {
          fileName: attachment.fileName,
          fileType: attachment.fileType,
          fileSize: attachment.fileSize,
        });

        const file = new File(attachment.localUri);
        if (!file.exists) throw new Error('Local evidence file is missing');

        await file.upload(presign.uploadUrl, {
          uploadType: UploadType.BINARY_CONTENT,
          headers: {
            'Content-Type': attachment.fileType,
            'x-ms-blob-type': 'BlockBlob',
          },
        });

        const serverRecord = await apiClient.confirmAttachment(attachment.taskId, {
          storageKey: presign.storageKey,
          fileName: attachment.fileName,
          fileType: attachment.fileType,
          fileSize: attachment.fileSize,
        });

        await attachmentRepository.reconcileUploaded(attachment.id, serverRecord);
      } catch (error) {
        if (error instanceof NetworkError) {
          // We lost connectivity mid-drain; park the item and stop the loop so
          // the sync engine can set the offline state cleanly.
          await attachmentRepository.markPending(attachment.id);
          break;
        }
        await attachmentRepository.markFailed(attachment.id);
      }
    }
  },
};
