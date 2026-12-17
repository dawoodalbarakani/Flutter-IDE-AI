'use client';

import { useState, useSyncExternalStore } from 'react';
import { Check, Copy, Download, Terminal, X, Radio } from 'lucide-react';

interface ConnectIdeModalProps {
  open: boolean;
  onClose: () => void;
  accessToken?: string | null;
}

type IdeTarget = 'chatgpt' | 'dart' | 'cursor' | 'vscode' | 'claude' | 'http';

const emptySubscribe = () => () => {};

export default function ConnectIdeModal({
  open,
  onClose,
  accessToken = null,
}: ConnectIdeModalProps) {
  const [target, setTarget] = useState<IdeTarget>('chatgpt');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => 'http://localhost:3000'
  );
  const [probeState, setProbeState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [probeDetail, setProbeDetail] = useState<string>('');

  if (!open) return null;

  const tokenPlaceholder = accessToken ? accessToken : '<MOMKEN_OAUTH2_BEARER_TOKEN>';

  const configs: Record<IdeTarget, { title: string; fileHint: string; json: string }> = {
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
    try {
      const [unauthRes, asRes] = await Promise.all([
        fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 98, method: 'initialize', params: {} }),
        }),
        fetch('/.well-known/oauth-authorization-server'),
      ]);
      const wwwAuth = unauthRes.headers.get('www-authenticate') ?? '';
      const asJson = await asRes.json();

      if (unauthRes.status !== 401 || !asRes.ok) {
        setProbeState('error');
        setProbeDetail(
          `Expected 401 guard + RFC 8414 metadata; got HTTP ${unauthRes.status} / ${asRes.status}`
        );
        return;
      }

      if (!accessToken) {
        setProbeState('ok');
        setProbeDetail(
          `OAuth 2.1 Guard Active (HTTP 401 on unauth, PKCE=${asJson.code_challenge_methods_supported?.join(',') ?? 'S256'}) · Authorize in IDE & Preview or MCP Tools to test Bearer initialize`
        );
        return;
      }

      const authRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'initialize', params: {} }),
      });
      const sessionId = authRes.headers.get('mcp-session-id');
      const data = await authRes.json();
      if (authRes.ok && data?.result?.protocolVersion) {
        setProbeState('ok');
        setProbeDetail(
          `OAuth 2.1 Authenticated · Guard=${wwwAuth.includes('Bearer') ? '401' : 'ok'} · ${data.result.serverInfo.name} · Session ${sessionId ?? 'active'}`
        );
      } else {
        setProbeState('error');
        setProbeDetail(data?.error_description || data?.error?.message || 'Bearer initialize failed.');
      }
    } catch (err) {
      setProbeState('error');
      setProbeDetail(err instanceof Error ? err.message : 'Network error reaching /api/mcp');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-ide-title"
    >
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="connect-ide-title" className="font-display text-lg font-semibold text-slate-900">
              Connect ChatGPT or Local IDE to MOMKEN MCP Server
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              OAuth 2.1 PKCE (S256) authenticated Streamable HTTP / SSE for ChatGPT, or Bearer-configured stdio bridge
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IDE connection dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Segmented target selector */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'chatgpt', label: 'ChatGPT (OAuth 2.1)' },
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
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  target === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Step 1: Download standalone local stdio bridge */}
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

          {/* Step 2: Config JSON */}
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-600">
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
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {activeConfig.json}
            </pre>
          </div>

          {/* Step 3: Live endpoint handshake test */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
            <div className="text-xs text-slate-600">
              {probeState === 'idle' && (
                <span>Verify 401 guard, OAuth 2.1 discovery, and Bearer JSON-RPC handshake.</span>
              )}
              {probeState === 'loading' && (
                <span className="font-medium text-sky-700">Testing OAuth 2.1 guard &amp; MCP handshake...</span>
              )}
              {probeState === 'ok' && (
                <span className="font-medium text-emerald-700">{probeDetail}</span>
              )}
              {probeState === 'error' && (
                <span className="font-medium text-red-700">{probeDetail}</span>
              )}
            </div>
            <button
              type="button"
              onClick={handleProbeEndpoint}
              disabled={probeState === 'loading'}
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Radio className="h-3.5 w-3.5 text-sky-700" />
              <span>Test OAuth 2.1 Probe</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
