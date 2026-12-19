export interface OAuthSessionCredentials {
  accessToken: string;
  refreshToken: string;
  clientId: string;
  scopes: string[];
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function generateBrowserPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const randomBytes = new Uint8Array(48);
  crypto.getRandomValues(randomBytes);
  const verifier = toBase64Url(randomBytes);
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const challenge = toBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

export async function authorizeWorkbenchOAuth2(params: {
  passcode: string;
  clientName?: string;
}): Promise<OAuthSessionCredentials> {
  const redirectUri = `${window.location.origin}/oauth/callback`;
  const regRes = await fetch('/api/mcp/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: params.clientName ?? 'MOMKEN Workbench UI',
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools mcp:resources mcp:ide',
    }),
  });
  const regJson = await regRes.json();
  if (!regRes.ok || !regJson?.client_id) {
    throw new Error(regJson?.error_description || 'OAuth client registration failed.');
  }

  const { verifier, challenge } = await generateBrowserPkcePair();
  const state = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));

  const authRes = await fetch('/api/mcp/oauth/authorize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: regJson.client_id,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      scope: 'mcp:tools mcp:resources mcp:ide',
      state,
      passcode: params.passcode,
    }),
  });
  const authJson = await authRes.json();
  if (!authRes.ok || !authJson?.code) {
    throw new Error(authJson?.error_description || 'Workspace authorization denied.');
  }

  const tokenRes = await fetch('/api/mcp/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: authJson.code,
      client_id: regJson.client_id,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }).toString(),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error_description || 'OAuth token exchange failed.');
  }

  return {
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token,
    clientId: regJson.client_id,
    scopes: String(tokenJson.scope ?? 'mcp:tools mcp:resources mcp:ide')
      .split(/\s+/)
      .filter(Boolean),
  };
}

export interface BrowserJwtDebugClaims {
  sub: string;
  clientId: string;
  scopes: string[];
  jti: string;
  iat: number;
  exp: number;
  remainingSeconds: number;
  isExpired: boolean;
}

export function decodeJwtClaimsForDebug(token: string | null | undefined): BrowserJwtDebugClaims | null {
  if (!token) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const jsonStr = atob(normalized + pad);
    const payload = JSON.parse(jsonStr) as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);
    const exp = typeof payload.exp === 'number' ? payload.exp : 0;
    const iat = typeof payload.iat === 'number' ? payload.iat : 0;
    return {
      sub: typeof payload.sub === 'string' ? payload.sub : 'workspace-owner',
      clientId: typeof payload.client_id === 'string' ? payload.client_id : 'unknown',
      scopes: typeof payload.scope === 'string' ? payload.scope.split(/\s+/).filter(Boolean) : [],
      jti: typeof payload.jti === 'string' ? payload.jti : 'unknown',
      iat,
      exp,
      remainingSeconds: Math.max(0, exp - nowSec),
      isExpired: exp <= nowSec,
    };
  } catch {
    return null;
  }
}

export async function refreshBrowserOAuthSession(
  current: OAuthSessionCredentials
): Promise<OAuthSessionCredentials> {
  const tokenRes = await fetch('/api/mcp/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken,
      client_id: current.clientId,
    }).toString(),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error_description || 'Refresh token rotation failed.');
  }
  return {
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token || current.refreshToken,
    clientId: current.clientId,
    scopes: String(tokenJson.scope ?? current.scopes.join(' '))
      .split(/\s+/)
      .filter(Boolean),
  };
}

