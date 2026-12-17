import crypto from 'node:crypto';

export interface McpSessionRecord {
  sessionId: string;
  createdAt: string;
  lastActiveAt: string;
  clientName: string;
  protocolVersion: string;
}

export interface RegisteredMcpClient {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: 'none';
  grant_types: string[];
  auth_required: false;
  created_at: string;
  mcp_endpoint: string;
}

const MAX_RECORDS = 300;
const sessions = new Map<string, McpSessionRecord>();
const clients = new Map<string, RegisteredMcpClient>();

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
  protocolVersion = '2024-11-05'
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

export function registerPublicMcpClient(input: {
  client_name?: string;
  redirect_uris?: unknown;
  mcpEndpoint: string;
}): { ok: true; client: RegisteredMcpClient } | { ok: false; error: string } {
  const clientName =
    typeof input.client_name === 'string' && input.client_name.trim()
      ? input.client_name.trim().slice(0, 100)
      : 'ChatGPT External MCP Client';

  const rawUris = Array.isArray(input.redirect_uris)
    ? input.redirect_uris.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : ['https://chatgpt.com/connector_platform_oauth_redirect'];

  for (const uri of rawUris) {
    if (!isValidRedirectUri(uri)) {
      return {
        ok: false,
        error: `Invalid redirect_uri "${uri}". Must use https:// or http://localhost.`,
      };
    }
  }

  if (clients.size >= MAX_RECORDS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) clients.delete(oldestKey);
  }

  const clientId = `momken_${crypto.randomBytes(12).toString('hex')}`;
  const client: RegisteredMcpClient = {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: rawUris,
    token_endpoint_auth_method: 'none',
    grant_types: ['none'],
    auth_required: false,
    created_at: new Date().toISOString(),
    mcp_endpoint: input.mcpEndpoint,
  };

  clients.set(clientId, client);
  return { ok: true, client };
}

export function listRegisteredMcpClients(): RegisteredMcpClient[] {
  return Array.from(clients.values());
}
