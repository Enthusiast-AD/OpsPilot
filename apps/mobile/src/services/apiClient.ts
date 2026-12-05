import { API_BASE_URL, SYNC } from '@/config/api';
import { useAuthStore } from '@/state/authStore';
import { clearSession, getStoredSession, persistSession } from './sessionStorage';
import type {
  ApiEnvelope,
  AskCopilotResponse,
  Attachment,
  ChatRecord,
  DownloadUrlResponse,
  LoginResponse,
  SyncOperation,
  SyncPullResult,
  SyncPushResult,
} from '@/types';

export class ApiClientError extends Error {
  status: number | null;
  code: string;
  details?: unknown;

  constructor(message: string, status: number | null, code: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class NetworkError extends ApiClientError {
  constructor(message = 'No network connection') {
    super(message, null, 'NETWORK_ERROR');
    this.name = 'NetworkError';
  }
}

export class UnauthorizedError extends ApiClientError {
  constructor(message = 'Session expired') {
    super(message, 401, 'UNAUTHORIZED');
    this.name = 'UnauthorizedError';
  }
}

interface RequestOptions {
  timeoutMs?: number;
}

const SKIP_REFRESH_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);
const downloadUrlCache = new Map<string, { url: string; expiresAtMs: number }>();

let refreshInFlight: Promise<boolean> | null = null;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function performTokenRefresh(): Promise<boolean> {
  const store = useAuthStore.getState();
  let refreshToken = store.refreshToken;
  if (!refreshToken) {
    const stored = await getStoredSession();
    refreshToken = stored?.refreshToken ?? null;
  }
  if (!refreshToken) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SYNC.timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
    });

    const json: (ApiEnvelope<LoginResponse> & { error?: { message: string; code: string } }) | null =
      await res.json().catch(() => null);

    if (!res.ok) {
      if (res.status === 401) {
        await clearSession();
        return false;
      }
      throw new ApiClientError(
        json?.error?.message ?? 'Session refresh failed',
        res.status,
        json?.error?.code ?? 'REFRESH_FAILED',
      );
    }

    const payload = json?.data;
    if (!payload?.token || !payload?.refreshToken || !payload?.user) {
      return false;
    }

    await persistSession(payload.token, payload.refreshToken, payload.user);
    useAuthStore.getState().setTokens(payload.token, payload.refreshToken, payload.user);
    return true;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (controller.signal.aborted) throw new NetworkError('Request timed out');
    throw new NetworkError('No network connection');
  } finally {
    clearTimeout(timer);
  }
}

async function refreshSessionSingleFlight(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = performTokenRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  options: RequestOptions = {},
  hasRetried = false,
): Promise<T> {
  const token = useAuthStore.getState().token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? SYNC.timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const json: (ApiEnvelope<T> & { error?: { message: string; code: string; details?: unknown } }) | null =
      await res.json().catch(() => null);

    if (!res.ok) {
      const err = json?.error;
      if (res.status === 401) {
        if (!hasRetried && !SKIP_REFRESH_PATHS.has(path)) {
          const refreshed = await refreshSessionSingleFlight();
          if (refreshed) {
            return await request<T>(method, path, body, options, true);
          }
        }
        throw new UnauthorizedError(err?.message ?? 'Session expired');
      }
      throw new ApiClientError(
        err?.message ?? `Request failed with status ${res.status}`,
        res.status,
        err?.code ?? 'API_ERROR',
        err?.details,
      );
    }

    if (json && 'data' in json) return json.data as T;
    return json as T;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (controller.signal.aborted) throw new NetworkError('Request timed out');
    throw new NetworkError('No network connection');
  } finally {
    clearTimeout(timer);
  }
}

async function requestWithRetry<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  attempts = 2,
): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try {
      return await request<T>(method, path, body);
    } catch (error) {
      const retryable =
        error instanceof NetworkError ||
        (error instanceof ApiClientError && error.status !== null && error.status >= 500);
      if (retryable && i < attempts - 1) {
        await delay(800 * (i + 1));
        continue;
      }
      throw error;
    }
  }
  throw new NetworkError('Request failed');
}

export interface PresignResult {
  storageKey: string;
  uploadUrl: string;
  permanentUrl: string;
}

export const apiClient = {
  login(email: string, password: string) {
    return request<LoginResponse>('POST', '/auth/login', { email, password });
  },

  logout(refreshToken?: string | null) {
    return request<null>('POST', '/auth/logout', refreshToken ? { refreshToken } : {});
  },

  pull(lastSyncedAt: string | null) {
    return requestWithRetry<SyncPullResult>('POST', '/sync/pull', { lastSyncedAt });
  },

  push(operations: SyncOperation[]) {
    return requestWithRetry<SyncPushResult>('POST', '/sync/push', { operations });
  },

  askCopilot(question: string) {
    return requestWithRetry<AskCopilotResponse>('POST', '/chat/ask', { question });
  },

  getChatHistory() {
    return requestWithRetry<ChatRecord[]>('GET', '/chat/history');
  },

  escalateTask(taskId: string, body: { reason?: string; aiChatId?: string }) {
    return requestWithRetry<unknown>('POST', `/tasks/${taskId}/escalate`, body);
  },

  presignAttachment(taskId: string, body: { fileName: string; fileType: string; fileSize: number }) {
    return requestWithRetry<PresignResult>('POST', `/tasks/${taskId}/attachments/presign`, body);
  },

  confirmAttachment(
    taskId: string,
    body: { storageKey: string; fileName: string; fileType: string; fileSize: number },
  ) {
    return requestWithRetry<Attachment>('POST', `/tasks/${taskId}/attachments/confirm`, body);
  },

  async getAttachmentDownloadUrl(attachmentId: string): Promise<string> {
    const cached = downloadUrlCache.get(attachmentId);
    if (cached && cached.expiresAtMs - Date.now() > 60_000) {
      return cached.url;
    }
    const res = await requestWithRetry<DownloadUrlResponse>(
      'GET',
      `/tasks/attachments/${attachmentId}/url`,
    );
    const expiresAtMs = new Date(res.expiresAt).getTime();
    downloadUrlCache.set(attachmentId, {
      url: res.url,
      expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : Date.now() + 10 * 60_000,
    });
    return res.url;
  },

  clearCaches() {
    downloadUrlCache.clear();
  },
};
