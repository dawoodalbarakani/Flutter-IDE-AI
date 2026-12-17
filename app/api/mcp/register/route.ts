import { NextRequest, NextResponse } from 'next/server';
import { getPublicOrigin } from '@/lib/mcp-origin';
import {
  listRegisteredMcpClients,
  registerOAuthMcpClient,
} from '@/lib/mcp-sessions';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const clients = listRegisteredMcpClients();
  return NextResponse.json(
    {
      authRequired: true,
      authentication: 'oauth2',
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      registeredCount: clients.length,
      clients,
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (typeof parsed === 'object' && parsed !== null) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json(
      { error: 'invalid_client_metadata', error_description: 'Invalid JSON payload' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const origin = getPublicOrigin(req);
  const result = registerOAuthMcpClient({
    client_name: typeof body.client_name === 'string' ? body.client_name : undefined,
    redirect_uris: body.redirect_uris,
    token_endpoint_auth_method: body.token_endpoint_auth_method,
    scope: body.scope,
    mcpEndpoint: `${origin}/api/mcp`,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: 'invalid_redirect_uri', error_description: result.error },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  return NextResponse.json(result.client, { status: 201, headers: CORS_HEADERS });
}
