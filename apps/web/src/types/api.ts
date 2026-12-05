export type Role = 'SUPERVISOR' | 'WORKER';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'ESCALATED';
export type EscalationStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface ApiEnvelope<T> {
  statusCode: number;
  message: string;
  data: T;
  success: boolean;
}

export interface ApiErrorEnvelope {
  data: null;
  error: {
    message: string;
    code: string;
    details?: unknown;
  };
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  organizationId: string;
  organization?: {
    id: string;
    name: string;
  };
}

export interface ChecklistItemDto {
  id: string;
  taskId: string;
  content: string;
  isCompleted: boolean;
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentDto {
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

export interface TaskAssigneeDto {
  id: string;
  name: string;
  email: string;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  organizationId: string;
  userId: string | null;
  user?: TaskAssigneeDto | null;
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  checkListItems: ChecklistItemDto[];
  attachments: AttachmentDto[];
}

export interface EscalationDto {
  id: string;
  taskId: string;
  aiChatId: string | null;
  status: EscalationStatus;
  reason: string;
  supervisorNotes: string | null;
  resolvedById: string | null;
  createdAt: string;
  updatedAt: string;
  task: {
    id: string;
    title: string;
    status: TaskStatus;
    userId: string | null;
  };
  aiChat: {
    question: string;
    answer: string;
    confidence: number;
  } | null;
}

export interface DocumentDto {
  id: string;
  title: string;
  status: DocumentStatus;
  errorMessage: string | null;
  chunkCount: number;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkerDto {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

export interface PendingInviteDto {
  id: string;
  email: string;
  name: string;
  role: Role;
  expiresAt: string;
  createdAt: string;
}

export interface InviteWorkerResultDto {
  invite: PendingInviteDto;
  inviteUrl: string;
}

export interface ChatHistoryItemDto {
  id: string;
  question: string;
  answer: string;
  confidence: number;
  createdAt: string;
  escalation: {
    id: string;
    status: EscalationStatus;
    createdAt: string;
  } | null;
}

export interface AskCopilotResultDto {
  id: string;
  answer: string;
  confidence: number;
}
