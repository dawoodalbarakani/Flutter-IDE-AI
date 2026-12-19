import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/mcp-oauth';
import {
  getServerWorkspaceSnapshot,
  replaceServerWorkspaceSnapshot,
} from '@/lib/server-workspace-store';
import { getPublicOrigin } from '@/lib/mcp-origin';

function getSameOriginHeaders(req: NextRequest): Record<string, string> {
  const publicOrigin = getPublicOrigin(req);
  const reqOrigin = req.headers.get('origin');
  const allowedOrigin =
    reqOrigin && (reqOrigin === publicOrigin || reqOrigin === req.nextUrl.origin)
      ? reqOrigin
      : publicOrigin;

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getSameOriginHeaders(req) });
}

export async function GET(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'), 'mcp:ide');
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, error_description: auth.description },
      { status: auth.status, headers: getSameOriginHeaders(req) }
    );
  }
  const channel = req.nextUrl.searchParams.get('channel') ?? 'default';
  const snapshot = getServerWorkspaceSnapshot(channel);
  return NextResponse.json({ ok: true, workspace: snapshot }, { headers: getSameOriginHeaders(req) });
}

export async function PUT(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'), 'mcp:ide');
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, error_description: auth.description },
      { status: auth.status, headers: getSameOriginHeaders(req) }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400, headers: getSameOriginHeaders(req) }
    );
  }

  const filesRaw = Array.isArray(body.files) ? body.files : [];
  const files = filesRaw
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .map((f) => ({
      path: String(f.path ?? ''),
      content: String(f.content ?? ''),
    }));

  const channelParam = req.nextUrl.searchParams.get('channel');
  const workspaceKey =
    typeof body.channel === 'string' && body.channel.trim()
      ? body.channel
      : channelParam ?? 'default';
  const resolvedName =
    typeof body.name === 'string'
      ? body.name
      : typeof body.workspaceName === 'string'
        ? body.workspaceName
        : undefined;

  const snapshot = replaceServerWorkspaceSnapshot({
    workspaceKey,
    name: resolvedName,
    pubspecYaml: typeof body.pubspecYaml === 'string' ? body.pubspecYaml : undefined,
    targetStateManagement:
      body.targetStateManagement === 'bloc' ? 'bloc' : 'riverpod',
    files,
  });

  return NextResponse.json({ ok: true, workspace: snapshot }, { headers: getSameOriginHeaders(req) });
}
