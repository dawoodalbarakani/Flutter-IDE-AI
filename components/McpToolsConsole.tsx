'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Terminal,
  BookOpen,
  MessageSquareCode,
  Code2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Download,
  KeyRound,
  Search,
} from 'lucide-react';
import { MCP_PROMPTS, MCP_TOOLS } from '@/lib/mcp-protocol';
import { ARCHITECTURAL_BLUEPRINTS } from '@/lib/flutter-knowledge';
import { filterMcpTools } from '@/lib/workbench-helpers';
import { generateBrowserPkcePair, type OAuthSessionCredentials } from '@/lib/browser-pkce';
import { useI18n } from '@/lib/i18n';
import McpOAuthBanner from './McpOAuthBanner';

type InspectorTab = 'tools' | 'resources' | 'prompts' | 'dart' | 'oauth_e2e';

interface McpToolsConsoleProps {
  requestedToolName?: string | null;
  accessToken?: string | null;
  oauthScopes?: string[];
  onAuthorized?: (creds: OAuthSessionCredentials) => void;
  onRevokeOAuth?: () => Promise<void> | void;
}

interface DartBundleFile {
  path: string;
  language: string;
  content: string;
}

interface E2eStepResult {
  step: string;
  method: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  summary: string;
  payload: string;
}

const DEFAULT_TOOL_ARGS: Record<string, Record<string, unknown>> = {
  audit_flutter_code: {
    dartCode:
      'class Demo extends StatelessWidget {\n  Demo({super.key});\n  @override\n  Widget build(BuildContext context) => Container(color: Colors.blue.withOpacity(0.5));\n}',
    autoFix: true,
  },
  design_flutter_architecture: {
    featureName: 'payments',
    stateManagement: 'riverpod',
    offlineFirst: true,
  },
  query_pub_dev_package: {
    packageName: 'flutter_riverpod',
  },
  generate_state_management_module: {
    pattern: 'bloc',
    entityName: 'Invoice',
  },
  profile_widget_performance: {
    widgetCode:
      'ListView.builder(shrinkWrap: true, itemCount: 100, itemBuilder: (_, i) => Opacity(opacity: 0.8, child: Text("$i")))',
  },
  generate_flutter_tests: {
    targetCode: 'class CounterCubit extends Cubit<int> { CounterCubit() : super(0); void increment() => emit(state + 1); }',
    framework: 'bloc_test',
  },
  audit_production_readiness: {
    pubspecYaml: 'name: wallet_app\ndependencies:\n  flutter:\n    sdk: flutter\n  dio: any',
    targetPlatforms: 'ios,android',
  },
  suggest_ide_realtime_fix: {
    filePath: 'lib/features/home/home_page.dart',
    buffer: 'onPressed: () => ref.watch(authProvider.notifier).signOut()',
  },
  push_ide_code_suggestion: {
    channel: 'default',
    filePath: 'lib/features/checkout/checkout_page.dart',
    startLine: 44,
    endLine: 46,
    title: 'Replace deprecated .withOpacity()',
    rationale: 'Preserve wide-gamut alpha precision on Flutter 3.27+',
    replacementCode: 'color: Colors.skyBlue.withValues(alpha: 0.15),',
    statePattern: 'riverpod',
  },
  highlight_null_safety_issues: {
    channel: 'default',
    filePath: 'lib/features/checkout/checkout_page.dart',
    dartCode: 'final code = widget.couponCode!;\ndynamic rawMap = {};',
  },
  stream_performance_tips: {
    channel: 'default',
    filePath: 'lib/features/checkout/checkout_page.dart',
    widgetCode:
      'ListView.builder(shrinkWrap: true, itemBuilder: (_, i) => Opacity(opacity: 0.5, child: Text("$i")))',
  },
  analyze_flutter_project: {
    files: {
      'lib/features/orders/domain/order.dart': "import 'package:flutter/material.dart';\nclass Order {}",
      'lib/features/orders/presentation/orders_controller.dart':
        "import 'package:riverpod_annotation/riverpod_annotation.dart';\n@riverpod\nclass OrdersController extends _$OrdersController {}",
    },
    pubspecYaml:
      'name: commerce_app\nenvironment:\n  sdk: ">=3.4.0 <4.0.0"\ndependencies:\n  flutter:\n    sdk: flutter\n  flutter_riverpod: ^2.3.0\n  flutter_bloc: ^8.1.3\n  dio: ^4.0.6',
    pattern: 'auto',
  },
  check_architecture_compliance: {
    files: {
      'lib/features/auth/bloc/auth_bloc.dart':
        "import 'package:flutter/material.dart';\nimport 'package:flutter_bloc/flutter_bloc.dart';\nclass AuthState {}\nclass AuthBloc extends Bloc<Object, AuthState> { AuthBloc() : super(AuthState()); }",
    },
    pattern: 'bloc',
  },
};

export default function McpToolsConsole({
  requestedToolName = null,
  accessToken = null,
  oauthScopes = [],
  onAuthorized = () => {},
  onRevokeOAuth = () => {},
}: McpToolsConsoleProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('tools');
  const [selectedToolName, setSelectedToolName] = useState(MCP_TOOLS[0].name);
  const [toolSearch, setToolSearch] = useState('');
  const [toolCategory, setToolCategory] = useState('All');
  const [requestJson, setRequestJson] = useState(() =>
    JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: MCP_TOOLS[0].name,
          arguments: DEFAULT_TOOL_ARGS[MCP_TOOLS[0].name],
        },
      },
      null,
      2
    )
  );
  const [responseJson, setResponseJson] = useState<string | null>(null);
  const [copiedResponse, setCopiedResponse] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  // Dart 3 MCP server bundle viewer state
  const [dartFiles, setDartFiles] = useState<DartBundleFile[]>([]);
  const [selectedDartPath, setSelectedDartPath] = useState<string>('lib/src/protocol/mcp_server.dart');
  const [dartLoading, setDartLoading] = useState(false);
  const [copiedDart, setCopiedDart] = useState(false);

  // ChatGPT External OAuth 2.1 + PKCE E2E Validator state
  const [e2ePasscode, setE2ePasscode] = useState('');
  const [passcodeMode, setPasscodeMode] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');
  const [e2eRunning, setE2eRunning] = useState(false);
  const [e2eSteps, setE2eSteps] = useState<E2eStepResult[]>([]);
  const [e2eClientId, setE2eClientId] = useState<string | null>(null);
  const [e2eSessionId, setE2eSessionId] = useState<string | null>(null);

  const filteredTools = useMemo(
    () => filterMcpTools(MCP_TOOLS, toolSearch, toolCategory),
    [toolSearch, toolCategory]
  );

  const selectTool = useCallback((name: string) => {
    setSelectedToolName(name);
    setRequestJson(
      JSON.stringify(
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name,
            arguments: DEFAULT_TOOL_ARGS[name] ?? {},
          },
        },
        null,
        2
      )
    );
  }, []);

  useEffect(() => {
    if (!requestedToolName) return;
    const t = setTimeout(() => {
      setInspectorTab('tools');
      selectTool(requestedToolName);
    }, 0);
    return () => clearTimeout(t);
  }, [requestedToolName, selectTool]);

  useEffect(() => {
    let active = true;
    fetch('/api/mcp/oauth/setup')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.mode === 'env' || data?.mode === 'claimed' || data?.mode === 'unclaimed') {
          setPasscodeMode(data.mode);
        }
      })
      .catch(() => {
        // Ignore preview fetch errors
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const handleOpenDartTab = async () => {
    setInspectorTab('dart');
    if (dartFiles.length > 0 || dartLoading) return;
    setDartLoading(true);
    try {
      const r = await fetch('/api/mcp/dart-bundle');
      const data = await r.json();
      if (Array.isArray(data?.files)) {
        setDartFiles(data.files);
        if (
          data.files.length > 0 &&
          !data.files.some((f: DartBundleFile) => f.path === selectedDartPath)
        ) {
          setSelectedDartPath(data.files[0].path);
        }
      }
    } catch {
      // ignore network error; empty state handled in UI
    } finally {
      setDartLoading(false);
    }
  };

  const selectMethodPreset = (method: 'initialize' | 'tools/list' | 'resources/list' | 'prompts/list') => {
    setRequestJson(
      JSON.stringify(
        method === 'initialize'
          ? {
              jsonrpc: '2.0',
              id: 10,
              method: 'initialize',
              params: {
                protocolVersion: '2024-11-05',
                clientInfo: { name: 'MOMKEN Inspector', version: '1.0' },
              },
            }
          : {
              jsonrpc: '2.0',
              id: 11,
              method,
            },
        null,
        2
      )
    );
  };

  const selectResource = (uri: string) => {
    setRequestJson(
      JSON.stringify(
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'resources/read',
          params: { uri },
        },
        null,
        2
      )
    );
  };

  const selectPrompt = (name: string) => {
    setRequestJson(
      JSON.stringify(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'prompts/get',
          params: {
            name,
            arguments: { appDomain: 'Fintech Wallet', stateLayer: 'riverpod' },
          },
        },
        null,
        2
      )
    );
  };

  const handleExecuteRpc = async () => {
    setLoading(true);
    const start = performance.now();
    try {
      const parsed = JSON.parse(requestJson);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers,
        body: JSON.stringify(parsed),
      });
      const wwwAuth = res.headers.get('www-authenticate');
      const data = await res.json();
      setHttpStatus(res.status);
      setLatencyMs(Math.round(performance.now() - start));
      setResponseJson(
        JSON.stringify(
          wwwAuth ? { wwwAuthenticate: wwwAuth, ...data } : data,
          null,
          2
        )
      );
    } catch (err) {
      setHttpStatus(400);
      setLatencyMs(Math.round(performance.now() - start));
      setResponseJson(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Invalid JSON-RPC payload' },
          null,
          2
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const runOAuth2E2eValidation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setE2eRunning(true);
    setE2eSteps([]);
    setE2eClientId(null);
    setE2eSessionId(null);

    const results: E2eStepResult[] = [];
    const pushResult = (item: E2eStepResult) => {
      results.push(item);
      setE2eSteps([...results]);
    };

    try {
      // 01. Confirm Unauthenticated MCP Request is Blocked (401 + WWW-Authenticate)
      let t0 = performance.now();
      const unauthRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 100, method: 'tools/list' }),
      });
      const unauthHeader = unauthRes.headers.get('www-authenticate') ?? '';
      const unauthJson = await unauthRes.json();
      pushResult({
        step: '01. Block Unauthenticated Request',
        method: 'POST /api/mcp (no Authorization header)',
        status: unauthRes.status,
        ok:
          unauthRes.status === 401 &&
          unauthHeader.includes('Bearer') &&
          unauthHeader.includes('resource_metadata='),
        latencyMs: Math.round(performance.now() - t0),
        summary: `Rejected with HTTP ${unauthRes.status} · WWW-Authenticate=${unauthHeader || 'missing'}`,
        payload: JSON.stringify(unauthJson, null, 2),
      });

      // 02. RFC 9728 Protected Resource Metadata Discovery
      t0 = performance.now();
      const prmRes = await fetch('/.well-known/oauth-protected-resource');
      const prmJson = await prmRes.json();
      pushResult({
        step: '02. Protected Resource Metadata (RFC 9728)',
        method: 'GET /.well-known/oauth-protected-resource',
        status: prmRes.status,
        ok:
          prmRes.ok &&
          prmJson.authentication === 'oauth2' &&
          prmJson.auth_required === true &&
          Array.isArray(prmJson.authorization_servers),
        latencyMs: Math.round(performance.now() - t0),
        summary: `authentication=${prmJson.authentication} · auth_required=${String(prmJson.auth_required)} · scopes=${Array.isArray(prmJson.scopes_supported) ? prmJson.scopes_supported.join(', ') : ''}`,
        payload: JSON.stringify(prmJson, null, 2),
      });

      // 03. RFC 8414 Authorization Server Metadata Discovery
      t0 = performance.now();
      const asRes = await fetch('/.well-known/oauth-authorization-server');
      const asJson = await asRes.json();
      pushResult({
        step: '03. Authorization Server Metadata (RFC 8414)',
        method: 'GET /.well-known/oauth-authorization-server',
        status: asRes.status,
        ok:
          asRes.ok &&
          Boolean(asJson.authorization_endpoint) &&
          Boolean(asJson.token_endpoint) &&
          Array.isArray(asJson.code_challenge_methods_supported) &&
          asJson.code_challenge_methods_supported.includes('S256'),
        latencyMs: Math.round(performance.now() - t0),
        summary: `PKCE=${Array.isArray(asJson.code_challenge_methods_supported) ? asJson.code_challenge_methods_supported.join(',') : 'none'} · token_endpoint=${asJson.token_endpoint}`,
        payload: JSON.stringify(asJson, null, 2),
      });

      // 04. RFC 7591 Dynamic OAuth 2.1 Client Registration
      t0 = performance.now();
      const redirectUri = 'https://chatgpt.com/connector_platform_oauth_redirect';
      const regRes = await fetch('/api/mcp/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'ChatGPT Flutter Architect OAuth2 Validator',
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: 'none',
          scope: 'mcp:tools mcp:resources mcp:ide',
        }),
      });
      const regJson = await regRes.json();
      const issuedClientId: string = regJson.client_id ?? '';
      setE2eClientId(issuedClientId || null);
      pushResult({
        step: '04. Dynamic Client Registration (RFC 7591)',
        method: 'POST /api/mcp/register',
        status: regRes.status,
        ok:
          regRes.status === 201 &&
          Boolean(issuedClientId) &&
          regJson.auth_required === true &&
          Array.isArray(regJson.grant_types) &&
          regJson.grant_types.includes('authorization_code'),
        latencyMs: Math.round(performance.now() - t0),
        summary: `client_id=${issuedClientId || 'none'} · auth_required=${String(regJson.auth_required)} · grants=${Array.isArray(regJson.grant_types) ? regJson.grant_types.join(',') : ''}`,
        payload: JSON.stringify(regJson, null, 2),
      });

      if (!issuedClientId) {
        return;
      }

      // 05. PKCE S256 Authorization Code Consent & Issuance
      t0 = performance.now();
      const { verifier, challenge } = await generateBrowserPkcePair();
      const stateNonce = Math.random().toString(36).slice(2, 12);
      const authRes = await fetch('/api/mcp/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: issuedClientId,
          redirect_uri: redirectUri,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          scope: 'mcp:tools mcp:resources mcp:ide',
          state: stateNonce,
          passcode: e2ePasscode,
        }),
      });
      const authJson = await authRes.json();
      const authCode: string = authJson.code ?? '';
      pushResult({
        step: '05. PKCE S256 Authorization Code Grant',
        method: 'POST /api/mcp/oauth/authorize',
        status: authRes.status,
        ok: authRes.ok && Boolean(authCode) && authJson.state === stateNonce,
        latencyMs: Math.round(performance.now() - t0),
        summary: authRes.ok
          ? `Issued single-use authorization code (${authCode.slice(0, 12)}…) with S256 PKCE`
          : `Authorization denied: ${authJson.error_description || authJson.error}`,
        payload: JSON.stringify(
          {
            ...authJson,
            code_challenge_preview: `${challenge.slice(0, 16)}…`,
          },
          null,
          2
        ),
      });

      if (!authRes.ok || !authCode) {
        return;
      }
      setPasscodeMode('claimed');

      // 06. Exchange Authorization Code + PKCE Verifier for Signed Bearer JWT + Refresh Token
      t0 = performance.now();
      const tokenRes = await fetch('/api/mcp/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: authCode,
          client_id: issuedClientId,
          redirect_uri: redirectUri,
          code_verifier: verifier,
        }).toString(),
      });
      const tokenJson = await tokenRes.json();
      let bearerToken: string = tokenJson.access_token ?? '';
      let refreshToken: string = tokenJson.refresh_token ?? '';
      pushResult({
        step: '06. OAuth 2.1 Token Exchange (PKCE Verified)',
        method: 'POST /api/mcp/oauth/token (authorization_code)',
        status: tokenRes.status,
        ok:
          tokenRes.ok &&
          tokenJson.token_type === 'Bearer' &&
          Boolean(bearerToken) &&
          Boolean(refreshToken),
        latencyMs: Math.round(performance.now() - t0),
        summary: `token_type=${tokenJson.token_type} · expires_in=${tokenJson.expires_in}s · scope="${tokenJson.scope}"`,
        payload: JSON.stringify(
          {
            token_type: tokenJson.token_type,
            expires_in: tokenJson.expires_in,
            scope: tokenJson.scope,
            access_token_preview: bearerToken ? `${bearerToken.slice(0, 28)}…` : null,
            refresh_token_present: Boolean(refreshToken),
          },
          null,
          2
        ),
      });

      if (!bearerToken) {
        return;
      }

      // 07. Authenticated MCP Initialize -> notifications/initialized -> tools/list -> tools/call
      t0 = performance.now();
      const initRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 101,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            clientInfo: { name: 'ChatGPT-OAuth2', version: '2.1' },
          },
        }),
      });
      const sessionId = initRes.headers.get('mcp-session-id') ?? '';
      setE2eSessionId(sessionId || null);
      const initJson = await initRes.json();

      await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      });

      const listRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 102, method: 'tools/list' }),
      });
      const listJson = await listRes.json();
      const toolCount = Array.isArray(listJson?.result?.tools) ? listJson.result.tools.length : 0;

      const callRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 103,
          method: 'tools/call',
          params: {
            name: 'audit_flutter_code',
            arguments: {
              dartCode:
                'class CheckoutBtn extends StatelessWidget { CheckoutBtn({super.key}); Widget build(BuildContext c) => Container(color: Colors.red.withOpacity(0.4)); }',
              autoFix: true,
            },
          },
        }),
      });
      const callJson = await callRes.json();
      const callText = callJson?.result?.content?.[0]?.text ?? '';

      pushResult({
        step: '07. Authenticated MCP Session & Tool Call',
        method: 'POST /api/mcp (Bearer JWT)',
        status: callRes.status,
        ok:
          initRes.ok &&
          Boolean(sessionId) &&
          listRes.ok &&
          toolCount >= 14 &&
          callRes.ok &&
          callText.includes('withValues'),
        latencyMs: Math.round(performance.now() - t0),
        summary: `Session=${sessionId} · Tools=${toolCount} · audit_flutter_code returned Dart 3 .withValues() fix`,
        payload: JSON.stringify(
          {
            protocolVersion: initJson?.result?.protocolVersion,
            sessionId,
            toolCount,
            auditFixPreview: callText.slice(0, 260),
          },
          null,
          2
        ),
      });

      // 08. Refresh Token Rotation
      t0 = performance.now();
      const rotRes = await fetch('/api/mcp/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: issuedClientId,
        }).toString(),
      });
      const rotJson = await rotRes.json();
      const rotatedBearer: string = rotJson.access_token ?? '';
      const rotatedRefresh: string = rotJson.refresh_token ?? '';
      pushResult({
        step: '08. Refresh Token Rotation',
        method: 'POST /api/mcp/oauth/token (refresh_token)',
        status: rotRes.status,
        ok:
          rotRes.ok &&
          Boolean(rotatedBearer) &&
          Boolean(rotatedRefresh) &&
          rotatedRefresh !== refreshToken,
        latencyMs: Math.round(performance.now() - t0),
        summary: 'Rotated refresh token invalidated previous secret and minted fresh Bearer JWT',
        payload: JSON.stringify(
          {
            token_type: rotJson.token_type,
            expires_in: rotJson.expires_in,
            rotated: rotatedRefresh !== refreshToken,
          },
          null,
          2
        ),
      });

      if (rotatedBearer) bearerToken = rotatedBearer;
      if (rotatedRefresh) refreshToken = rotatedRefresh;

      // 09. Session Teardown + RFC 7009 Token Revocation + Post-Revoke 401 Check
      t0 = performance.now();
      const delRes = await fetch('/api/mcp', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
      });
      const delJson = await delRes.json();

      const revRes = await fetch('/api/mcp/oauth/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: bearerToken }),
      });

      const postRevokeRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 104, method: 'tools/list' }),
      });

      pushResult({
        step: '09. Session Teardown & RFC 7009 Revocation',
        method: 'DELETE /api/mcp + POST /api/mcp/oauth/revoke',
        status: postRevokeRes.status,
        ok: delRes.ok && delJson.terminated === true && revRes.ok && postRevokeRes.status === 401,
        latencyMs: Math.round(performance.now() - t0),
        summary: `Session terminated · Token revoked (HTTP ${revRes.status}) · Replay blocked with HTTP ${postRevokeRes.status}`,
        payload: JSON.stringify(
          {
            sessionTerminated: delJson.terminated,
            revokeStatus: revRes.status,
            postRevokeReplayStatus: postRevokeRes.status,
          },
          null,
          2
        ),
      });
    } catch (err) {
      pushResult({
        step: 'Validation Error',
        method: 'Fetch',
        status: 500,
        ok: false,
        latencyMs: 0,
        summary: err instanceof Error ? err.message : 'Unexpected failure',
        payload: '',
      });
    } finally {
      setE2eRunning(false);
    }
  };

  const { t } = useI18n();
  const activeTool = MCP_TOOLS.find((tool) => tool.name === selectedToolName) ?? MCP_TOOLS[0];
  const activeDartFile = dartFiles.find((f) => f.path === selectedDartPath) ?? dartFiles[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            MCP Protocol Inspector, Dart 3 Core &amp; OAuth 2.1 Validator
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Invoke OAuth 2.1 Bearer JSON-RPC 2.0 tools, inspect the Dart 3 server, or run the
            9-step PKCE handshake suite
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 xl:shrink-0 xl:flex-nowrap">
          <button
            type="button"
            onClick={() => setInspectorTab('tools')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'tools'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>{t.mcpToolsTab} ({MCP_TOOLS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('resources')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'resources'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.mcpResourcesTab} ({ARCHITECTURAL_BLUEPRINTS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('prompts')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'prompts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareCode className="h-3.5 w-3.5" />
            <span>{t.mcpPromptsTab} ({MCP_PROMPTS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void handleOpenDartTab()}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'dart'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{t.mcpDartBundleTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('oauth_e2e')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'oauth_e2e'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t.mcpOAuthE2eTab}</span>
          </button>
        </div>
      </div>

      {/* Inline OAuth 2.1 Workbench Session Gate */}
      {(inspectorTab === 'tools' || inspectorTab === 'resources' || inspectorTab === 'prompts') && (
        <McpOAuthBanner
          accessToken={accessToken}
          scopes={oauthScopes}
          onAuthorized={onAuthorized}
          onRevoke={onRevokeOAuth}
        />
      )}

      {/* Standard JSON-RPC Inspector (Tools / Resources / Prompts) */}
      {(inspectorTab === 'tools' || inspectorTab === 'resources' || inspectorTab === 'prompts') && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
            {inspectorTab === 'tools' && (
              <div className="space-y-2.5 border-b border-slate-200 bg-slate-50 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <label htmlFor="mcp-tool-search" className="sr-only">
                    Filter MCP tools
                  </label>
                  <input
                    id="mcp-tool-search"
                    type="text"
                    value={toolSearch}
                    onChange={(e) => setToolSearch(e.target.value)}
                    placeholder={`Filter ${MCP_TOOLS.length} MCP tools by name or purpose...`}
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pe-3 ps-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(['All', ...Array.from(new Set(MCP_TOOLS.map((t) => t.category)))] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setToolCategory(cat)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          toolCategory === cat
                            ? 'bg-sky-700 text-white'
                            : 'bg-white text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="max-h-[600px] divide-y divide-slate-200 overflow-y-auto">
              {inspectorTab === 'tools' &&
                (filteredTools.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No MCP tools match &ldquo;{toolSearch}&rdquo;.
                  </div>
                ) : (
                  filteredTools.map((tool) => (
                    <button
                      key={tool.name}
                      type="button"
                      onClick={() => selectTool(tool.name)}
                      className={`w-full px-5 py-4 text-start transition-colors ${
                        selectedToolName === tool.name ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {tool.name}
                        </span>
                        <span className="text-xs text-slate-500">{tool.category}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {tool.description}
                      </p>
                    </button>
                  ))
                ))}

              {inspectorTab === 'resources' &&
                ARCHITECTURAL_BLUEPRINTS.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => selectResource(bp.uri)}
                    className="w-full px-5 py-4 text-start transition-colors hover:bg-slate-50"
                  >
                    <div className="font-mono text-xs font-semibold text-sky-800">{bp.uri}</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">{bp.title}</div>
                    <p className="mt-1 text-xs text-slate-600">{bp.subtitle}</p>
                  </button>
                ))}

              {inspectorTab === 'prompts' &&
                MCP_PROMPTS.map((prompt) => (
                  <button
                    key={prompt.name}
                    type="button"
                    onClick={() => selectPrompt(prompt.name)}
                    className="w-full px-5 py-4 text-start transition-colors hover:bg-slate-50"
                  >
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {prompt.name}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {prompt.description}
                    </p>
                  </button>
                ))}
            </div>
          </div>

          <div className="flex flex-col space-y-4 lg:col-span-7">
            {inspectorTab === 'tools' && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-900">{activeTool.name}</span>
                  <span className="text-slate-500">
                    Required: {activeTool.inputSchema.required.join(', ') || 'none'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{activeTool.description}</p>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-medium text-slate-300">
                    JSON-RPC 2.0 {accessToken ? '(Bearer Auth)' : '(Unauth Test)'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(['initialize', 'tools/list', 'resources/list', 'prompts/list'] as const).map(
                      (m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => selectMethodPreset(m)}
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:bg-slate-700"
                        >
                          {m}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExecuteRpc}
                  disabled={loading}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-600 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{loading ? 'Executing...' : 'Send JSON-RPC'}</span>
                </button>
              </div>
              <label htmlFor="mcp-rpc-input" className="sr-only">
                MCP JSON-RPC 2.0 request editor
              </label>
              <textarea
                id="mcp-rpc-input"
                spellCheck={false}
                value={requestJson}
                onChange={(e) => setRequestJson(e.target.value)}
                className="h-52 w-full resize-y bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none"
              />
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2.5">
                <span className="font-mono text-xs font-medium text-slate-300">Server Response</span>
                <div className="flex items-center gap-3">
                  {httpStatus !== null && (
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className={httpStatus < 400 ? 'text-emerald-400' : 'text-red-400'}>
                        HTTP {httpStatus}
                      </span>
                      {latencyMs !== null && <span className="text-slate-400">{latencyMs} ms</span>}
                    </div>
                  )}
                  {responseJson && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(responseJson);
                          setCopiedResponse(true);
                          setTimeout(() => setCopiedResponse(false), 1500);
                        } catch {
                          // Ignore clipboard error
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                    >
                      {copiedResponse ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedResponse ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}
                </div>
              </div>
              <pre className="max-h-96 min-h-[200px] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed text-sky-200">
                {responseJson ??
                  '// Authorize above to attach a Bearer token, or click "Send JSON-RPC" without auth to verify HTTP 401 enforcement.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Dart 3 MCP Server Package Browser */}
      {inspectorTab === 'dart' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-4">
            <div className="bg-slate-50 px-4 py-3">
              <div className="font-mono text-xs font-semibold text-slate-900">
                dart_mcp_server/ (Dart SDK ^3.5.0)
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Project parser, pubspec analyzer, BLoC/Riverpod generator, linter &amp; perf
                debugger
              </p>
            </div>
            {dartLoading ? (
              <div className="p-6 text-xs text-slate-500">Loading Dart 3 package modules...</div>
            ) : (
              dartFiles.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedDartPath(file.path)}
                  className={`w-full px-4 py-3 text-start font-mono text-xs transition-colors ${
                    activeDartFile?.path === file.path
                      ? 'bg-sky-50 font-semibold text-sky-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {file.path}
                </button>
              ))
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
              <span className="font-mono text-xs font-medium text-slate-200">
                {activeDartFile?.path ?? 'Loading...'}
              </span>
              {activeDartFile && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(activeDartFile.content);
                        setCopiedDart(true);
                        setTimeout(() => setCopiedDart(false), 1500);
                      } catch {
                        // Ignore
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {copiedDart ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedDart ? 'Copied' : 'Copy File'}</span>
                  </button>
                  <a
                    href={`/api/mcp/dart-bundle?file=${encodeURIComponent(activeDartFile.path)}`}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              )}
            </div>
            <pre className="max-h-[580px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-100">
              {activeDartFile?.content ?? '// Select a Dart 3 module on the left to inspect.'}
            </pre>
          </div>
        </div>
      )}

      {/* OAuth 2.1 + PKCE External Integration E2E Validator */}
      {inspectorTab === 'oauth_e2e' && (
        <div className="space-y-5">
          <form
            onSubmit={runOAuth2E2eValidation}
            className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 xl:flex-row xl:items-center"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                External ChatGPT MCP OAuth 2.1 + PKCE (S256) Validator
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Verifies unauthenticated rejection (<code className="font-mono">401</code>), RFC
                9728 &amp; RFC 8414 discovery, RFC 7591 client registration, S256 PKCE code exchange,
                Bearer <code className="font-mono">tools/call</code>, refresh rotation, and RFC 7009
                revocation.
              </p>
              {(e2eClientId || e2eSessionId) && (
                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600">
                  {e2eClientId && <span>client_id: {e2eClientId}</span>}
                  {e2eSessionId && <span>Mcp-Session-Id: {e2eSessionId}</span>}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label htmlFor="e2e-oauth-passcode" className="sr-only">
                Workspace OAuth Passcode for E2E Validation
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  id="e2e-oauth-passcode"
                  type="password"
                  required
                  minLength={passcodeMode === 'unclaimed' ? 8 : 1}
                  value={e2ePasscode}
                  onChange={(e) => setE2ePasscode(e.target.value)}
                  placeholder={
                    passcodeMode === 'unclaimed'
                      ? 'Create 8+ char passcode'
                      : 'Workspace passcode'
                  }
                  className="w-52 rounded-lg border border-slate-300 bg-white py-2.5 pe-3 ps-8 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={e2eRunning}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {e2eRunning ? 'Running 9-Step OAuth2 Suite...' : 'Run OAuth 2.1 E2E Suite'}
                </span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {e2eSteps.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Enter your workspace passcode (or set a new 8+ char passcode if unclaimed) and click{' '}
                <strong>Run OAuth 2.1 E2E Suite</strong> to execute all 9 OAuth 2.1 + PKCE checks.
              </div>
            ) : (
              e2eSteps.map((item, idx) => (
                <div key={idx} className="space-y-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <span className="text-sm font-semibold text-slate-900">{item.step}</span>
                      <span className="font-mono text-xs text-slate-500">{item.method}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className={item.ok ? 'text-emerald-700' : 'text-red-700'}>
                        HTTP {item.status} · {item.ok ? 'PASS' : 'FAIL'}
                      </span>
                      <span className="text-slate-500">{item.latencyMs} ms</span>
                    </div>
                  </div>
                  <p className="font-mono text-xs text-slate-600">{item.summary}</p>
                  {item.payload && (
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-200">
                      {item.payload}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
