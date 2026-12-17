import { NextRequest, NextResponse } from 'next/server';
import { revokeMcpToken } from '@/lib/mcp-oauth';

const REVOKE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: REVOKE_HEADERS });
}

export async function POST(req: NextRequest) {
  let token = '';
  const contentType = req.headers.get('content-type') ?? '';
  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const form = new URLSearchParams(await req.text());
      token = form.get('token') ?? '';
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      token = typeof body.token === 'string' ? body.token : '';
    }
  } catch {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400, headers: REVOKE_HEADERS });
  }

  const revoked = token ? revokeMcpToken(token) : false;
  return NextResponse.json({ ok: true, revoked }, { headers: REVOKE_HEADERS });
}
