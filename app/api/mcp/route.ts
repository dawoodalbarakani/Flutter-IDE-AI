import { NextRequest, NextResponse } from 'next/server';
import {
  handleMcpJsonRpc,
  JsonRpcRequest,
  MCP_SERVER_INFO,
  MCP_TOOLS,
} from '@/lib/mcp-protocol';
import {
  createMcpSession,
  deleteMcpSession,
  listActiveSessions,
  touchMcpSession,
} from '@/lib/mcp-sessions';
import { runFlutterAiReasoning } from '@/lib/gemini';

const PUBLIC_MCP_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Last-Event-ID, Authorization',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

function getPublicOrigin(req: NextRequest): string {
  const configured = process.env.APP_URL;
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  return req.nextUrl.origin;
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: PUBLIC_MCP_CORS_HEADERS,
  });
}

export async function GET(req: NextRequest) {
  const accept = req.headers.get('accept') ?? '';
  const origin = getPublicOrigin(req);

  if (accept.includes('text/event-stream')) {
    const session = createMcpSession('sse-external-client', MCP_SERVER_INFO.protocolVersion);
    const encoder = new TextEncoder();
    let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const endpointUrl = `${origin}/api/mcp?sessionId=${session.sessionId}`;
        controller.enqueue(encoder.encode(`event: endpoint\ndata: ${endpointUrl}\n\n`));
        controller.enqueue(
          encoder.encode(
            `event: serverInfo\ndata: ${JSON.stringify({
              ...MCP_SERVER_INFO,
              authMode: 'none',
              sessionId: session.sessionId,
              toolsCount: MCP_TOOLS.length,
            })}\n\n`
          )
        );

        keepAliveTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': keepalive\n\n'));
          } catch {
            if (keepAliveTimer) clearInterval(keepAliveTimer);
          }
        }, 15000);

        req.signal.addEventListener('abort', () => {
          if (keepAliveTimer) clearInterval(keepAliveTimer);
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        });
      },
      cancel() {
        if (keepAliveTimer) clearInterval(keepAliveTimer);
      },
    });

    return new NextResponse(stream, {
      headers: {
        ...PUBLIC_MCP_CORS_HEADERS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Mcp-Session-Id': session.sessionId,
      },
    });
  }

  return NextResponse.json(
    {
      server: MCP_SERVER_INFO,
      authMode: 'none',
      authRequired: false,
      transport: ['streamable-http', 'sse', 'stdio-bridge', 'dart-3-stdio'],
      endpoint: `${origin}/api/mcp`,
      registrationEndpoint: `${origin}/api/mcp/register`,
      discoveryEndpoint: `${origin}/.well-known/oauth-protected-resource`,
      toolsCount: MCP_TOOLS.length,
      activeSessionsCount: listActiveSessions().length,
    },
    { headers: PUBLIC_MCP_CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: Invalid JSON payload' },
      },
      { status: 400, headers: PUBLIC_MCP_CORS_HEADERS }
    );
  }

  const incomingSessionId =
    req.headers.get('mcp-session-id') ?? req.nextUrl.searchParams.get('sessionId');
  if (incomingSessionId) {
    touchMcpSession(incomingSessionId);
  }

  const aiExecutor = async (toolName: string, args: Record<string, unknown>) => {
    try {
      if (toolName === 'generate_flutter_tests') {
        const targetCode = String(args.targetCode ?? '');
        const framework = String(args.framework ?? 'widget_test');
        return await runFlutterAiReasoning(
          `Generate a complete, compilable ${framework} test file in Dart 3 for the following Flutter/Dart module. Include edge cases, loading/error states, and mocktail setup if needed:\n\n\`\`\`dart\n${targetCode.slice(0, 8000)}\n\`\`\``
        );
      }
      return null;
    } catch {
      return null;
    }
  };

  // Support JSON-RPC 2.0 batch requests
  if (Array.isArray(body)) {
    const responses = [];
    let issuedSessionId = incomingSessionId;

    for (const item of body) {
      if (typeof item !== 'object' || item === null) continue;
      const rpcReq = item as JsonRpcRequest;
      if (rpcReq.method === 'initialize' && !issuedSessionId) {
        const clientInfo = (rpcReq.params?.clientInfo as { name?: string } | undefined)?.name;
        issuedSessionId = createMcpSession(clientInfo ?? 'chatgpt-external-client').sessionId;
      }
      const res = await handleMcpJsonRpc(rpcReq, aiExecutor);
      if (rpcReq.id !== undefined) {
        responses.push(res);
      }
    }

    const headers = new Headers(PUBLIC_MCP_CORS_HEADERS);
    if (issuedSessionId) headers.set('Mcp-Session-Id', issuedSessionId);

    if (responses.length === 0) {
      return new NextResponse(null, { status: 202, headers });
    }
    return NextResponse.json(responses, { headers });
  }

  if (typeof body !== 'object' || body === null) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC request object' },
      },
      { status: 400, headers: PUBLIC_MCP_CORS_HEADERS }
    );
  }

  const rpcReq = body as JsonRpcRequest;
  let sessionId = incomingSessionId;

  if (rpcReq.method === 'initialize') {
    const clientInfo = (rpcReq.params?.clientInfo as { name?: string } | undefined)?.name;
    const session = createMcpSession(clientInfo ?? 'chatgpt-external-client');
    sessionId = session.sessionId;
  }

  // Notifications without an id return 202 Accepted per MCP Streamable HTTP spec
  if (rpcReq.id === undefined && rpcReq.method.startsWith('notifications/')) {
    const headers = new Headers(PUBLIC_MCP_CORS_HEADERS);
    if (sessionId) headers.set('Mcp-Session-Id', sessionId);
    return new NextResponse(null, { status: 202, headers });
  }

  const response = await handleMcpJsonRpc(rpcReq, aiExecutor);
  const headers = new Headers(PUBLIC_MCP_CORS_HEADERS);
  if (sessionId) {
    headers.set('Mcp-Session-Id', sessionId);
  }

  return NextResponse.json(response, { headers });
}

export async function DELETE(req: NextRequest) {
  const sessionId =
    req.headers.get('mcp-session-id') ?? req.nextUrl.searchParams.get('sessionId') ?? '';
  const deleted = sessionId ? deleteMcpSession(sessionId) : false;

  return NextResponse.json(
    { terminated: deleted, sessionId: sessionId || null },
    { status: 200, headers: PUBLIC_MCP_CORS_HEADERS }
  );
}
