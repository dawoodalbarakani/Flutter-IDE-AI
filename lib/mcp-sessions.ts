import crypto from 'node:crypto';

export interface McpSessionRecord {
  sessionId: string;
  createdAt: string;
  lastActiveAt: string;
  clientName: string;
  protocolVersion: string;
  clientId?: string;
}

export type OAuthAuthMethod = 'none' | 'client_secret_post' | 'client_secret_basic';

export interface RegisteredMcpClient {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: OAuthAuthMethod;
  grant_types: string[];
  response_types: string[];
  scope: string;
  auth_required: true;
  created_at: string;
  mcp_endpoint: string;
  client_secret_salt?: string;
  client_secret_hash?: string;
}

export interface RegisteredMcpClientResponse {
  client_id: string;
  client_secret?: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: OAuthAuthMethod;
  grant_types: string[];
  response_types: string[];
  scope: string;
  auth_required: true;
  created_at: string;
  mcp_endpoint: string;
}

const MAX_RECORDS = 300;

const globalForSessions = globalThis as typeof globalThis & {
  __momkenMcpSessions?: Map<string, McpSessionRecord>;
  __momkenMcpClients?: Map<string, RegisteredMcpClient>;
};

const sessions: Map<string, McpSessionRecord> =
  globalForSessions.__momkenMcpSessions ?? new Map<string, McpSessionRecord>();
const clients: Map<string, RegisteredMcpClient> =
  globalForSessions.__momkenMcpClients ?? new Map<string, RegisteredMcpClient>();
globalForSessions.__momkenMcpSessions = sessions;
globalForSessions.__momkenMcpClients = clients;

export function isValidRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function createMcpSession(
  clientName = 'external-mcp-client',
  protocolVersion = '2024-11-05',
  clientId?: string
): McpSessionRecord {
  if (sessions.size >= MAX_RECORDS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }
  const now = new Date().toISOString();
  const record: McpSessionRecord = {
    sessionId: crypto.randomUUID(),
    createdAt: now,
    lastActiveAt: now,
    clientName: clientName.slice(0, 120),
    protocolVersion,
    clientId,
  };
  sessions.set(record.sessionId, record);
  return record;
}

export function getMcpSession(sessionId: string): McpSessionRecord | null {
  return sessions.get(sessionId) ?? null;
}

export function touchMcpSession(sessionId: string): McpSessionRecord | null {
  const existing = sessions.get(sessionId);
  if (!existing) return null;
  existing.lastActiveAt = new Date().toISOString();
  return existing;
}

export function deleteMcpSession(sessionId: string): boolean {
  return sessions.delete(sessionId);
}

export function listActiveSessions(): McpSessionRecord[] {
  return Array.from(sessions.values());
}

export function registerOAuthMcpClient(input: {
  client_name?: string;
  redirect_uris?: unknown;
  token_endpoint_auth_method?: unknown;
  scope?: unknown;
  mcpEndpoint: string;
}): { ok: true; client: RegisteredMcpClientResponse } | { ok: false; error: string } {
  const clientName =
    typeof input.client_name === 'string' && input.client_name.trim()
      ? input.client_name.trim().slice(0, 100)
      : 'ChatGPT External MCP Client';

  const rawUris = Array.isArray(input.redirect_uris)
    ? input.redirect_uris.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : ['https://chatgpt.com/connector_platform_oauth_redirect'];

  if (rawUris.length === 0) {
    return {
      ok: false,
      error: 'At least one redirect_uri is required.',
    };
  }

  for (const uri of rawUris) {
    if (!isValidRedirectUri(uri)) {
      return {
        ok: false,
        error: `Invalid redirect_uri "${uri}". Must use https:// or http://localhost.`,
      };
    }
  }

  const rawAuthMethod = input.token_endpoint_auth_method;
  const authMethod: OAuthAuthMethod =
    rawAuthMethod === 'client_secret_post' || rawAuthMethod === 'client_secret_basic'
      ? rawAuthMethod
      : 'none';

  const requestedScope =
    typeof input.scope === 'string' && input.scope.trim()
      ? input.scope.trim().slice(0, 160)
      : 'mcp:tools mcp:resources mcp:ide';

  if (clients.size >= MAX_RECORDS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) clients.delete(oldestKey);
  }

  const clientId = `momken_${crypto.randomBytes(12).toString('hex')}`;
  let plainSecret: string | undefined;
  let secretSalt: string | undefined;
  let secretHash: string | undefined;

  if (authMethod !== 'none') {
    plainSecret = `mks_${crypto.randomBytes(24).toString('hex')}`;
    secretSalt = crypto.randomBytes(16).toString('hex');
    secretHash = crypto.scryptSync(plainSecret, secretSalt, 64).toString('hex');
  }

  const record: RegisteredMcpClient = {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: rawUris,
    token_endpoint_auth_method: authMethod,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    scope: requestedScope,
    auth_required: true,
    created_at: new Date().toISOString(),
    mcp_endpoint: input.mcpEndpoint,
    ...(secretSalt && secretHash
      ? { client_secret_salt: secretSalt, client_secret_hash: secretHash }
      : {}),
  };

  clients.set(clientId, record);

  const responseClient: RegisteredMcpClientResponse = {
    client_id: record.client_id,
    ...(plainSecret ? { client_secret: plainSecret } : {}),
    client_name: record.client_name,
    redirect_uris: record.redirect_uris,
    token_endpoint_auth_method: record.token_endpoint_auth_method,
    grant_types: record.grant_types,
    response_types: record.response_types,
    scope: record.scope,
    auth_required: true,
    created_at: record.created_at,
    mcp_endpoint: record.mcp_endpoint,
  };

  return { ok: true, client: responseClient };
}

export function getRegisteredMcpClient(clientId: string): RegisteredMcpClient | null {
  return clients.get(clientId) ?? null;
}

export function listRegisteredMcpClients(): Array<
  Omit<RegisteredMcpClient, 'client_secret_hash' | 'client_secret_salt'>
> {
  return Array.from(clients.values()).map(
    ({ client_secret_hash: _h, client_secret_salt: _s, ...safe }) => safe
  );
}
