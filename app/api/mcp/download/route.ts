import { NextRequest, NextResponse } from 'next/server';
import { generateStandaloneMcpServerScript } from '@/lib/mcp-protocol';

export async function GET(req: NextRequest) {
  const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
    ? process.env.APP_URL
    : req.nextUrl.origin;

  const script = generateStandaloneMcpServerScript(origin);

  return new NextResponse(script, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Content-Disposition': 'attachment; filename="momken-flutter-mcp.mjs"',
      'Cache-Control': 'no-store',
    },
  });
}
