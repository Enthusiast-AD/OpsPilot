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

  const backendRes = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const payload = await backendRes.json().catch(() => null);
  if (!backendRes.ok) {
    return NextResponse.json(
      payload ?? { data: null, error: { message: 'Sign up failed', code: 'SIGNUP_FAILED' } },
      { status: backendRes.status },
    );
  }

  const data = (payload as ApiEnvelope<{ token: string; refreshToken: string; user: SessionUser }>)
    .data;

  const response = NextResponse.json(
    {
      statusCode: 201,
      message: 'Organization created successfully',
      data: { user: data.user },
      success: true,
    },
    { status: 201 },
  );
  setAuthCookies(response, data.token, data.refreshToken);
  return response;
}
