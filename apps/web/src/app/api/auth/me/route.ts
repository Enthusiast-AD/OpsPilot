import { NextResponse } from 'next/server';
import {
  clearAuthCookies,
  fetchBackendWithRefresh,
  setAuthCookies,
} from '@/lib/server/api';

export async function GET() {
  const { response: backendRes, rotatedTokens, cleared } = await fetchBackendWithRefresh(
    '/auth/me',
    { method: 'GET' },
  );

  const payload = await backendRes.json().catch(() => null);
  const response = NextResponse.json(
    payload ?? { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
    { status: backendRes.status },
  );

  if (rotatedTokens) {
    setAuthCookies(response, rotatedTokens.token, rotatedTokens.refreshToken);
  } else if (cleared) {
    clearAuthCookies(response);
  }

  return response;
}
