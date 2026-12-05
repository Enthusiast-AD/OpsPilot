import { NextResponse } from 'next/server';
import { API_BASE_URL, assertSameOrigin } from '@/lib/server/api';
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

  const backendRes = await fetch(`${API_BASE_URL}/auth/accept-invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const payload = await backendRes.json().catch(() => null);
  if (!backendRes.ok) {
    return NextResponse.json(
      payload ?? { data: null, error: { message: 'Could not accept invite', code: 'INVITE_ERROR' } },
      { status: backendRes.status },
    );
  }

  const data = (payload as ApiEnvelope<{ user: SessionUser }>).data;

  return NextResponse.json(
    {
      statusCode: 201,
      message: 'Invite accepted successfully',
      data: { accepted: true, user: data.user },
      success: true,
    },
    { status: 201 },
  );
}
