import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  API_BASE_URL,
  REFRESH_COOKIE,
  assertSameOrigin,
  clearAuthCookies,
} from '@/lib/server/api';

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid request origin', code: 'CSRF_FORBIDDEN' } },
      { status: 403 },
    );
  }

  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  if (refreshToken) {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    }).catch(() => {});
  }

  const response = NextResponse.json(
    { statusCode: 200, message: 'Logged out', data: null, success: true },
    { status: 200 },
  );
  clearAuthCookies(response);
  return response;
}
