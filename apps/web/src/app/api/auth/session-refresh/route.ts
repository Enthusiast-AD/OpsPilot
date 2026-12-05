import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  refreshWithBackend,
  setAuthCookies,
} from '@/lib/server/api';

function resolveSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const safeNext = resolveSafeNextPath(request.nextUrl.searchParams.get('next'));
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  if (!refreshToken) {
    const loginRes = NextResponse.redirect(new URL('/login', request.url));
    clearAuthCookies(loginRes);
    return loginRes;
  }

  const refreshed = await refreshWithBackend(refreshToken);
  if (!refreshed || refreshed.user.role !== 'SUPERVISOR') {
    const loginRes = NextResponse.redirect(new URL('/login', request.url));
    clearAuthCookies(loginRes);
    return loginRes;
  }

  const targetRes = NextResponse.redirect(new URL(safeNext, request.url));
  setAuthCookies(targetRes, refreshed.token, refreshed.refreshToken);
  return targetRes;
}
