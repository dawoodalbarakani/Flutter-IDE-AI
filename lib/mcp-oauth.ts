import crypto from 'node:crypto';
import { getRegisteredMcpClient, isValidRedirectUri, RegisteredMcpClient } from './mcp-sessions';

export const MCP_OAUTH_SCOPES = ['mcp:tools', 'mcp:resources', 'mcp:ide'] as const;
export type McpOAuthScope = (typeof MCP_OAUTH_SCOPES)[number];

interface AuthCodeRecord {
  code: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  scopes: McpOAuthScope[];
  resource?: string;
  subject: string;
  expiresAtMs: number;
}

interface RefreshTokenRecord {
  tokenHash: string;
  clientId: string;
  scopes: McpOAuthScope[];
  subject: string;
  resource?: string;
  expiresAtMs: number;
}

interface ClaimedPasscodeRecord {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

interface OAuthStateStore {
  signingSecret: Buffer;
  authCodes: Map<string, AuthCodeRecord>;
  refreshTokens: Map<string, RefreshTokenRecord>;
  revokedJtis: Map<string, number>;
  claimedPasscode: ClaimedPasscodeRecord | null;
}

const MAX_CODES = 500;
const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_TTL_SEC = 60 * 60; // 1 hour
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const globalForOAuth = globalThis as typeof globalThis & {
  __momkenMcpOAuthState?: OAuthStateStore;
};

function getState(): OAuthStateStore {
  if (!globalForOAuth.__momkenMcpOAuthState) {
    const envSecret = process.env.MCP_OAUTH_SIGNING_SECRET?.trim();
    const signingSecret = envSecret
      ? crypto.createHash('sha256').update(envSecret).digest()
      : crypto.randomBytes(32);

    globalForOAuth.__momkenMcpOAuthState = {
      signingSecret,
      authCodes: new Map(),
      refreshTokens: new Map(),
      revokedJtis: new Map(),
      claimedPasscode: null,
    };
  }
  return globalForOAuth.__momkenMcpOAuthState;
}

function base64UrlEncode(buf: Buffer | string): string {
  const raw = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return raw.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Buffer {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function constantTimeEqualsString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getOAuthPasscodeStatus(): {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
} {
  const envPass = process.env.MCP_OAUTH_PASSCODE?.trim();
  if (envPass) {
    return { configured: true, mode: 'env' };
  }
  if (getState().claimedPasscode) {
    return { configured: true, mode: 'claimed' };
  }
  return { configured: false, mode: 'unclaimed' };
}

export function claimInitialWorkspacePasscode(
  passcode: string
): { ok: true } | { ok: false; error: string; status: number } {
  const status = getOAuthPasscodeStatus();
  if (status.configured) {
    return {
      ok: false,
      status: 409,
      error: 'Workspace passcode is already configured.',
    };
  }

  const trimmed = passcode.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'Passcode must be between 8 and 128 characters.',
    };
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(trimmed, saltHex, 64).toString('hex');
  getState().claimedPasscode = {
    saltHex,
    hashHex,
    claimedAt: new Date().toISOString(),
  };
  return { ok: true };
}

export function verifyWorkspacePasscode(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const envPass = process.env.MCP_OAUTH_PASSCODE?.trim();
  if (envPass) {
    const hashA = crypto.createHash('sha256').update(trimmed).digest();
    const hashB = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(hashA, hashB);
  }

  const claimed = getState().claimedPasscode;
  if (!claimed) return false;

  const derived = crypto.scryptSync(trimmed, claimed.saltHex, 64);
  const stored = Buffer.from(claimed.hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

/** Test-only helper to reset claimed passcode in isolated unit test runs */
export function resetClaimedPasscodeForTests(): void {
  getState().claimedPasscode = null;
}

export function parseAndValidateScopes(raw?: string | null): {
  ok: true;
  scopes: McpOAuthScope[];
} | {
  ok: false;
  error: string;
} {
  if (!raw || !raw.trim()) {
    return { ok: true, scopes: [...MCP_OAUTH_SCOPES] };
  }
  const parts = raw
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const valid: McpOAuthScope[] = [];
  for (const part of parts) {
    if (!MCP_OAUTH_SCOPES.includes(part as McpOAuthScope)) {
      return { ok: false, error: `Unsupported scope: ${part}` };
    }
    if (!valid.includes(part as McpOAuthScope)) {
      valid.push(part as McpOAuthScope);
    }
  }
  return { ok: true, scopes: valid };
}

export function computePkceS256Challenge(verifier: string): string {
  const digest = crypto.createHash('sha256').update(verifier, 'ascii').digest();
  return base64UrlEncode(digest);
}

export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(codeVerifier)) {
    return false;
  }
  const expected = computePkceS256Challenge(codeVerifier);
  return constantTimeEqualsString(expected, codeChallenge);
}

export function hashClientSecret(secret: string, saltHex?: string): {
  saltHex: string;
  hashHex: string;
} {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { saltHex: salt, hashHex };
}

export function verifyClientSecret(client: RegisteredMcpClient, secret?: string | null): boolean {
  if (client.token_endpoint_auth_method === 'none') {
    return true;
  }
  if (!secret || !client.client_secret_hash || !client.client_secret_salt) {
    return false;
  }
  const derived = crypto.scryptSync(secret, client.client_secret_salt, 64);
  const stored = Buffer.from(client.client_secret_hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function issueAuthorizationCode(input: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope?: string;
  resource?: string;
  subject?: string;
}): { ok: true; code: string; scopes: McpOAuthScope[] } | { ok: false; error: string } {
  const client = getRegisteredMcpClient(input.clientId);
  if (!client) {
    return { ok: false, error: 'Unknown client_id. Register client first at /api/mcp/register.' };
  }

  if (!isValidRedirectUri(input.redirectUri) || !client.redirect_uris.includes(input.redirectUri)) {
    return { ok: false, error: 'redirect_uri does not match registered client redirect_uris.' };
  }

  if (input.codeChallengeMethod !== 'S256' || !/^[A-Za-z0-9\-_]{43,128}$/.test(input.codeChallenge)) {
    return { ok: false, error: 'OAuth 2.1 requires PKCE code_challenge_method=S256 and a valid code_challenge.' };
  }

  const scopeResult = parseAndValidateScopes(input.scope);
  if (!scopeResult.ok) {
    return { ok: false, error: scopeResult.error };
  }

  const state = getState();
  if (state.authCodes.size >= MAX_CODES) {
    const oldest = state.authCodes.keys().next().value;
    if (oldest) state.authCodes.delete(oldest);
  }

  const code = `mcpa_${base64UrlEncode(crypto.randomBytes(24))}`;
  state.authCodes.set(code, {
    code,
    clientId: client.client_id,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    codeChallengeMethod: 'S256',
    scopes: scopeResult.scopes,
    resource: input.resource?.slice(0, 256),
    subject: (input.subject ?? 'workspace-owner').slice(0, 120),
    expiresAtMs: Date.now() + AUTH_CODE_TTL_MS,
  });

  return { ok: true, code, scopes: scopeResult.scopes };
}

function signAccessToken(params: {
  issuer: string;
  audience: string;
  clientId: string;
  scopes: McpOAuthScope[];
  subject: string;
}): { token: string; jti: string; expiresIn: number } {
  const nowSec = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: params.issuer,
      aud: params.audience,
      sub: params.subject,
      client_id: params.clientId,
      scope: params.scopes.join(' '),
      jti,
      iat: nowSec,
      exp: nowSec + ACCESS_TOKEN_TTL_SEC,
    })
  );

  const signingInput = `${header}.${payload}`;
  const sig = crypto
    .createHmac('sha256', getState().signingSecret)
    .update(signingInput)
    .digest();
  return {
    token: `${signingInput}.${base64UrlEncode(sig)}`,
    jti,
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  };
}

function issueRefreshToken(record: Omit<RefreshTokenRecord, 'tokenHash' | 'expiresAtMs'>): string {
  const jti = crypto.randomUUID();
  const expiresAtMs = Date.now() + REFRESH_TOKEN_TTL_MS;
  const payloadB64 = base64UrlEncode(
    JSON.stringify({
      jti,
      clientId: record.clientId,
      scopes: record.scopes,
      subject: record.subject,
      resource: record.resource,
      expMs: expiresAtMs,
    })
  );
  const sig = crypto
    .createHmac('sha256', getState().signingSecret)
    .update(payloadB64)
    .digest();
  const raw = `mcpr_v2.${payloadB64}.${base64UrlEncode(sig)}`;
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  const state = getState();
  if (state.refreshTokens.size >= MAX_CODES) {
    const oldest = state.refreshTokens.keys().next().value;
    if (oldest) state.refreshTokens.delete(oldest);
  }
  state.refreshTokens.set(tokenHash, {
    ...record,
    tokenHash,
    expiresAtMs,
  });
  return raw;
}

function verifyStatelessRefreshToken(rawToken: string): {
  jti: string;
  clientId: string;
  scopes: McpOAuthScope[];
  subject: string;
  resource?: string;
  expMs: number;
} | null {
  if (!rawToken.startsWith('mcpr_v2.')) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getState().signingSecret)
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
      jti?: unknown;
      clientId?: unknown;
      scopes?: unknown;
      subject?: unknown;
      resource?: unknown;
      expMs?: unknown;
    };
    if (
      typeof parsed.jti !== 'string' ||
      typeof parsed.clientId !== 'string' ||
      typeof parsed.subject !== 'string' ||
      typeof parsed.expMs !== 'number' ||
      !Array.isArray(parsed.scopes)
    ) {
      return null;
    }
    if (getState().revokedJtis.has(parsed.jti) || Date.now() > parsed.expMs) {
      return null;
    }
    const validScopes = parsed.scopes.filter((s): s is McpOAuthScope =>
      MCP_OAUTH_SCOPES.includes(s as McpOAuthScope)
    );
    return {
      jti: parsed.jti,
      clientId: parsed.clientId,
      scopes: validScopes.length > 0 ? validScopes : [...MCP_OAUTH_SCOPES],
      subject: parsed.subject,
      resource: typeof parsed.resource === 'string' ? parsed.resource : undefined,
      expMs: parsed.expMs,
    };
  } catch {
    return null;
  }
}

export interface TokenExchangeSuccess {
  ok: true;
  tokenResponse: {
    access_token: string;
    token_type: 'Bearer';
    expires_in: number;
    refresh_token: string;
    scope: string;
  };
}

export interface TokenExchangeError {
  ok: false;
  error: string;
  error_description: string;
  status: number;
}

export function exchangeAuthorizationCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
  clientSecret?: string | null;
  issuer: string;
  audience: string;
}): TokenExchangeSuccess | TokenExchangeError {
  const state = getState();
  const record = state.authCodes.get(input.code);
  // Single-use authorization code: delete immediately upon attempt
  state.authCodes.delete(input.code);

  if (!record) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_grant',
      error_description: 'Authorization code is invalid, already used, or expired.',
    };
  }

  if (Date.now() > record.expiresAtMs) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_grant',
      error_description: 'Authorization code expired.',
    };
  }

  const client = getRegisteredMcpClient(input.clientId);
  if (!client || client.client_id !== record.clientId) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_client',
      error_description: 'client_id mismatch or unknown client.',
    };
  }

  if (!verifyClientSecret(client, input.clientSecret)) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_client',
      error_description: 'Invalid client_secret.',
    };
  }

  if (input.redirectUri !== record.redirectUri) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_grant',
      error_description: 'redirect_uri does not match authorization request.',
    };
  }

  if (!verifyPkceS256(input.codeVerifier, record.codeChallenge)) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_grant',
      error_description: 'PKCE code_verifier failed S256 verification.',
    };
  }

  const signed = signAccessToken({
    issuer: input.issuer,
    audience: record.resource || input.audience,
    clientId: client.client_id,
    scopes: record.scopes,
    subject: record.subject,
  });

  const refreshToken = issueRefreshToken({
    clientId: client.client_id,
    scopes: record.scopes,
    subject: record.subject,
    resource: record.resource || input.audience,
  });

  return {
    ok: true,
    tokenResponse: {
      access_token: signed.token,
      token_type: 'Bearer',
      expires_in: signed.expiresIn,
      refresh_token: refreshToken,
      scope: record.scopes.join(' '),
    },
  };
}

export function exchangeRefreshToken(input: {
  refreshToken: string;
  clientId?: string;
  clientSecret?: string | null;
  issuer: string;
  audience: string;
}): TokenExchangeSuccess | TokenExchangeError {
  const tokenHash = crypto.createHash('sha256').update(input.refreshToken).digest('hex');
  const state = getState();
  const inMemRecord = state.refreshTokens.get(tokenHash);
  // Rotate refresh token: revoke previous token immediately
  state.refreshTokens.delete(tokenHash);

  const statelessRecord = verifyStatelessRefreshToken(input.refreshToken);
  if (statelessRecord) {
    state.revokedJtis.set(statelessRecord.jti, Math.floor(statelessRecord.expMs / 1000));
  }

  const record = inMemRecord ?? (statelessRecord
    ? {
        tokenHash,
        clientId: statelessRecord.clientId,
        scopes: statelessRecord.scopes,
        subject: statelessRecord.subject,
        resource: statelessRecord.resource,
        expiresAtMs: statelessRecord.expMs,
      }
    : null);

  if (!record || Date.now() > record.expiresAtMs) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_grant',
      error_description: 'Refresh token is invalid or expired.',
    };
  }

  const client = getRegisteredMcpClient(record.clientId);
  if (!client) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_client',
      error_description: 'Client registration no longer active.',
    };
  }

  if (input.clientId && input.clientId !== record.clientId) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_client',
      error_description: 'client_id mismatch for refresh token.',
    };
  }

  if (!verifyClientSecret(client, input.clientSecret)) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_client',
      error_description: 'Invalid client_secret.',
    };
  }

  const signed = signAccessToken({
    issuer: input.issuer,
    audience: record.resource || input.audience,
    clientId: client.client_id,
    scopes: record.scopes,
    subject: record.subject,
  });

  const nextRefresh = issueRefreshToken({
    clientId: client.client_id,
    scopes: record.scopes,
    subject: record.subject,
    resource: record.resource || input.audience,
  });

  return {
    ok: true,
    tokenResponse: {
      access_token: signed.token,
      token_type: 'Bearer',
      expires_in: signed.expiresIn,
      refresh_token: nextRefresh,
      scope: record.scopes.join(' '),
    },
  };
}

export interface VerifiedMcpToken {
  sub: string;
  clientId: string;
  scopes: string[];
  jti: string;
  exp: number;
}

export function verifyAccessToken(
  authorizationHeader: string | null | undefined,
  requiredScope?: McpOAuthScope
):
  | { ok: true; claims: VerifiedMcpToken }
  | { ok: false; status: 401 | 403; error: string; description: string } {
  if (!authorizationHeader) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Missing Authorization: Bearer <token> header.',
    };
  }

  const match = authorizationHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i);
  if (!match) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Malformed Bearer token.',
    };
  }

  const token = match[1];
  const [headerB64, payloadB64, sigB64] = token.split('.');
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', getState().signingSecret)
    .update(signingInput)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecode(sigB64);
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Malformed token signature.',
    };
  }

  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Invalid token signature.',
    };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Unreadable token payload.',
    };
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const nowSec = Math.floor(Date.now() / 1000);
  if (exp <= nowSec) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Access token expired.',
    };
  }

  const jti = typeof payload.jti === 'string' ? payload.jti : '';
  if (!jti || getState().revokedJtis.has(jti)) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Token has been revoked.',
    };
  }

  const scopes =
    typeof payload.scope === 'string'
      ? payload.scope.split(/\s+/).filter(Boolean)
      : [];

  if (requiredScope && !scopes.includes(requiredScope)) {
    return {
      ok: false,
      status: 403,
      error: 'insufficient_scope',
      description: `Missing required OAuth2 scope: ${requiredScope}`,
    };
  }

  return {
    ok: true,
    claims: {
      sub: typeof payload.sub === 'string' ? payload.sub : 'workspace-owner',
      clientId: typeof payload.client_id === 'string' ? payload.client_id : '',
      scopes,
      jti,
      exp,
    },
  };
}

export function revokeMcpToken(rawToken: string): boolean {
  const trimmed = rawToken.trim();
  if (!trimmed) return false;

  const state = getState();
  if (trimmed.startsWith('mcpr_')) {
    const hash = crypto.createHash('sha256').update(trimmed).digest('hex');
    const deletedInMem = state.refreshTokens.delete(hash);
    const stateless = verifyStatelessRefreshToken(trimmed);
    if (stateless) {
      state.revokedJtis.set(stateless.jti, Math.floor(stateless.expMs / 1000));
      return true;
    }
    return deletedInMem;
  }

  const verified = verifyAccessToken(`Bearer ${trimmed}`);
  if (verified.ok) {
    state.revokedJtis.set(verified.claims.jti, verified.claims.exp);
    return true;
  }
  return false;
}

export interface InspectedOAuthSession {
  sub: string;
  clientId: string;
  scopes: string[];
  jti: string;
  iat: number;
  exp: number;
  remainingSeconds: number;
  isExpired: boolean;
}

export function inspectJwtAccessToken(rawToken: string | null | undefined): InspectedOAuthSession | null {
  if (!rawToken) return null;
  const parts = rawToken.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as Record<string, unknown>;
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
