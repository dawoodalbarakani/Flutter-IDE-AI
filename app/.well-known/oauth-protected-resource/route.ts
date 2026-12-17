import { NextRequest, NextResponse } from 'next/server';
import { MCP_OAUTH_SCOPES } from '@/lib/mcp-oauth';
import { getPublicOrigin } from '@/lib/mcp-origin';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);

  return NextResponse.json(
    {
      resource: `${origin}/api/mcp`,
      resource_name: 'MOMKEN Flutter Intelligence Engine',
      authorization_servers: [origin],
      authentication: 'oauth2',
      auth_required: true,
      bearer_methods_supported: ['header'],
      scopes_supported: [...MCP_OAUTH_SCOPES],
      registration_endpoint: `${origin}/api/mcp/register`,
      mcp_endpoint: `${origin}/api/mcp`,
      transports: ['streamable-http', 'sse'],
    },
    { headers: CORS_HEADERS }
  );
}
