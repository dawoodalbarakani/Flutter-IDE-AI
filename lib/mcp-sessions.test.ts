import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMcpSession,
  deleteMcpSession,
  getMcpSession,
  isValidRedirectUri,
  registerOAuthMcpClient,
} from './mcp-sessions';

test('validates redirect URIs safely', () => {
  assert.equal(isValidRedirectUri('https://chatgpt.com/connector_platform_oauth_redirect'), true);
  assert.equal(isValidRedirectUri('http://localhost:3000/callback'), true);
  assert.equal(isValidRedirectUri('javascript:alert(1)'), false);
  assert.equal(isValidRedirectUri('http://evil.example.com/cb'), false);
});

test('registers OAuth 2.1 MCP client with auth_required true and rejects invalid URIs', () => {
  const okRes = registerOAuthMcpClient({
    client_name: 'ChatGPT Flutter Architect',
    redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
    token_endpoint_auth_method: 'none',
    mcpEndpoint: 'https://example.com/api/mcp',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.client.token_endpoint_auth_method, 'none');
    assert.equal(okRes.client.auth_required, true);
    assert.deepEqual(okRes.client.grant_types, ['authorization_code', 'refresh_token']);
    assert.equal(okRes.client.client_id.startsWith('momken_'), true);
  }

  const badRes = registerOAuthMcpClient({
    client_name: 'Bad Client',
    redirect_uris: ['javascript:alert(1)'],
    mcpEndpoint: 'https://example.com/api/mcp',
  });
  assert.equal(badRes.ok, false);
});

test('manages MCP session creation and deletion lifecycle', () => {
  const session = createMcpSession('chatgpt-connector', '2024-11-05');
  assert.ok(getMcpSession(session.sessionId));
  assert.equal(deleteMcpSession(session.sessionId), true);
  assert.equal(getMcpSession(session.sessionId), null);
});
