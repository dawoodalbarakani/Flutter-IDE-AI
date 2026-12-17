import { NextRequest, NextResponse } from 'next/server';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const configured = process.env.APP_URL;
  const origin =
    configured && configured !== 'MY_APP_URL'
      ? configured.replace(/\/+$/, '')
      : req.nextUrl.origin;

  return NextResponse.json(
    {
      resource: `${origin}/api/mcp`,
      authentication: 'none',
      auth_required: false,
      registration_endpoint: `${origin}/api/mcp/register`,
      mcp_endpoint: `${origin}/api/mcp`,
      transports: ['streamable-http', 'sse'],
      bearer_methods_supported: [],
    },
    { headers: CORS_HEADERS }
  );
}
