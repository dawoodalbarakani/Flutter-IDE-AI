import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimInitialWorkspacePasscode,
  computePkceS256Challenge,
  exchangeAuthorizationCode,
  exchangeRefreshToken,
  getOAuthPasscodeStatus,
  inspectJwtAccessToken,
  issueAuthorizationCode,
  resetClaimedPasscodeForTests,
  revokeMcpToken,
  verifyAccessToken,
  verifyWorkspacePasscode,
} from './mcp-oauth';
import { registerOAuthMcpClient } from './mcp-sessions';

test('workspace passcode claims atomically once and verifies constant-time scrypt hashes', () => {
  resetClaimedPasscodeForTests();
  assert.equal(getOAuthPasscodeStatus().mode, 'unclaimed');

  const shortFail = claimInitialWorkspacePasscode('short');
  assert.equal(shortFail.ok, false);

  const okClaim = claimInitialWorkspacePasscode('momken-dev-pass-2026');
  assert.equal(okClaim.ok, true);
  assert.equal(getOAuthPasscodeStatus().mode, 'claimed');
  assert.equal(verifyWorkspacePasscode('momken-dev-pass-2026'), true);
  assert.equal(verifyWorkspacePasscode('wrong-passcode'), false);

  const secondClaim = claimInitialWorkspacePasscode('another-pass-9999');
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) {
    assert.equal(secondClaim.status, 409);
  }
});

test('full OAuth 2.1 PKCE S256 code exchange, scope enforcement, refresh rotation, and revocation', () => {
  const reg = registerOAuthMcpClient({
    client_name: 'ChatGPT OAuth Connector',
    redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
    token_endpoint_auth_method: 'none',
    mcpEndpoint: 'https://example.com/api/mcp',
  });
  assert.equal(reg.ok, true);
  if (!reg.ok) return;

  const verifier = 'momken_flutter_pkce_verifier_string_0123456789abcdef';
  const challenge = computePkceS256Challenge(verifier);

  const authRes = issueAuthorizationCode({
    clientId: reg.client.client_id,
    redirectUri: 'https://chatgpt.com/connector_platform_oauth_redirect',
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    scope: 'mcp:tools mcp:resources',
  });
  assert.equal(authRes.ok, true);
  if (!authRes.ok) return;

  // Wrong verifier must fail and consume the single-use code
  const badVerifier = exchangeAuthorizationCode({
    code: authRes.code,
    clientId: reg.client.client_id,
    redirectUri: 'https://chatgpt.com/connector_platform_oauth_redirect',
    codeVerifier: 'wrong_verifier_string_0123456789abcdefghijklmnopqrstuvwxyz',
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(badVerifier.ok, false);

  // Issue fresh code and exchange properly
  const authRes2 = issueAuthorizationCode({
    clientId: reg.client.client_id,
    redirectUri: 'https://chatgpt.com/connector_platform_oauth_redirect',
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    scope: 'mcp:tools mcp:resources',
  });
  assert.equal(authRes2.ok, true);
  if (!authRes2.ok) return;

  const tokenRes = exchangeAuthorizationCode({
    code: authRes2.code,
    clientId: reg.client.client_id,
    redirectUri: 'https://chatgpt.com/connector_platform_oauth_redirect',
    codeVerifier: verifier,
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(tokenRes.ok, true);
  if (!tokenRes.ok) return;

  const accessCheckTools = verifyAccessToken(
    `Bearer ${tokenRes.tokenResponse.access_token}`,
    'mcp:tools'
  );
  assert.equal(accessCheckTools.ok, true);

  const accessCheckIde = verifyAccessToken(
    `Bearer ${tokenRes.tokenResponse.access_token}`,
    'mcp:ide'
  );
  assert.equal(accessCheckIde.ok, false);
  if (!accessCheckIde.ok) {
    assert.equal(accessCheckIde.status, 403);
  }

  // Refresh token rotation
  const refreshed = exchangeRefreshToken({
    refreshToken: tokenRes.tokenResponse.refresh_token,
    clientId: reg.client.client_id,
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(refreshed.ok, true);
  if (!refreshed.ok) return;

  // Previous refresh token is invalidated immediately
  const replayRefresh = exchangeRefreshToken({
    refreshToken: tokenRes.tokenResponse.refresh_token,
    clientId: reg.client.client_id,
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(replayRefresh.ok, false);

  // Revoking new access token rejects subsequent verification
  assert.equal(revokeMcpToken(refreshed.tokenResponse.access_token), true);
  const afterRevoke = verifyAccessToken(`Bearer ${refreshed.tokenResponse.access_token}`);
  assert.equal(afterRevoke.ok, false);
});

test('supports confidential client_secret_post authentication on token exchange', () => {
  const reg = registerOAuthMcpClient({
    client_name: 'Confidential Enterprise Client',
    redirect_uris: ['http://localhost:3000/callback'],
    token_endpoint_auth_method: 'client_secret_post',
    mcpEndpoint: 'https://example.com/api/mcp',
  });
  assert.equal(reg.ok, true);
  if (!reg.ok) return;
  assert.ok(reg.client.client_secret);

  const verifier = 'confidential_verifier_string_0123456789abcdef_xyz';
  const authRes = issueAuthorizationCode({
    clientId: reg.client.client_id,
    redirectUri: 'http://localhost:3000/callback',
    codeChallenge: computePkceS256Challenge(verifier),
    codeChallengeMethod: 'S256',
  });
  assert.equal(authRes.ok, true);
  if (!authRes.ok) return;

  const missingSecret = exchangeAuthorizationCode({
    code: authRes.code,
    clientId: reg.client.client_id,
    redirectUri: 'http://localhost:3000/callback',
    codeVerifier: verifier,
    clientSecret: null,
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(missingSecret.ok, false);

  const authResOk = issueAuthorizationCode({
    clientId: reg.client.client_id,
    redirectUri: 'http://localhost:3000/callback',
    codeChallenge: computePkceS256Challenge(verifier),
    codeChallengeMethod: 'S256',
  });
  assert.equal(authResOk.ok, true);
  if (!authResOk.ok) return;

  const exchanged = exchangeAuthorizationCode({
    code: authResOk.code,
    clientId: reg.client.client_id,
    redirectUri: 'http://localhost:3000/callback',
    codeVerifier: verifier,
    clientSecret: reg.client.client_secret,
    issuer: 'https://example.com',
    audience: 'https://example.com/api/mcp',
  });
  assert.equal(exchanged.ok, true);
  if (!exchanged.ok) return;
  assert.ok(exchanged.tokenResponse.refresh_token.startsWith('mcpr_v2.'));

  const inspected = inspectJwtAccessToken(exchanged.tokenResponse.access_token);
  assert.ok(inspected);
  assert.equal(inspected?.clientId, reg.client.client_id);
  assert.equal(inspected?.isExpired, false);
});
