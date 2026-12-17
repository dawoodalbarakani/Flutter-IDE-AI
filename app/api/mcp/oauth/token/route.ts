import { NextRequest, NextResponse } from 'next/server';
import {
  exchangeAuthorizationCode,
  exchangeRefreshToken,
} from '@/lib/mcp-oauth';
import { getPublicOrigin } from '@/lib/mcp-origin';

const TOKEN_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TOKEN_HEADERS });
}

function parseBasicAuthHeader(header: string | null): {
  clientId?: string;
  clientSecret?: string;
} {
  if (!header || !header.startsWith('Basic ')) return {};
  try {
    const decoded = Buffer.from(header.slice(6).trim(), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    if (sep === -1) return {};
    return {
      clientId: decodeURIComponent(decoded.slice(0, sep)),
      clientSecret: decodeURIComponent(decoded.slice(sep + 1)),
    };
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? '';
  let params: Record<string, string> = {};

  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const text = await req.text();
      const search = new URLSearchParams(text);
      search.forEach((value, key) => {
        params[key] = value;
      });
    } else {
      const json = (await req.json()) as Record<string, unknown>;
      if (json && typeof json === 'object') {
        for (const [k, v] of Object.entries(json)) {
          if (typeof v === 'string') params[k] = v;
        }
      }
    }
  } catch {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Malformed token request body.' },
      { status: 400, headers: TOKEN_HEADERS }
    );
  }

  const basic = parseBasicAuthHeader(req.headers.get('authorization'));
  const clientId = params.client_id || basic.clientId || '';
  const clientSecret = params.client_secret ?? basic.clientSecret ?? null;
  const grantType = params.grant_type ?? '';
  const origin = getPublicOrigin(req);
  const audience = `${origin}/api/mcp`;

  if (grantType === 'authorization_code') {
    const result = exchangeAuthorizationCode({
      code: params.code ?? '',
      clientId,
      redirectUri: params.redirect_uri ?? '',
      codeVerifier: params.code_verifier ?? '',
      clientSecret,
      issuer: origin,
      audience,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, error_description: result.error_description },
        { status: result.status, headers: TOKEN_HEADERS }
      );
    }

    return NextResponse.json(result.tokenResponse, { headers: TOKEN_HEADERS });
  }

  if (grantType === 'refresh_token') {
    const result = exchangeRefreshToken({
      refreshToken: params.refresh_token ?? '',
      clientId: clientId || undefined,
      clientSecret,
      issuer: origin,
      audience,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, error_description: result.error_description },
        { status: result.status, headers: TOKEN_HEADERS }
      );
    }

    return NextResponse.json(result.tokenResponse, { headers: TOKEN_HEADERS });
  }

  return NextResponse.json(
    {
      error: 'unsupported_grant_type',
      error_description: 'Supported grant_type values: authorization_code, refresh_token.',
    },
    { status: 400, headers: TOKEN_HEADERS }
  );
}
