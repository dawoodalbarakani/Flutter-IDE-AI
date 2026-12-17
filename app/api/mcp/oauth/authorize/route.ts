import { NextRequest, NextResponse } from 'next/server';
import {
  claimInitialWorkspacePasscode,
  getOAuthPasscodeStatus,
  issueAuthorizationCode,
  verifyWorkspacePasscode,
} from '@/lib/mcp-oauth';
import { getRegisteredMcpClient } from '@/lib/mcp-sessions';

export async function GET(req: NextRequest) {
  const clientId = req.nextUrl.searchParams.get('client_id') ?? '';
  const client = clientId ? getRegisteredMcpClient(clientId) : null;
  const status = getOAuthPasscodeStatus();

  return NextResponse.json(
    {
      passcodeStatus: status,
      client: client
        ? {
            client_id: client.client_id,
            client_name: client.client_name,
            redirect_uris: client.redirect_uris,
          }
        : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : '';
  const status = getOAuthPasscodeStatus();

  if (!status.configured) {
    const claim = claimInitialWorkspacePasscode(passcode);
    if (!claim.ok) {
      return NextResponse.json(
        { error: 'access_denied', error_description: claim.error },
        { status: claim.status }
      );
    }
  } else if (!verifyWorkspacePasscode(passcode)) {
    return NextResponse.json(
      { error: 'access_denied', error_description: 'Invalid workspace passcode.' },
      { status: 401 }
    );
  }

  const clientId = String(body.client_id ?? '').trim();
  const redirectUri = String(body.redirect_uri ?? '').trim();
  const codeChallenge = String(body.code_challenge ?? '').trim();
  const codeChallengeMethod = String(body.code_challenge_method ?? 'S256').trim();
  const scope = typeof body.scope === 'string' ? body.scope : undefined;
  const state = typeof body.state === 'string' ? body.state : '';
  const resource = typeof body.resource === 'string' ? body.resource : undefined;

  const issued = issueAuthorizationCode({
    clientId,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    scope,
    resource,
  });

  if (!issued.ok) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: issued.error },
      { status: 400 }
    );
  }

  const redirectUrl = new URL(redirectUri);
  redirectUrl.searchParams.set('code', issued.code);
  if (state) {
    redirectUrl.searchParams.set('state', state);
  }

  return NextResponse.json(
    {
      ok: true,
      code: issued.code,
      state: state || null,
      scope: issued.scopes.join(' '),
      redirectUrl: redirectUrl.toString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
