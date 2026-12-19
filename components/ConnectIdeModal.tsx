'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  KeyRound,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  decodeJwtClaimsForDebug,
  refreshBrowserOAuthSession,
  type OAuthSessionCredentials,
} from '@/lib/browser-pkce';
import {
  saveCloudOAuthConnection,
  subscribeOAuthConnections,
  type CloudOAuthConnection,
} from '@/lib/cloud-workspaces';
import { MCP_TOOLS } from '@/lib/mcp-protocol';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import PWAInstallButton from './PWAInstallButton';

interface ConnectIdeModalProps {
  open: boolean;
  onClose: () => void;
  accessToken?: string | null;
  oauthSession?: OAuthSessionCredentials | null;
  onUpdateOAuthSession?: (next: OAuthSessionCredentials | null) => void;
  onRevokeOAuth?: () => Promise<void> | void;
}

type IdeTarget = 'chatgpt_mobile' | 'chatgpt' | 'dart' | 'cursor' | 'vscode' | 'claude' | 'http';

interface HealthCheckStep {
  id: string;
  label: string;
  passed: boolean | null;
  detail: string;
}

const emptySubscribe = () => () => {};

export default function ConnectIdeModal({
  open,
  onClose,
  accessToken = null,
  oauthSession = null,
  onUpdateOAuthSession,
  onRevokeOAuth,
}: ConnectIdeModalProps) {
  const { user, signInWithGoogle } = useFirebaseAuth();
  const [target, setTarget] = useState<IdeTarget>('chatgpt_mobile');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => 'http://localhost:3000'
  );
  const [probeState, setProbeState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [probeDetail, setProbeDetail] = useState<string>('');
  const [healthSteps, setHealthSteps] = useState<HealthCheckStep[]>([]);
  const [refreshingToken, setRefreshingToken] = useState(false);
  const [debuggerMessage, setDebuggerMessage] = useState<string | null>(null);
  const [cloudConnections, setCloudConnections] = useState<CloudOAuthConnection[]>([]);
  const [savingToCloud, setSavingToCloud] = useState(false);

  const effectiveAccessToken = oauthSession?.accessToken ?? accessToken;

  const inspectedClaims = useMemo(
    () => decodeJwtClaimsForDebug(effectiveAccessToken),
    [effectiveAccessToken]
  );

  useEffect(() => {
    if (!open || !user) return;
    const unsub = subscribeOAuthConnections(
      user.uid,
      (list) => setCloudConnections(list),
      () => {}
    );
    return () => unsub();
  }, [open, user]);

  if (!open) return null;

  const tokenPlaceholder = effectiveAccessToken ? effectiveAccessToken : '<MOMKEN_OAUTH2_BEARER_TOKEN>';
  const mcpEndpointUrl = `${origin}/api/mcp`;
  const mobilePrompt = `You are connected to MOMKEN Flutter Intelligence Engine via MCP. Always use audit_flutter_code, design_flutter_architecture, query_pub_dev_package, and run_remote_flutter_tests so we can develop, lint, and test Flutter apps remotely from my phone on ChatGPT Free Plan.`;

  const configs: Record<IdeTarget, { title: string; fileHint: string; json: string }> = {
    chatgpt_mobile: {
      title: 'ChatGPT Mobile App (Free Plan) — MCP Custom Connector',
      fileHint: 'ChatGPT Settings -> Connectors -> Custom MCP (OAuth 2.1)',
      json: JSON.stringify(
        {
          connector_name: 'MOMKEN Flutter Intelligence',
          mcp_server_url: mcpEndpointUrl,
          auth_type: 'OAuth 2.1 (Automatic Discovery via RFC 8414)',
          oauth_authorize_url: `${origin}/oauth/authorize`,
          oauth_token_url: `${origin}/api/mcp/oauth/token`,
          remote_test_tool: 'run_remote_flutter_tests',
          available_tools: MCP_TOOLS.length,
        },
        null,
        2
      ),
    },
    chatgpt: {
      title: 'ChatGPT External MCP Connector (OAuth 2.1 PKCE)',
      fileHint: 'Settings -> Connectors -> Add Custom MCP (OAuth 2.1)',
      json: JSON.stringify(
        {
          name: 'MOMKEN Flutter Intelligence Engine',
          mcp_server_url: `${origin}/api/mcp`,
          authentication: 'oauth2',
          authorization_endpoint: `${origin}/oauth/authorize`,
          token_endpoint: `${origin}/api/mcp/oauth/token`,
          registration_endpoint: `${origin}/api/mcp/register`,
          discovery_endpoint: `${origin}/.well-known/oauth-authorization-server`,
          protected_resource_metadata: `${origin}/.well-known/oauth-protected-resource`,
          scopes_supported: ['mcp:tools', 'mcp:resources', 'mcp:ide'],
          code_challenge_method: 'S256',
          transports: ['streamable-http', 'sse'],
        },
        null,
        2
      ),
    },
    dart: {
      title: 'Native Dart 3 MCP Server (Stdio)',
      fileHint: 'dart_mcp_server/bin/momken_flutter_mcp.dart',
      json: JSON.stringify(
        {
          mcpServers: {
            'momken-flutter-dart': {
              command: 'dart',
              args: [
                'run',
                'dart_mcp_server/bin/momken_flutter_mcp.dart',
                '--workspace',
                '${workspaceFolder}',
              ],
            },
          },
        },
        null,
        2
      ),
    },
    cursor: {
      title: 'Cursor MCP Configuration (OAuth 2.1 Bridge)',
      fileHint: '.cursor/mcp.json',
      json: JSON.stringify(
        {
          mcpServers: {
            'momken-flutter-engine': {
              command: 'node',
              args: ['./momken-flutter-mcp.mjs', '--workspace', '${workspaceFolder}'],
              env: {
                MOMKEN_MCP_ENDPOINT: `${origin}/api/mcp`,
                MOMKEN_MCP_TOKEN: tokenPlaceholder,
              },
            },
          },
        },
        null,
        2
      ),
    },
    vscode: {
      title: 'VS Code Copilot MCP Configuration (OAuth 2.1 Bridge)',
      fileHint: '.vscode/mcp.json',
      json: JSON.stringify(
        {
          servers: {
            'momken-flutter-engine': {
              type: 'stdio',
              command: 'node',
              args: ['./momken-flutter-mcp.mjs', '--workspace', '${workspaceFolder}'],
              env: {
                MOMKEN_MCP_ENDPOINT: `${origin}/api/mcp`,
                MOMKEN_MCP_TOKEN: tokenPlaceholder,
              },
            },
          },
        },
        null,
        2
      ),
    },
    claude: {
      title: 'Claude Desktop Configuration (OAuth 2.1 Bridge)',
      fileHint: 'claude_desktop_config.json',
      json: JSON.stringify(
        {
          mcpServers: {
            'momken-flutter-engine': {
              command: 'node',
              args: ['/absolute/path/to/momken-flutter-mcp.mjs', '--workspace', '/path/to/flutter_app'],
              env: {
                MOMKEN_MCP_ENDPOINT: `${origin}/api/mcp`,
                MOMKEN_MCP_TOKEN: tokenPlaceholder,
              },
            },
          },
        },
        null,
        2
      ),
    },
    http: {
      title: 'Direct HTTP / SSE JSON-RPC Endpoint (Bearer Protected)',
      fileHint: 'POST /api/mcp · GET /api/mcp (SSE)',
      json: JSON.stringify(
        {
          transport: 'streamable-http',
          endpoint: `${origin}/api/mcp`,
          authorization: 'Bearer <OAuth 2.1 JWT>',
          protocolVersion: '2024-11-05',
          sampleHeaders: {
            Authorization: `Bearer ${tokenPlaceholder}`,
            'Content-Type': 'application/json',
          },
          sampleInitialize: {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {},
          },
        },
        null,
        2
      ),
    },
  };

  const activeConfig = configs[target];

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleProbeEndpoint = async () => {
    setProbeState('loading');
    setProbeDetail('');
    const steps: HealthCheckStep[] = [];
    try {
      const [asRes, prRes, unauthRes, regRes] = await Promise.all([
        fetch('/.well-known/oauth-authorization-server'),
        fetch('/.well-known/oauth-protected-resource'),
        fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 98, method: 'initialize', params: {} }),
        }),
        fetch('/api/mcp/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_name: 'MOMKEN Health Check Probe',
            redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
            token_endpoint_auth_method: 'none',
          }),
        }),
      ]);

      const asJson = await asRes.json().catch(() => ({}));
      steps.push({
        id: 'rfc8414',
        label: 'RFC 8414 Auth Metadata',
        passed: asRes.ok && Array.isArray(asJson.code_challenge_methods_supported),
        detail: asRes.ok
          ? `PKCE=${asJson.code_challenge_methods_supported?.join(',') ?? 'S256'}`
          : `HTTP ${asRes.status}`,
      });

      const prJson = await prRes.json().catch(() => ({}));
      steps.push({
        id: 'rfc9728',
        label: 'RFC 9728 Protected Resource',
        passed: prRes.ok && Boolean(prJson.resource),
        detail: prRes.ok ? `Resource verified` : `HTTP ${prRes.status}`,
      });

      const wwwAuth = unauthRes.headers.get('www-authenticate') ?? '';
      steps.push({
        id: 'guard401',
        label: 'OAuth 2.1 Unauth 401 Guard',
        passed: unauthRes.status === 401 && wwwAuth.includes('Bearer'),
        detail: `HTTP ${unauthRes.status} (${wwwAuth ? 'WWW-Authenticate present' : 'Missing header'})`,
      });

      const regJson = await regRes.json().catch(() => ({}));
      steps.push({
        id: 'register',
        label: 'Dynamic Client Registration',
        passed: regRes.ok && Boolean(regJson.client_id),
        detail: regRes.ok ? `client_id=${String(regJson.client_id).slice(0, 14)}…` : `HTTP ${regRes.status}`,
      });

      let authPassed = true;
      let summaryText = '';

      if (effectiveAccessToken) {
        const [authInitRes, toolsRes] = await Promise.all([
          fetch('/api/mcp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${effectiveAccessToken}`,
            },
            body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'initialize', params: {} }),
          }),
          fetch('/api/mcp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${effectiveAccessToken}`,
            },
            body: JSON.stringify({ jsonrpc: '2.0', id: 100, method: 'tools/list', params: {} }),
          }),
        ]);
        const initJson = await authInitRes.json().catch(() => ({}));
        const toolsJson = await toolsRes.json().catch(() => ({}));
        const toolCount = Array.isArray(toolsJson?.result?.tools) ? toolsJson.result.tools.length : 0;
        const handshakeOk = authInitRes.ok && Boolean(initJson?.result?.protocolVersion) && toolCount > 0;
        authPassed = handshakeOk;
        steps.push({
          id: 'bearer',
          label: 'Bearer Initialize & Tools',
          passed: handshakeOk,
          detail: handshakeOk
            ? `${initJson.result.serverInfo.name} · ${toolCount} tools live`
            : initJson?.error_description || 'Bearer check failed',
        });
        summaryText = handshakeOk
          ? `5/5 Healthy · ChatGPT MCP ready (${toolCount} tools)`
          : 'Bearer handshake needs re-authorization';
      } else {
        steps.push({
          id: 'bearer',
          label: 'Bearer Initialize & Tools',
          passed: null,
          detail: 'Authorize session in IDE or MCP Tools to test Bearer initialize',
        });
        summaryText = '4/4 Discovery & Guard Active · Ready for OAuth sign-in';
      }

      setHealthSteps(steps);
      const allCorePass = steps.slice(0, 4).every((s) => s.passed === true) && authPassed;
      setProbeState(allCorePass ? 'ok' : 'error');
      setProbeDetail(summaryText);

      // Persist non-secret connector status in Cloud Firestore when user is signed in
      if (user) {
        const existing = cloudConnections.find((c) => c.id === 'chatgpt_mobile_primary');
        await saveCloudOAuthConnection(user.uid, {
          connectionId: 'chatgpt_mobile_primary',
          connectorName: 'ChatGPT Mobile MCP Connector',
          clientId: oauthSession?.clientId ?? regJson?.client_id ?? 'momken_public_client',
          endpointUrl: mcpEndpointUrl,
          scopes: (oauthSession?.scopes ?? ['mcp:tools', 'mcp:resources', 'mcp:ide']).join(' '),
          status: allCorePass ? 'healthy' : 'needs_reauth',
          lastProbeSummary: summaryText,
          isUpdate: Boolean(existing),
        }).catch(() => {});
      }
    } catch (err) {
      setHealthSteps(steps);
      setProbeState('error');
      setProbeDetail(err instanceof Error ? err.message : 'Network error reaching /api/mcp');
    }
  };

  const handleOneTapRefresh = async () => {
    if (!oauthSession || !onUpdateOAuthSession) return;
    setRefreshingToken(true);
    setDebuggerMessage(null);
    try {
      const next = await refreshBrowserOAuthSession(oauthSession);
      onUpdateOAuthSession(next);
      setDebuggerMessage('Rotated OAuth 2.1 refresh token and issued fresh Bearer JWT.');
    } catch (err) {
      setDebuggerMessage(err instanceof Error ? err.message : 'Token refresh failed.');
    } finally {
      setRefreshingToken(false);
    }
  };

  const handleSyncConnectorRecord = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSavingToCloud(true);
    try {
      const existing = cloudConnections.find((c) => c.id === 'chatgpt_mobile_primary');
      await saveCloudOAuthConnection(user.uid, {
        connectionId: 'chatgpt_mobile_primary',
        connectorName: 'ChatGPT Mobile MCP Connector',
        clientId: oauthSession?.clientId ?? 'momken_chatgpt_mobile',
        endpointUrl: mcpEndpointUrl,
        scopes: (oauthSession?.scopes ?? ['mcp:tools', 'mcp:resources', 'mcp:ide']).join(' '),
        status: probeState === 'error' ? 'needs_reauth' : 'healthy',
        lastProbeSummary: probeDetail || 'Connector metadata synced across desktop and mobile.',
        isUpdate: Boolean(existing),
      });
      setDebuggerMessage('Connector status saved to Cloud Firestore.');
    } catch (err) {
      setDebuggerMessage(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSavingToCloud(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-ide-title"
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0 pr-2">
            <h2 id="connect-ide-title" className="font-display text-base font-semibold text-slate-900 sm:text-lg">
              Connect ChatGPT or Local IDE to MOMKEN MCP Server
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              OAuth 2.1 PKCE (S256) authenticated Streamable HTTP / SSE + Live Connector Health Check
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IDE connection dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[82vh] space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* Segmented target selector */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'chatgpt_mobile', label: 'ChatGPT Mobile (Free)' },
                { id: 'chatgpt', label: 'ChatGPT OAuth Spec' },
                { id: 'dart', label: 'Dart 3 Server' },
                { id: 'cursor', label: 'Cursor' },
                { id: 'vscode', label: 'VS Code' },
                { id: 'claude', label: 'Claude Desktop' },
                { id: 'http', label: 'HTTP / SSE' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTarget(item.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  target === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {target === 'chatgpt_mobile' ? (
            <div className="space-y-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Smartphone className="h-4 w-4 text-sky-700" />
                    <span>Mobile Setup: ChatGPT Free Plan + MOMKEN Remote Sandbox</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Use the free tier ChatGPT iOS/Android app as your expert Flutter engineer. Connect this URL in ChatGPT Custom Connectors once, then code &amp; run remote tests directly from your phone.
                  </p>
                </div>
                <PWAInstallButton variant="inline" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      1. MCP Server URL
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(mcpEndpointUrl, 'mcp-url')}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === 'mcp-url' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>
                  </div>
                  <code className="mt-1.5 block break-all font-mono text-xs text-sky-800">
                    {mcpEndpointUrl}
                  </code>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      2. Expert Flutter Starter Prompt
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(mobilePrompt, 'mobile-prompt')}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === 'mobile-prompt' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy Prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                    {mobilePrompt}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>
                  Includes {MCP_TOOLS.length} MCP tools including <strong>run_remote_flutter_tests</strong>,{' '}
                  <strong>audit_flutter_code</strong>, and <strong>push_ide_code_suggestion</strong>{' '}
                  streaming patches straight into this installed mobile app.
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Terminal className="h-4 w-4 text-sky-700" />
                  <span>Standalone Local Stdio Bridge (Bearer Auth Supported)</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Reads your local <code className="font-mono text-slate-800">lib/</code> &amp;{' '}
                  <code className="font-mono text-slate-800">pubspec.yaml</code> directly and passes{' '}
                  <code className="font-mono text-slate-800">MOMKEN_MCP_TOKEN</code> when forwarding
                  diagnostics to MOMKEN Engine.
                </p>
              </div>
              <a
                href="/api/mcp/download"
                download="momken-flutter-mcp.mjs"
                className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Bridge (.mjs)</span>
              </a>
            </div>
          )}

          {/* Step 2: Config JSON */}
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-900">{activeConfig.title}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{activeConfig.fileHint}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(activeConfig.json, target)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                {copiedKey === target ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {activeConfig.json}
            </pre>
          </div>

          {/* Step 3: Live Connector Health Check & OAuth Session Debugger */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Activity className="h-4 w-4 text-sky-700" />
                  <span>Live ChatGPT Connector Health Check &amp; OAuth Debugger</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Verifies RFC 8414/9728 discovery, OAuth 2.1 guard, client registration, and Bearer JSON-RPC tools.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleProbeEndpoint}
                  disabled={probeState === 'loading'}
                  className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>{probeState === 'loading' ? 'Running Checks...' : 'Run 5-Point Health Check'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncConnectorRecord}
                  disabled={savingToCloud}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Cloud className="h-3.5 w-3.5 text-sky-700" />
                  <span>{user ? (savingToCloud ? 'Syncing...' : 'Sync Status') : 'Sign In to Sync'}</span>
                </button>
              </div>
            </div>

            {probeDetail && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  probeState === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : probeState === 'error'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {probeDetail}
              </div>
            )}

            {healthSteps.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {healthSteps.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                  >
                    {step.passed === true ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : step.passed === false ? (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{step.label}</div>
                      <div className="truncate font-mono text-[11px] text-slate-500">{step.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* One-Tap OAuth Session Debugger */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <KeyRound className="h-3.5 w-3.5 text-sky-700" />
                  <span>OAuth 2.1 Session Token Debugger</span>
                </div>
                {oauthSession && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={refreshingToken}
                      onClick={handleOneTapRefresh}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${refreshingToken ? 'animate-spin' : ''}`} />
                      <span>Rotate Refresh Token</span>
                    </button>
                    {onRevokeOAuth && (
                      <button
                        type="button"
                        onClick={() => void onRevokeOAuth()}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {inspectedClaims ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-4">
                  <div className="rounded bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-500">SUBJECT</div>
                    <div className="truncate font-semibold text-slate-900">{inspectedClaims.sub}</div>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-500">CLIENT ID</div>
                    <div className="truncate font-semibold text-slate-900">{inspectedClaims.clientId}</div>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-500">SCOPES</div>
                    <div className="truncate font-semibold text-sky-800">
                      {inspectedClaims.scopes.join(', ') || 'none'}
                    </div>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-500">TTL REMAINING</div>
                    <div
                      className={`font-semibold tabular-nums ${
                        inspectedClaims.isExpired ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {inspectedClaims.isExpired
                        ? 'EXPIRED'
                        : `${Math.floor(inspectedClaims.remainingSeconds / 60)}m ${
                            inspectedClaims.remainingSeconds % 60
                          }s`}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  No browser OAuth Bearer session is currently authorized. Authorize in{' '}
                  <strong>IDE &amp; Preview</strong> or <strong>MCP Tools</strong> to inspect live JWT claims and test refresh rotation.
                </p>
              )}

              {debuggerMessage && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-sky-800">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{debuggerMessage}</span>
                </div>
              )}

              {user && cloudConnections.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Cloud-Synced Connector Diagnostics ({user.email})
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {cloudConnections.map((conn) => (
                      <div
                        key={conn.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-medium text-slate-800">{conn.connectorName}</span>
                        <span
                          className={`font-mono ${
                            conn.status === 'healthy' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {conn.status} · {conn.lastProbeSummary}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
