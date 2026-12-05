import { Directory, File, Paths } from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { uuid } from '@/utils/id';

export interface PreparedMedia {
  localUri: string;
  fileName: string;
  fileType: string;
  fileSize: number;
}

const ATTACHMENTS_DIR = 'attachments';

async function ensureAttachmentsDirectory(): Promise<Directory> {
  const dir = new Directory(Paths.document, ATTACHMENTS_DIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9.\-_]/g, '_').replace(/\.\.+/g, '.');
}

/**
 * Client-side compression pipeline: resizes the photo to a reasonable
 * dimension and re-encodes it as a quality JPEG, then moves it out of the
 * cache and into the app's persistent attachment folder.
 */
export async function compressPhoto(uri: string): Promise<PreparedMedia> {
  const result = await manipulateAsync(
    uri,
    [{ resize: { width: 1600 } }],
    { compress: 0.72, format: SaveFormat.JPEG },
  );

  const name = `evidence-${Date.now()}-${uuid().slice(0, 8)}.jpg`;
  const target = new File(await ensureAttachmentsDirectory(), name);
  const source = new File(result.uri);
  if (!source.exists) throw new Error('Processed photo is not accessible on disk');
  await source.move(target);

  const file = new File(target.uri);
  return {
    localUri: file.uri,
    fileName: name,
    fileType: 'image/jpeg',
    fileSize: file.size,
  };
}

/**
 * Stores a file with a collision-resistant prefix inside the persistent
 * attachment directory.
 */
export async function storeFile(
  uri: string,
  fileName: string,
  fileType: string,
): Promise<PreparedMedia> {
  const safeName = sanitizeFileName(fileName);
  const uniqueName = `${Date.now()}-${uuid().slice(0, 8)}-${safeName}`;
  const target = new File(await ensureAttachmentsDirectory(), uniqueName);
  const source = new File(uri);
  if (!source.exists) throw new Error('Selected file is not accessible on disk');
  await source.move(target);

  const file = new File(target.uri);
  return {
    localUri: file.uri,
    fileName: safeName,
    fileType,
    fileSize: file.size,
  };
}

/**
 * Deletes all locally cached attachment binaries from disk during sign-out or
 * operator switch.
 */
export async function clearLocalAttachments(): Promise<void> {
  const dir = new Directory(Paths.document, ATTACHMENTS_DIR);
  if (dir.exists) {
    dir.delete();
  }
}
