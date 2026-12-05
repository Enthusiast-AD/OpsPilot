import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { ApiEnvelope, SessionUser } from '@/types/api';

export const API_BASE_URL = (
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3000/api/v1'
).replace(/\/+$/, '');

export const ACCESS_COOKIE = 'opspilot_access';
export const REFRESH_COOKIE = 'opspilot_refresh';

const IS_PROD = process.env.NODE_ENV === 'production';

export function setAuthCookies(
  response: NextResponse,
  token: string,
  refreshToken: string,
): void {
  response.cookies.set(ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    path: '/',
    maxAge: 15 * 60,
  });
  response.cookies.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    path: '/',
    maxAge: 0,
  });
}

export function assertSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export interface BackendCallResult {
  response: Response;
  rotatedTokens: { token: string; refreshToken: string } | null;
  cleared: boolean;
}

export async function refreshWithBackend(
  refreshToken: string,
): Promise<{ token: string; refreshToken: string; user: SessionUser } | null> {
  const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
    cache: 'no-store',
  });

  if (!refreshRes.ok) {
    return null;
  }

  const json = (await refreshRes.json().catch(() => null)) as ApiEnvelope<{
    token: string;
    refreshToken: string;
    user: SessionUser;
  }> | null;

  if (!json?.data?.token || !json.data.refreshToken || !json.data.user) {
    return null;
  }

  return json.data;
}

export async function fetchBackendWithRefresh(
  backendPath: string,
  init: RequestInit = {},
): Promise<BackendCallResult> {
  const cookieStore = await cookies();
  let accessToken = cookieStore.get(ACCESS_COOKIE)?.value ?? null;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value ?? null;
  let rotatedTokens: { token: string; refreshToken: string } | null = null;

  if (!accessToken && refreshToken) {
    const refreshed = await refreshWithBackend(refreshToken);
    if (!refreshed) {
      return {
        response: new Response(
          JSON.stringify({
            data: null,
            error: { message: 'Session expired', code: 'UNAUTHORIZED' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
        rotatedTokens: null,
        cleared: true,
      };
    }
    accessToken = refreshed.token;
    rotatedTokens = { token: refreshed.token, refreshToken: refreshed.refreshToken };
  }

  const headers = new Headers(init.headers);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const firstRes = await fetch(`${API_BASE_URL}${backendPath}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (firstRes.status !== 401 || !refreshToken || rotatedTokens) {
    return {
      response: firstRes,
      rotatedTokens,
      cleared: firstRes.status === 401,
    };
  }

  const refreshed = await refreshWithBackend(refreshToken);
  if (!refreshed) {
    return {
      response: firstRes,
      rotatedTokens: null,
      cleared: true,
    };
  }

  const retryHeaders = new Headers(init.headers);
  retryHeaders.set('Authorization', `Bearer ${refreshed.token}`);

  const retryRes = await fetch(`${API_BASE_URL}${backendPath}`, {
    ...init,
    headers: retryHeaders,
    cache: 'no-store',
  });

  return {
    response: retryRes,
    rotatedTokens: { token: refreshed.token, refreshToken: refreshed.refreshToken },
    cleared: retryRes.status === 401,
  };
}

export type ServerSessionResult =
  | { status: 'authenticated'; user: SessionUser }
  | { status: 'needs_refresh' }
  | { status: 'unauthenticated' };

export async function getServerSession(): Promise<ServerSessionResult> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return { status: 'unauthenticated' };
  }

  if (!accessToken && refreshToken) {
    return { status: 'needs_refresh' };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return refreshToken ? { status: 'needs_refresh' } : { status: 'unauthenticated' };
    }

    if (!res.ok) {
      return { status: 'unauthenticated' };
    }

    const json = (await res.json().catch(() => null)) as ApiEnvelope<SessionUser> | null;
    const user = json?.data;
    if (!user || user.role !== 'SUPERVISOR') {
      return { status: 'unauthenticated' };
    }

    return { status: 'authenticated', user };
  } catch {
    return { status: 'unauthenticated' };
  }
}
