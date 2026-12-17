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
