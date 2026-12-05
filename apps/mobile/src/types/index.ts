export type Role = 'SUPERVISOR' | 'WORKER';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'ESCALATED';
export type EscalationStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error';
export type AttachmentUploadStatus = 'PENDING' | 'UPLOADING' | 'UPLOADED' | 'FAILED';
export type OutboxStatus = 'PENDING' | 'CONFLICT' | 'FAILED' | 'DONE';

export interface ApiEnvelope<T> {
  statusCode: number;
  message: string;
  data: T;
  success: boolean;
}

export interface ApiErrorBody {
  data: null;
  error: {
    message: string;
    code: string;
    details?: unknown;
  };
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  organizationId: string;
  userId: string | null;
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItem {
  id: string;
  taskId: string;
  content: string;
  isCompleted: boolean;
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  taskId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  isSynced: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatRecord {
  id: string;
  question: string;
  answer: string;
  confidence: number;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  role: Role;
  name: string;
  organizationId: string;
}

export interface LoginResponse {
  token: string;
  refreshToken: string;
  user: UserProfile;
}

export interface DownloadUrlResponse {
  url: string;
  expiresAt: string;
}

export interface AskCopilotResponse {
  id: string;
  answer: string;
  confidence: number;
}

export interface SyncOperation {
  id: string;
  table: 'Task' | 'CheckListItem';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  clientVersion: number;
  clientTimestamp: string;
  payload: Record<string, unknown>;
}

export interface SyncConflictResult {
  id: string;
  table: 'Task' | 'CheckListItem';
  serverRecord: Record<string, unknown> | null;
}

export interface SyncPushResult {
  acceptedIds: string[];
  conflicts: SyncConflictResult[];
  failedIds: { id: string; error: string }[];
}

export interface SyncPullResult {
  changes: {
    tasks: (Task & { attachments?: Attachment[] })[];
    checklistItems: ChecklistItem[];
  };
  serverTimestamp: string;
}

export interface LocalTask extends Task {
  checkListItems: LocalChecklistItem[];
  attachments: LocalAttachment[];
  hasLocalChanges: boolean;
}

export interface LocalChecklistItem extends ChecklistItem {
  hasLocalChanges: boolean;
}

export interface LocalAttachment extends Attachment {
  localUri: string | null;
  uploadStatus: AttachmentUploadStatus;
  isPending: boolean;
}

export interface OutboxEntry {
  id: number;
  recordId: string;
  table: 'Task' | 'CheckListItem' | 'Escalation';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  clientVersion: number;
  clientTimestamp: string;
  payload: Record<string, unknown>;
  status: OutboxStatus;
  attempts: number;
  error: string | null;
  serverRecord: Record<string, unknown> | null;
  createdAt: string;
}

export interface OutboxSummary {
  pending: number;
  conflicts: number;
  failed: number;
}
