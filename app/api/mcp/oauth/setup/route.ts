import { NextRequest, NextResponse } from 'next/server';
import {
  claimInitialWorkspacePasscode,
  getOAuthPasscodeStatus,
} from '@/lib/mcp-oauth';

export async function GET() {
  const status = getOAuthPasscodeStatus();
  return NextResponse.json(status, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : '';
  const result = claimInitialWorkspacePasscode(passcode);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { ok: true, ...getOAuthPasscodeStatus() },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
