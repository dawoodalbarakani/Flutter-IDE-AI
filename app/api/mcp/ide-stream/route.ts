import { NextRequest, NextResponse } from 'next/server';
import {
  acknowledgeIdeEvent,
  clearIdeChannel,
  getIdeChannelHistory,
  IdeRealtimeEvent,
  publishIdeEvent,
  sanitizeChannelId,
  subscribeIdeChannel,
} from '@/lib/ide-realtime-bus';
import { verifyAccessToken } from '@/lib/mcp-oauth';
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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Last-Event-ID, Authorization',
    'Access-Control-Expose-Headers': 'WWW-Authenticate',
    Vary: 'Origin',
  };
}

function unauthorizedStreamResponse(
  req: NextRequest,
  status: 401 | 403,
  error: string,
  description: string
) {
  const origin = getPublicOrigin(req);
  return NextResponse.json(
    { error, error_description: description },
    {
      status,
      headers: {
        ...getSameOriginHeaders(req),
        'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="mcp:ide"`,
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getSameOriginHeaders(req) });
}

function encodeSseEvent(event: IdeRealtimeEvent): string {
  return `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export async function GET(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'), 'mcp:ide');
  if (!auth.ok) {
    return unauthorizedStreamResponse(req, auth.status, auth.error, auth.description);
  }

  const channel = sanitizeChannelId(req.nextUrl.searchParams.get('channel'));
  const lastIdRaw =
    req.headers.get('last-event-id') ?? req.nextUrl.searchParams.get('sinceSeq') ?? '0';
  const sinceSeq = Math.max(0, Number.parseInt(lastIdRaw, 10) || 0);

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const history = getIdeChannelHistory(channel, sinceSeq);
      controller.enqueue(
        encoder.encode(
          `event: connected\ndata: ${JSON.stringify({
            channel,
            clientId: auth.claims.clientId,
            replayedCount: history.length,
            connectedAt: new Date().toISOString(),
          })}\n\n`
        )
      );

      for (const evt of history) {
        controller.enqueue(encoder.encode(encodeSseEvent(evt)));
      }

      unsubscribe = subscribeIdeChannel(channel, (evt) => {
        try {
          controller.enqueue(encoder.encode(encodeSseEvent(evt)));
        } catch {
          if (unsubscribe) unsubscribe();
        }
      });

      keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          if (keepAliveTimer) clearInterval(keepAliveTimer);
        }
      }, 15000);

      req.signal.addEventListener('abort', () => {
        if (keepAliveTimer) clearInterval(keepAliveTimer);
        if (unsubscribe) unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      });
    },
    cancel() {
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (unsubscribe) unsubscribe();
    },
  });

  return new NextResponse(stream, {
    headers: {
      ...getSameOriginHeaders(req),
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'), 'mcp:ide');
  if (!auth.ok) {
    return unauthorizedStreamResponse(req, auth.status, auth.error, auth.description);
  }

  const corsHeaders = getSameOriginHeaders(req);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body' },
      { status: 400, headers: corsHeaders }
    );
  }

  const channel = sanitizeChannelId(typeof body.channel === 'string' ? body.channel : 'default');
  const action = String(body.action ?? 'publish');

  if (action === 'ack') {
    const targetEventId = String(body.targetEventId ?? '').trim();
    const ackAction = body.decision === 'dismissed' ? 'dismissed' : 'applied';
    const filePath = String(body.filePath ?? 'lib/main.dart').slice(0, 260);
    if (!targetEventId) {
      return NextResponse.json(
        { error: 'targetEventId is required' },
        { status: 400, headers: corsHeaders }
      );
    }
    const ackEvent = acknowledgeIdeEvent(channel, targetEventId, ackAction, filePath);
    if (!ackEvent) {
      return NextResponse.json(
        { error: 'Target suggestion event not found on channel' },
        { status: 404, headers: corsHeaders }
      );
    }
    return NextResponse.json({ ok: true, event: ackEvent }, { headers: corsHeaders });
  }

  if (action === 'clear') {
    const clearedCount = clearIdeChannel(channel);
    return NextResponse.json({ ok: true, channel, clearedCount }, { headers: corsHeaders });
  }

  if (action === 'publish') {
    const type = String(body.type ?? '');
    if (
      type !== 'code_suggestion' &&
      type !== 'null_safety_highlight' &&
      type !== 'performance_tip'
    ) {
      return NextResponse.json(
        { error: 'Unsupported IDE event type' },
        { status: 400, headers: corsHeaders }
      );
    }
    const payload =
      body.payload && typeof body.payload === 'object'
        ? (body.payload as Record<string, unknown>)
        : {};
    const event = publishIdeEvent(
      channel,
      type,
      payload as unknown as IdeRealtimeEvent['payload']
    );
    return NextResponse.json({ ok: true, event }, { status: 201, headers: corsHeaders });
  }

  return NextResponse.json(
    { error: 'Unsupported action' },
    { status: 400, headers: corsHeaders }
  );
}
