'use client';

import { useState } from 'react';
import {
  Play,
  Terminal,
  BookOpen,
  MessageSquareCode,
  Code2,
  Globe,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Download,
} from 'lucide-react';
import { MCP_PROMPTS, MCP_TOOLS } from '@/lib/mcp-protocol';
import { ARCHITECTURAL_BLUEPRINTS } from '@/lib/flutter-knowledge';

type InspectorTab = 'tools' | 'resources' | 'prompts' | 'dart' | 'chatgpt';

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
};

export default function McpToolsConsole() {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('tools');
  const [selectedToolName, setSelectedToolName] = useState(MCP_TOOLS[0].name);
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
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  // Dart 3 MCP server bundle viewer state
  const [dartFiles, setDartFiles] = useState<DartBundleFile[]>([]);
  const [selectedDartPath, setSelectedDartPath] = useState<string>('lib/src/protocol/mcp_server.dart');
  const [dartLoading, setDartLoading] = useState(false);
  const [copiedDart, setCopiedDart] = useState(false);

  // ChatGPT External No-Auth E2E Validator state
  const [e2eRunning, setE2eRunning] = useState(false);
  const [e2eSteps, setE2eSteps] = useState<E2eStepResult[]>([]);
  const [e2eClientId, setE2eClientId] = useState<string | null>(null);
  const [e2eSessionId, setE2eSessionId] = useState<string | null>(null);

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

  const selectTool = (name: string) => {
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
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      setHttpStatus(res.status);
      setLatencyMs(Math.round(performance.now() - start));
      setResponseJson(JSON.stringify(data, null, 2));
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

  const runChatGptE2eValidation = async () => {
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
      // 1. Discovery metadata
      let t0 = performance.now();
      const discRes = await fetch('/.well-known/oauth-protected-resource');
      const discJson = await discRes.json();
      pushResult({
        step: '01. No-Auth Discovery',
        method: 'GET /.well-known/oauth-protected-resource',
        status: discRes.status,
        ok: discRes.ok && discJson.authentication === 'none',
        latencyMs: Math.round(performance.now() - t0),
        summary: `authentication=${discJson.authentication} · auth_required=${String(discJson.auth_required)}`,
        payload: JSON.stringify(discJson, null, 2),
      });

      // 2. Public Client Registration (ChatGPT Connector)
      t0 = performance.now();
      const regRes = await fetch('/api/mcp/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'ChatGPT Flutter Architect Connector',
          redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
        }),
      });
      const regJson = await regRes.json();
      const issuedClientId = regJson.client_id ?? null;
      setE2eClientId(issuedClientId);
      pushResult({
        step: '02. Client Registration',
        method: 'POST /api/mcp/register',
        status: regRes.status,
        ok: regRes.status === 201 && Boolean(issuedClientId),
        latencyMs: Math.round(performance.now() - t0),
        summary: `client_id=${issuedClientId ?? 'none'} · token_endpoint_auth_method=${regJson.token_endpoint_auth_method}`,
        payload: JSON.stringify(regJson, null, 2),
      });

      // 3. MCP Initialize + Session ID issuance
      t0 = performance.now();
      const initRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 101,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            clientInfo: { name: 'ChatGPT', version: '1.0' },
          },
        }),
      });
      const sessionId = initRes.headers.get('mcp-session-id') ?? '';
      setE2eSessionId(sessionId || null);
      const initJson = await initRes.json();
      pushResult({
        step: '03. MCP Initialize',
        method: 'POST /api/mcp (initialize)',
        status: initRes.status,
        ok: initRes.ok && Boolean(sessionId) && initJson?.result?.protocolVersion === '2024-11-05',
        latencyMs: Math.round(performance.now() - t0),
        summary: `Mcp-Session-Id=${sessionId || 'missing'} · protocol=${initJson?.result?.protocolVersion}`,
        payload: JSON.stringify(initJson, null, 2),
      });

      // 4. notifications/initialized -> 202 Accepted
      t0 = performance.now();
      const notifRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'notifications/initialized',
        }),
      });
      pushResult({
        step: '04. Client Initialized Notification',
        method: 'POST /api/mcp (notifications/initialized)',
        status: notifRes.status,
        ok: notifRes.status === 202,
        latencyMs: Math.round(performance.now() - t0),
        summary: `Streamable HTTP notification acknowledged with HTTP ${notifRes.status}`,
        payload: '(202 Accepted — empty JSON-RPC notification response)',
      });

      // 5. tools/list
      t0 = performance.now();
      const listRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 102, method: 'tools/list' }),
      });
      const listJson = await listRes.json();
      const toolCount = Array.isArray(listJson?.result?.tools) ? listJson.result.tools.length : 0;
      pushResult({
        step: '05. Discover Tools',
        method: 'POST /api/mcp (tools/list)',
        status: listRes.status,
        ok: listRes.ok && toolCount >= 8,
        latencyMs: Math.round(performance.now() - t0),
        summary: `Discovered ${toolCount} Flutter engineering tools`,
        payload: JSON.stringify(listJson, null, 2),
      });

      // 6. Live end-to-end tool execution
      t0 = performance.now();
      const callRes = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
        step: '06. Live End-to-End Tool Call',
        method: 'POST /api/mcp (tools/call audit_flutter_code)',
        status: callRes.status,
        ok: callRes.ok && callText.includes('withValues'),
        latencyMs: Math.round(performance.now() - t0),
        summary: 'Executed audit_flutter_code and returned auto-fixed Dart 3 patch',
        payload: JSON.stringify(callJson, null, 2),
      });

      // 7. Session termination
      t0 = performance.now();
      const delRes = await fetch('/api/mcp', {
        method: 'DELETE',
        headers: sessionId ? { 'Mcp-Session-Id': sessionId } : {},
      });
      const delJson = await delRes.json();
      pushResult({
        step: '07. Session Teardown',
        method: 'DELETE /api/mcp',
        status: delRes.status,
        ok: delRes.ok && delJson.terminated === true,
        latencyMs: Math.round(performance.now() - t0),
        summary: `Session terminated=${String(delJson.terminated)}`,
        payload: JSON.stringify(delJson, null, 2),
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

  const activeTool = MCP_TOOLS.find((t) => t.name === selectedToolName) ?? MCP_TOOLS[0];
  const activeDartFile = dartFiles.find((f) => f.path === selectedDartPath) ?? dartFiles[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 xl:flex-row xl:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            MCP Protocol Inspector, Dart 3 Core &amp; ChatGPT Validator
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Invoke live JSON-RPC 2.0 tools, browse the Dart 3 server package, or validate external
            ChatGPT no-auth integration
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setInspectorTab('tools')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'tools'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Tools ({MCP_TOOLS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('resources')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'resources'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Resources ({ARCHITECTURAL_BLUEPRINTS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('prompts')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'prompts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareCode className="h-3.5 w-3.5" />
            <span>Prompts ({MCP_PROMPTS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void handleOpenDartTab()}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'dart'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Dart 3 Core</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('chatgpt')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              inspectorTab === 'chatgpt'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>ChatGPT E2E</span>
          </button>
        </div>
      </div>

      {/* Standard JSON-RPC Inspector (Tools / Resources / Prompts) */}
      {(inspectorTab === 'tools' || inspectorTab === 'resources' || inspectorTab === 'prompts') && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
            {inspectorTab === 'tools' &&
              MCP_TOOLS.map((tool) => (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => selectTool(tool.name)}
                  className={`w-full px-5 py-4 text-left transition-colors ${
                    selectedToolName === tool.name ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {tool.name}
                    </span>
                    <span className="text-xs text-slate-500">{tool.category}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{tool.description}</p>
                </button>
              ))}

            {inspectorTab === 'resources' &&
              ARCHITECTURAL_BLUEPRINTS.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => selectResource(bp.uri)}
                  className="w-full px-5 py-4 text-left transition-colors hover:bg-slate-50"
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
                  className="w-full px-5 py-4 text-left transition-colors hover:bg-slate-50"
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
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2.5">
                <span className="font-mono text-xs font-medium text-slate-300">
                  JSON-RPC 2.0 Request Payload
                </span>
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
                {httpStatus !== null && (
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className={httpStatus < 400 ? 'text-emerald-400' : 'text-red-400'}>
                      HTTP {httpStatus}
                    </span>
                    {latencyMs !== null && <span className="text-slate-400">{latencyMs} ms</span>}
                  </div>
                )}
              </div>
              <pre className="max-h-96 min-h-[200px] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed text-sky-200">
                {responseJson ??
                  '// Click "Send JSON-RPC" to invoke the live MOMKEN MCP Server endpoint (/api/mcp).'}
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
                  className={`w-full px-4 py-3 text-left font-mono text-xs transition-colors ${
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

      {/* ChatGPT External No-Auth E2E Validator */}
      {inspectorTab === 'chatgpt' && (
        <div className="space-y-5">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                External ChatGPT MCP Integration Validator (No Auth)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Validates zero-auth discovery, dynamic client registration, Streamable HTTP session
                handshake, tool discovery, live end-to-end <code className="font-mono">tools/call</code>,
                and session teardown.
              </p>
              {(e2eClientId || e2eSessionId) && (
                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600">
                  {e2eClientId && <span>client_id: {e2eClientId}</span>}
                  {e2eSessionId && <span>Mcp-Session-Id: {e2eSessionId}</span>}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={runChatGptE2eValidation}
              disabled={e2eRunning}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{e2eRunning ? 'Running E2E Suite...' : 'Run Live E2E Validation'}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {e2eSteps.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Click <strong>Run Live E2E Validation</strong> to test client registration and live
                end-to-end MCP tool execution without authentication.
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

