import type {
  ApiEnvelope,
  ApiErrorEnvelope,
  AskCopilotResultDto,
  ChatHistoryItemDto,
  ChecklistItemDto,
  DocumentDto,
  EscalationDto,
  EscalationStatus,
  InviteWorkerResultDto,
  PendingInviteDto,
  SessionUser,
  TaskDto,
  TaskStatus,
  WorkerDto,
} from '@/types/api';

export class WebApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'WebApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
    credentials: 'same-origin',
  });

  const json = (await res.json().catch(() => null)) as
    | ApiEnvelope<T>
    | ApiErrorEnvelope
    | null;

  if (!res.ok) {
    const errObj = json && 'error' in json ? json.error : null;
    throw new WebApiError(
      errObj?.message ?? `Request failed (${res.status})`,
      res.status,
      errObj?.code ?? 'API_ERROR',
    );
  }

  if (json && 'data' in json) {
    return (json as ApiEnvelope<T>).data;
  }
  return json as T;
}

export const webApi = {
  // Auth
  login(input: { email: string; password: string }) {
    return requestJson<{ user: SessionUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  signup(input: { organizationName: string; name: string; email: string; password: string }) {
    return requestJson<{ user: SessionUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  logout() {
    return requestJson<null>('/api/auth/logout', { method: 'POST' });
  },

  logoutAll() {
    return requestJson<null>('/api/auth/logout-all', { method: 'POST' });
  },

  acceptInvite(input: { token: string; password: string; name?: string }) {
    return requestJson<{ accepted: boolean; user: SessionUser }>('/api/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  forgotPassword(input: { email: string }) {
    return requestJson<null>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  resetPassword(input: { token: string; newPassword: string }) {
    return requestJson<null>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Tasks
  getTasks(params: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<TaskDto[]>(`/api/proxy/tasks${qs ? `?${qs}` : ''}`);
  },

  getTask(taskId: string) {
    return requestJson<TaskDto>(`/api/proxy/tasks/${taskId}`);
  },

  createTask(input: {
    title: string;
    description: string;
    assignedUserId?: string | null;
    checkListItems?: Array<{ content: string }>;
  }) {
    return requestJson<TaskDto>('/api/proxy/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTask(
    taskId: string,
    input: {
      title?: string;
      description?: string;
      status?: TaskStatus;
      assignedUserId?: string | null;
      version?: number;
    },
  ) {
    return requestJson<TaskDto>(`/api/proxy/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteTask(taskId: string) {
    return requestJson<null>(`/api/proxy/tasks/${taskId}`, { method: 'DELETE' });
  },

  toggleChecklistItem(itemId: string, isCompleted: boolean) {
    return requestJson<ChecklistItemDto>(`/api/proxy/tasks/checklist/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted }),
    });
  },

  getAttachmentDownloadUrl(attachmentId: string) {
    return requestJson<{ url: string; expiresAt: string }>(
      `/api/proxy/tasks/attachments/${attachmentId}/url`,
    );
  },

  deleteAttachment(attachmentId: string) {
    return requestJson<null>(`/api/proxy/tasks/attachments/${attachmentId}`, {
      method: 'DELETE',
    });
  },

  // Escalations
  getEscalations(params: { status?: EscalationStatus; limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<EscalationDto[]>(`/api/proxy/escalations${qs ? `?${qs}` : ''}`);
  },

  updateEscalation(
    escalationId: string,
    input: {
      status?: EscalationStatus;
      supervisorNotes?: string;
      updateTaskStatus?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
    },
  ) {
    return requestJson<unknown>(`/api/proxy/escalations/${escalationId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  // Knowledge Base Documents
  getDocuments(params: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<DocumentDto[]>(`/api/proxy/documents${qs ? `?${qs}` : ''}`);
  },

  presignDocumentUpload(input: {
    fileName: string;
    fileType: 'application/pdf' | 'text/plain';
    fileSize: number;
  }) {
    return requestJson<{ storageKey: string; uploadUrl: string }>(
      '/api/proxy/documents/upload/presign',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  async uploadDocumentBinary(uploadUrl: string, file: File, fileType: string): Promise<void> {
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': fileType,
        'x-ms-blob-type': 'BlockBlob',
      },
      body: file,
    });
    if (!res.ok) {
      throw new WebApiError(
        `Azure Blob upload failed (${res.status}). Ensure Blob CORS allows PUT from this origin.`,
        res.status,
        'AZURE_UPLOAD_FAILED',
      );
    }
  },

  confirmDocumentUpload(input: {
    storageKey: string;
    title: string;
    fileType: 'application/pdf' | 'text/plain';
    fileSize: number;
  }) {
    return requestJson<DocumentDto>('/api/proxy/documents/upload/complete', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteDocument(documentId: string) {
    return requestJson<null>(`/api/proxy/documents/${documentId}`, { method: 'DELETE' });
  },

  // Team & Invites
  getWorkers(params: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<{ workers: WorkerDto[] }>(`/api/proxy/users/workers${qs ? `?${qs}` : ''}`);
  },

  inviteWorker(input: { name: string; email: string }) {
    return requestJson<InviteWorkerResultDto>('/api/proxy/users/workers/invite', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getInvites(params: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<{ invites: PendingInviteDto[] }>(
      `/api/proxy/users/workers/invites${qs ? `?${qs}` : ''}`,
    );
  },

  revokeInvite(inviteId: string) {
    return requestJson<null>(`/api/proxy/users/workers/invites/${inviteId}`, {
      method: 'DELETE',
    });
  },

  deactivateWorker(workerId: string) {
    return requestJson<null>(`/api/proxy/users/workers/${workerId}/deactivate`, {
      method: 'PATCH',
    });
  },

  // Copilot
  askCopilot(question: string) {
    return requestJson<AskCopilotResultDto>('/api/proxy/chat/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
  },

  getChatHistory(params: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<ChatHistoryItemDto[]>(`/api/proxy/chat/history${qs ? `?${qs}` : ''}`);
  },
};
