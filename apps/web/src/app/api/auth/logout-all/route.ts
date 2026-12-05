import { NextResponse } from 'next/server';
import {
  assertSameOrigin,
  clearAuthCookies,
  fetchBackendWithRefresh,
} from '@/lib/server/api';

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid request origin', code: 'CSRF_FORBIDDEN' } },
      { status: 403 },
    );
  }

  const { response: backendRes } = await fetchBackendWithRefresh('/auth/logout-all', {
    method: 'POST',
  });

  const payload = await backendRes.json().catch(() => null);
  const response = NextResponse.json(
    payload ?? { statusCode: 200, message: 'All sessions revoked', data: null, success: true },
    { status: backendRes.ok ? 200 : backendRes.status },
  );
  clearAuthCookies(response);
  return response;
}
