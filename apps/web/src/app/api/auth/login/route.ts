import { NextResponse } from 'next/server';
import {
  API_BASE_URL,
  assertSameOrigin,
  setAuthCookies,
} from '@/lib/server/api';
import type { ApiEnvelope, SessionUser } from '@/types/api';

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid request origin', code: 'CSRF_FORBIDDEN' } },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid JSON body', code: 'INVALID_JSON' } },
      { status: 400 },
    );
  }

  const backendRes = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const payload = await backendRes.json().catch(() => null);

  if (!backendRes.ok) {
    return NextResponse.json(
      payload ?? { data: null, error: { message: 'Login failed', code: 'LOGIN_FAILED' } },
      { status: backendRes.status },
    );
  }

  const data = (payload as ApiEnvelope<{ token: string; refreshToken: string; user: SessionUser }>)
    .data;

  if (data.user.role !== 'SUPERVISOR') {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: data.refreshToken }),
      cache: 'no-store',
    }).catch(() => {});

    return NextResponse.json(
      {
        data: null,
        error: {
          message: 'Field workers must sign in using the OpsPilot mobile app.',
          code: 'SUPERVISOR_ONLY',
        },
      },
      { status: 403 },
    );
  }

  const response = NextResponse.json(
    { statusCode: 200, message: 'Login successful', data: { user: data.user }, success: true },
    { status: 200 },
  );
  setAuthCookies(response, data.token, data.refreshToken);
  return response;
}
