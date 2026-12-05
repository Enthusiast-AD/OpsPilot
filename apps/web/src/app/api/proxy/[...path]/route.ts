import { NextResponse, type NextRequest } from 'next/server';
import {
  assertSameOrigin,
  clearAuthCookies,
  fetchBackendWithRefresh,
  setAuthCookies,
} from '@/lib/server/api';

const ALLOWED_ROOT_SEGMENTS = new Set(['tasks', 'escalations', 'documents', 'users', 'chat']);

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const firstSegment = path[0];

  if (
    !firstSegment ||
    !ALLOWED_ROOT_SEGMENTS.has(firstSegment) ||
    path.some((seg) => seg === '..' || seg.includes('\\'))
  ) {
    return NextResponse.json(
      { data: null, error: { message: 'Forbidden proxy path', code: 'FORBIDDEN' } },
      { status: 403 },
    );
  }

  if (request.method !== 'GET' && !assertSameOrigin(request)) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid request origin', code: 'CSRF_FORBIDDEN' } },
      { status: 403 },
    );
  }

  const backendPath = `/${path.join('/')}${request.nextUrl.search}`;
  const init: RequestInit = { method: request.method };

  if (request.method !== 'GET' && request.method !== 'DELETE') {
    const bodyText = await request.text();
    if (bodyText.length > 0) {
      init.body = bodyText;
      init.headers = { 'Content-Type': 'application/json' };
    }
  }

  const { response: backendRes, rotatedTokens, cleared } = await fetchBackendWithRefresh(
    backendPath,
    init,
  );

  const payload = await backendRes.json().catch(() => null);
  const response = NextResponse.json(
    payload ?? {
      data: null,
      error: { message: 'Invalid response from API server', code: 'BAD_GATEWAY' },
    },
    { status: backendRes.status },
  );

  if (rotatedTokens) {
    setAuthCookies(response, rotatedTokens.token, rotatedTokens.refreshToken);
  } else if (cleared) {
    clearAuthCookies(response);
  }

  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}
