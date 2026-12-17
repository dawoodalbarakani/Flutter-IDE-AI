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
import { McpOAuthScope, verifyAccessToken } from '@/lib/mcp-oauth';
import { getPublicOrigin } from '@/lib/mcp-origin';
import { runFlutterAiReasoning } from '@/lib/gemini';
import { FlutterEngineClient } from '@/lib/flutter-engine-client';

function createFlutterEngineClient(): FlutterEngineClient | undefined {
  const endpoint = process.env.MOMKEN_FLUTTER_ENGINE_URL?.trim();
  const token = process.env.MOMKEN_FLUTTER_ENGINE_TOKEN?.trim();
  if (!endpoint && !token) return undefined;
  if (!endpoint || !token) {
    throw new Error('Both MOMKEN_FLUTTER_ENGINE_URL and MOMKEN_FLUTTER_ENGINE_TOKEN are required');
  }
  return new FlutterEngineClient(endpoint, token);
}

function getSameOriginCorsHeaders(req: NextRequest): Record<string, string> {
  const publicOrigin = getPublicOrigin(req);
  const reqOrigin = req.headers.get('origin');
  const allowedOrigin =
    reqOrigin && (reqOrigin === publicOrigin || reqOrigin === req.nextUrl.origin)
      ? reqOrigin
      : publicOrigin;

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Last-Event-ID, Authorization',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id, WWW-Authenticate',
    Vary: 'Origin',
  };
}

function unauthorizedResponse(
  req: NextRequest,
  status: 401 | 403,
  error: string,
  description: string,
  requiredScope?: McpOAuthScope
) {
  const origin = getPublicOrigin(req);
  const scopeStr = requiredScope ?? 'mcp:tools mcp:resources mcp:ide';
  const wwwAuth =
    status === 403
      ? `Bearer error="${error}", scope="${scopeStr}", resource_metadata="${origin}/.well-known/oauth-protected-resource"`
      : `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="${scopeStr}"`;

  return NextResponse.json(
    {
      error,
      error_description: description,
      oauth_protected_resource: `${origin}/.well-known/oauth-protected-resource`,
      oauth_authorization_server: `${origin}/.well-known/oauth-authorization-server`,
    },
    {
      status,
      headers: {
        ...getSameOriginCorsHeaders(req),
        'WWW-Authenticate': wwwAuth,
        'Cache-Control': 'no-store',
      },
    }
  );
}

function requiredScopeForMethod(method: string): McpOAuthScope | undefined {
  if (method.startsWith('tools/')) return 'mcp:tools';
  if (method.startsWith('resources/')) return 'mcp:resources';
  if (method.startsWith('notifications/ide/')) return 'mcp:ide';
  return undefined;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getSameOriginCorsHeaders(req),
  });
}

export async function GET(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'));
  if (!auth.ok) {
    return unauthorizedResponse(req, auth.status, auth.error, auth.description);
  }

  const accept = req.headers.get('accept') ?? '';
  const origin = getPublicOrigin(req);
  const corsHeaders = getSameOriginCorsHeaders(req);

  if (accept.includes('text/event-stream')) {
    const session = createMcpSession(
      'oauth-sse-client',
      MCP_SERVER_INFO.protocolVersion,
      auth.claims.clientId
    );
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
              authMode: 'oauth2',
              clientId: auth.claims.clientId,
              scopes: auth.claims.scopes,
              sessionId: session.sessionId,
              toolsCount: MCP_TOOLS.length,
              flutterEngineIntegration: Boolean(
                process.env.MOMKEN_FLUTTER_ENGINE_URL && process.env.MOMKEN_FLUTTER_ENGINE_TOKEN
              ),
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
        ...corsHeaders,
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
      authMode: 'oauth2',
      authRequired: true,
      clientId: auth.claims.clientId,
      scopes: auth.claims.scopes,
      transport: ['streamable-http', 'sse', 'stdio-bridge', 'dart-3-stdio'],
      endpoint: `${origin}/api/mcp`,
      registrationEndpoint: `${origin}/api/mcp/register`,
      discoveryEndpoint: `${origin}/.well-known/oauth-protected-resource`,
      authorizationServerMetadata: `${origin}/.well-known/oauth-authorization-server`,
      toolsCount: MCP_TOOLS.length,
      flutterEngineIntegration: {
        enabled: Boolean(process.env.MOMKEN_FLUTTER_ENGINE_URL && process.env.MOMKEN_FLUTTER_ENGINE_TOKEN),
      },
      activeSessionsCount: listActiveSessions().length,
    },
    { headers: corsHeaders }
  );
}

export async function POST(req: NextRequest) {
  const baseAuth = verifyAccessToken(req.headers.get('authorization'));
  if (!baseAuth.ok) {
    return unauthorizedResponse(req, baseAuth.status, baseAuth.error, baseAuth.description);
  }

  const corsHeaders = getSameOriginCorsHeaders(req);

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
      { status: 400, headers: corsHeaders }
    );
  }

  let flutterEngine: FlutterEngineClient | undefined;
  try {
    flutterEngine = createFlutterEngineClient();
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32002, message: 'MOMKEN Flutter Engine integration configuration is invalid' } },
      { status: 503, headers: corsHeaders }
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
      const reqScope = requiredScopeForMethod(String(rpcReq.method ?? ''));
      if (reqScope && !baseAuth.claims.scopes.includes(reqScope)) {
        return unauthorizedResponse(
          req,
          403,
          'insufficient_scope',
          `Missing required scope: ${reqScope}`,
          reqScope
        );
      }
      if (rpcReq.method === 'initialize' && !issuedSessionId) {
        const clientInfo = (rpcReq.params?.clientInfo as { name?: string } | undefined)?.name;
        issuedSessionId = createMcpSession(
          clientInfo ?? 'oauth-mcp-client',
          '2024-11-05',
          baseAuth.claims.clientId
        ).sessionId;
      }
      const res = await handleMcpJsonRpc(rpcReq, aiExecutor, flutterEngine);
      if (rpcReq.id !== undefined) {
        responses.push(res);
      }
    }

    const headers = new Headers(corsHeaders);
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
      { status: 400, headers: corsHeaders }
    );
  }

  const rpcReq = body as JsonRpcRequest;
  const reqScope = requiredScopeForMethod(String(rpcReq.method ?? ''));
  if (reqScope && !baseAuth.claims.scopes.includes(reqScope)) {
    return unauthorizedResponse(
      req,
      403,
      'insufficient_scope',
      `Missing required scope: ${reqScope}`,
      reqScope
    );
  }

  let sessionId = incomingSessionId;

  if (rpcReq.method === 'initialize') {
    const clientInfo = (rpcReq.params?.clientInfo as { name?: string } | undefined)?.name;
    const session = createMcpSession(
      clientInfo ?? 'oauth-mcp-client',
      '2024-11-05',
      baseAuth.claims.clientId
    );
    sessionId = session.sessionId;
  }

  // Notifications without an id return 202 Accepted per MCP Streamable HTTP spec
  if (rpcReq.id === undefined && rpcReq.method.startsWith('notifications/')) {
    if (rpcReq.method.startsWith('notifications/ide/')) {
      await handleMcpJsonRpc(rpcReq, aiExecutor, flutterEngine);
    }
    const headers = new Headers(corsHeaders);
    if (sessionId) headers.set('Mcp-Session-Id', sessionId);
    return new NextResponse(null, { status: 202, headers });
  }

  const response = await handleMcpJsonRpc(rpcReq, aiExecutor, flutterEngine);
  const headers = new Headers(corsHeaders);
  if (sessionId) {
    headers.set('Mcp-Session-Id', sessionId);
  }

  return NextResponse.json(response, { headers });
}

export async function DELETE(req: NextRequest) {
  const auth = verifyAccessToken(req.headers.get('authorization'));
  if (!auth.ok) {
    return unauthorizedResponse(req, auth.status, auth.error, auth.description);
  }

  const sessionId =
    req.headers.get('mcp-session-id') ?? req.nextUrl.searchParams.get('sessionId') ?? '';
  const deleted = sessionId ? deleteMcpSession(sessionId) : false;

  return NextResponse.json(
    { terminated: deleted, sessionId: sessionId || null },
    { status: 200, headers: getSameOriginCorsHeaders(req) }
  );
}
