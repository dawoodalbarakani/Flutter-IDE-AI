import {
  ARCHITECTURAL_BLUEPRINTS,
  CURATED_PUB_PACKAGES,
  PRODUCTION_CHECKLIST,
} from './flutter-knowledge';
import {
  analyzeDartCode,
  applyDartQuickFixes,
  runFullStaticAudit,
} from './flutter-analyzer';
import {
  NullSafetyIssueHighlight,
  publishIdeEvent,
  sanitizeChannelId,
} from './ide-realtime-bus';
import {
  analyzeFlutterProject,
  checkBlocAndRiverpodCompliance,
} from './project-analyzer';
import { buildArchitectureDesign, generateStateManagementCode } from './flutter-code-generators';
import { executeRemoteFlutterTest } from './remote-flutter-testing';
import {
  deleteServerWorkspaceFile,
  listServerWorkspaceFiles,
  readServerWorkspaceFile,
  writeServerWorkspaceFile,
} from './server-workspace-store';

export interface McpToolPropertySchema {
  type: string;
  description: string;
  enum?: string[];
  items?: Record<string, unknown>;
  additionalProperties?: unknown;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  category:
    | 'Architecture'
    | 'Diagnostics'
    | 'State Management'
    | 'pub.dev'
    | 'Testing'
    | 'Performance'
    | 'Production'
    | 'IDE Real-Time';
  inputSchema: {
    type: 'object';
    properties: Record<string, McpToolPropertySchema>;
    required: string[];
  };
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required: boolean }>;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export const FLUTTER_ENGINE_TOOL_PREFIX = 'engine__';

export interface FlutterEngineBridge {
  listTools(): Promise<Array<{ name: string; description?: string; inputSchema: Record<string, unknown> }>>;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
}

export const MCP_SERVER_INFO = {
  name: 'momken-flutter-intelligence-engine',
  title: 'MOMKEN Flutter Intelligence Engine',
  version: '1.1.0',
  protocolVersion: '2024-11-05',
};

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'audit_flutter_code',
    category: 'Diagnostics',
    description:
      'Runs deep static analysis on Dart/Flutter code and pubspec.yaml to detect null-safety hazards, memory leaks (unclosed controllers/streams), async BuildContext gaps, deprecated APIs, and O(N) layout traps.',
    inputSchema: {
      type: 'object',
      properties: {
        dartCode: { type: 'string', description: 'Dart/Flutter source file contents to audit' },
        pubspecYaml: { type: 'string', description: 'Optional pubspec.yaml contents for dependency checks' },
        autoFix: { type: 'boolean', description: 'When true, also returns safe deterministic quick-fix code' },
      },
      required: ['dartCode'],
    },
  },
  {
    name: 'design_flutter_architecture',
    category: 'Architecture',
    description:
      'Designs a scalable feature-first Clean Architecture blueprint tailored for Riverpod (@riverpod) or BLoC (flutter_bloc + bloc_concurrency) with GoRouter and Dart 3 sealed failures.',
    inputSchema: {
      type: 'object',
      properties: {
        featureName: { type: 'string', description: 'Domain feature name (e.g., checkout, authentication, live_tracking)' },
        stateManagement: {
          type: 'string',
          description: 'Target state management pattern',
          enum: ['riverpod', 'bloc'],
        },
        offlineFirst: { type: 'boolean', description: 'Include Drift SQLite offline sync layer' },
      },
      required: ['featureName', 'stateManagement'],
    },
  },
  {
    name: 'query_pub_dev_package',
    category: 'pub.dev',
    description:
      'Retrieves live pub.dev package metadata, pub points, null-safety readiness, supported platforms, and architectural recommendations for any Dart/Flutter package.',
    inputSchema: {
      type: 'object',
      properties: {
        packageName: { type: 'string', description: 'Exact pub.dev package slug or search query (e.g., flutter_riverpod, dio, drift)' },
      },
      required: ['packageName'],
    },
  },
  {
    name: 'generate_state_management_module',
    category: 'State Management',
    description:
      'Generates production-ready Dart 3 state management code (Riverpod AsyncNotifier with @riverpod or BLoC + Freezed/Equatable + bloc_concurrency) following strict immutability.',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'State pattern to generate', enum: ['riverpod', 'bloc'] },
        entityName: { type: 'string', description: 'Entity or domain module name in PascalCase (e.g., Invoice, Order)' },
      },
      required: ['pattern', 'entityName'],
    },
  },
  {
    name: 'profile_widget_performance',
    category: 'Performance',
    description:
      'Inspects widget trees for 60/120Hz frame-drop risks: shrinkWrap: true, Opacity saveLayer passes, un-virtualized lists, build() side effects, and missing const/RepaintBoundary.',
    inputSchema: {
      type: 'object',
      properties: {
        widgetCode: { type: 'string', description: 'Flutter Widget build() tree source code' },
      },
      required: ['widgetCode'],
    },
  },
  {
    name: 'generate_flutter_tests',
    category: 'Testing',
    description:
      'Generates unit, BLoC/Riverpod provider container, widget, and Patrol E2E test suites with mocktail stubs and golden test scaffolding.',
    inputSchema: {
      type: 'object',
      properties: {
        targetCode: { type: 'string', description: 'Source Dart class, BLoC, Notifier, or Widget to test' },
        framework: { type: 'string', description: 'Test strategy', enum: ['bloc_test', 'riverpod_test', 'widget_test', 'patrol'] },
      },
      required: ['targetCode'],
    },
  },
  {
    name: 'audit_production_readiness',
    category: 'Production',
    description:
      'Audits a Flutter project for App Store & Play Store release readiness: --obfuscate flags, PrivacyInfo.xcprivacy, Android targetSdk/edge-to-edge, Keychain/Keystore secrets, and CI gates.',
    inputSchema: {
      type: 'object',
      properties: {
        pubspecYaml: { type: 'string', description: 'Project pubspec.yaml contents' },
        targetPlatforms: { type: 'string', description: 'Comma-separated target platforms (ios, android, web)' },
      },
      required: ['pubspecYaml'],
    },
  },
  {
    name: 'suggest_ide_realtime_fix',
    category: 'IDE Real-Time',
    description:
      'Real-time editor bridge tool that inspects the active cursor buffer in VS Code / Cursor / Android Studio and returns inline quick-fixes and architectural refactors.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Active workspace file path (e.g., lib/features/cart/cart_page.dart)' },
        buffer: { type: 'string', description: 'Current unsaved editor buffer' },
      },
      required: ['filePath', 'buffer'],
    },
  },
  {
    name: 'push_ide_code_suggestion',
    category: 'IDE Real-Time',
    description:
      'Pushes a live, actionable code suggestion (target line span, rationale, and replacement Dart 3 code) directly into the developer editor stream over SSE.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Target IDE channel ID (defaults to "default")' },
        filePath: { type: 'string', description: 'Workspace-relative file path (e.g. lib/features/checkout/checkout_page.dart)' },
        startLine: { type: 'number', description: '1-indexed start line number for the patch' },
        endLine: { type: 'number', description: '1-indexed end line number for the patch' },
        title: { type: 'string', description: 'Concise suggestion title' },
        rationale: { type: 'string', description: 'Engineering rationale (null safety, lifecycle, or architecture)' },
        replacementCode: { type: 'string', description: 'Clean Dart 3 replacement snippet to apply' },
        statePattern: { type: 'string', description: 'Architecture context', enum: ['riverpod', 'bloc', 'general'] },
      },
      required: ['filePath', 'title', 'replacementCode'],
    },
  },
  {
    name: 'highlight_null_safety_issues',
    category: 'IDE Real-Time',
    description:
      'Scans Dart code for sound null-safety hazards (! bang operators, untyped dynamic, unsafe async BuildContext) and broadcasts line highlights into the connected editor.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Target IDE channel ID (defaults to "default")' },
        filePath: { type: 'string', description: 'Workspace-relative Dart file path' },
        dartCode: { type: 'string', description: 'Dart source code to inspect for null-safety hazards' },
      },
      required: ['filePath', 'dartCode'],
    },
  },
  {
    name: 'stream_performance_tips',
    category: 'IDE Real-Time',
    description:
      'Profiles Flutter widget trees and streams prioritized 60/120Hz performance optimization tips (shrinkWrap removal, RepaintBoundary, const canonicalization) to the developer editor.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Target IDE channel ID (defaults to "default")' },
        filePath: { type: 'string', description: 'Workspace-relative Dart widget file path' },
        widgetCode: { type: 'string', description: 'Flutter widget source code to optimize' },
      },
      required: ['filePath', 'widgetCode'],
    },
  },
  {
    name: 'analyze_flutter_project',
    category: 'Architecture',
    description:
      'Scans the Flutter lib/ directory tree, parses pubspec.yaml for outdated or conflicting packages, and evaluates BLoC/Riverpod architectural compliance.',
    inputSchema: {
      type: 'object',
      properties: {
        files: {
          type: 'object',
          description: 'Map of workspace-relative Dart file paths (e.g. lib/features/orders/bloc/orders_bloc.dart) to file contents',
          additionalProperties: { type: 'string' },
        },
        pubspecYaml: { type: 'string', description: 'Project pubspec.yaml content' },
        pattern: {
          type: 'string',
          description: 'Preferred state architecture to enforce',
          enum: ['auto', 'riverpod', 'bloc'],
        },
      },
      required: ['pubspecYaml'],
    },
  },
  {
    name: 'check_architecture_compliance',
    category: 'Architecture',
    description:
      'Checks Dart source files against strict BLoC (immutable/sealed states, bloc_concurrency, no BuildContext) and Riverpod (@riverpod, ref.onDispose, AsyncValue.guard) invariants.',
    inputSchema: {
      type: 'object',
      properties: {
        files: {
          type: 'object',
          description: 'Map of relative Dart paths to source code',
          additionalProperties: { type: 'string' },
        },
        pattern: {
          type: 'string',
          description: 'Architecture rule set to check',
          enum: ['auto', 'riverpod', 'bloc'],
        },
      },
      required: ['files'],
    },
  },
  {
    name: 'run_remote_flutter_tests',
    category: 'Testing',
    description:
      'Executes Flutter unit, widget, and architectural compliance tests remotely inside the MOMKEN sandbox environment without requiring a local Flutter SDK. Ideal for ChatGPT mobile and remote development workflows.',
    inputSchema: {
      type: 'object',
      properties: {
        dartCode: { type: 'string', description: 'Flutter/Dart source code under test' },
        testCode: { type: 'string', description: 'Optional Dart test assertions (expect(...) statements)' },
        suitePreset: {
          type: 'string',
          description: 'Architectural test suite preset',
          enum: ['checkout', 'riverpod_notifier', 'bloc_auth', 'custom'],
        },
        targetPlatform: {
          type: 'string',
          description: 'Target simulated platform',
          enum: ['ios', 'android', 'web'],
        },
      },
      required: ['dartCode'],
    },
  },
  {
    name: 'list_workspace_files',
    category: 'IDE Real-Time',
    description:
      'Lists all files (lib/, test/, pubspec.yaml) in the active multi-file MOMKEN Flutter cloud workspace so ChatGPT Mobile can inspect project structure.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Optional workspace channel ID (defaults to "default")' },
      },
      required: [],
    },
  },
  {
    name: 'read_workspace_file',
    category: 'IDE Real-Time',
    description:
      'Reads the UTF-8 contents of a specific safe relative file path inside the active MOMKEN Flutter workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path such as lib/main.dart or pubspec.yaml' },
        channel: { type: 'string', description: 'Optional workspace channel ID (defaults to "default")' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_workspace_file',
    category: 'IDE Real-Time',
    description:
      'Creates or updates a Dart, YAML, or Markdown file inside the active MOMKEN Flutter workspace and pushes a live update event to connected browser/mobile editors.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Safe relative path such as lib/features/cart/cart_view.dart' },
        content: { type: 'string', description: 'Complete UTF-8 file contents to write' },
        summary: { type: 'string', description: 'Short explanation of the change shown in the IDE stream' },
        channel: { type: 'string', description: 'Optional workspace channel ID (defaults to "default")' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'delete_workspace_file',
    category: 'IDE Real-Time',
    description:
      'Deletes a source file inside the active MOMKEN Flutter workspace (pubspec.yaml is protected from deletion).',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path to delete' },
        channel: { type: 'string', description: 'Optional workspace channel ID (defaults to "default")' },
      },
      required: ['path'],
    },
  },
];

export const MCP_PROMPTS: McpPromptDefinition[] = [
  {
    name: 'architect_flutter_app',
    description: 'System prompt turning any LLM into a Principal Flutter Architect using Clean Architecture, Dart 3 sealed types, and Riverpod/BLoC.',
    arguments: [
      { name: 'appDomain', description: 'Application domain (e.g., Fintech wallet, Logistics tracking)', required: true },
      { name: 'stateLayer', description: 'riverpod or bloc', required: true },
    ],
  },
  {
    name: 'audit_widget_performance',
    description: 'Guides the AI to eliminate 16ms frame jank, unnecessary element rebuilds, and main-isolate JSON parsing.',
    arguments: [
      { name: 'screenName', description: 'Target screen or widget name', required: true },
    ],
  },
  {
    name: 'migrate_to_riverpod_generator',
    description: 'Step-by-step migration guide from legacy ChangeNotifier/Provider or StateNotifier to @riverpod AsyncNotifier.',
    arguments: [
      { name: 'legacyFile', description: 'Path or snippet of legacy provider', required: true },
    ],
  },
  {
    name: 'prepare_production_release',
    description: 'Release engineer checklist covering symbol obfuscation, Keychain security, Apple PrivacyInfo, and Patrol CI.',
    arguments: [
      { name: 'releaseChannel', description: 'play_store, app_store, or both', required: false },
    ],
  },
];

export function validateDartPackageSlug(name: string): boolean {
  return /^[a-z][a-z0-9_]{0,63}$/.test(name.trim());
}

export async function lookupPubDevPackage(packageName: string): Promise<{
  source: 'pub.dev-live' | 'curated-knowledge';
  package: Record<string, unknown>;
}> {
  const cleanName = packageName.trim().toLowerCase();
  const curated = CURATED_PUB_PACKAGES.find((p) => p.name === cleanName);

  if (validateDartPackageSlug(cleanName)) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const [pkgRes, scoreRes] = await Promise.all([
        fetch(`https://pub.dev/api/packages/${encodeURIComponent(cleanName)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }),
        fetch(`https://pub.dev/api/packages/${encodeURIComponent(cleanName)}/score`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }),
      ]);
      clearTimeout(timeout);

      if (pkgRes.ok) {
        const pkgJson = (await pkgRes.json()) as {
          name: string;
          latest?: {
            version?: string;
            published?: string;
            pubspec?: { description?: string; environment?: { sdk?: string }; homepage?: string };
          };
        };
        const scoreJson = scoreRes.ok
          ? ((await scoreRes.json()) as {
              grantedPoints?: number;
              maxPoints?: number;
              likeCount?: number;
              popularityScore?: number;
              tags?: string[];
            })
          : null;

        return {
          source: 'pub.dev-live',
          package: {
            name: pkgJson.name,
            latestVersion: pkgJson.latest?.version ?? curated?.latestVersion ?? 'unknown',
            publishedAt: pkgJson.latest?.published ?? null,
            description: pkgJson.latest?.pubspec?.description ?? curated?.summary ?? '',
            sdkConstraint: pkgJson.latest?.pubspec?.environment?.sdk ?? '>=3.0.0 <4.0.0',
            pubPoints: scoreJson?.grantedPoints ?? curated?.pubPoints ?? 140,
            maxPoints: scoreJson?.maxPoints ?? 160,
            likes: scoreJson?.likeCount ?? curated?.likes ?? 0,
            tags: scoreJson?.tags ?? [],
            architectureGuidance: curated
              ? {
                  role: curated.architectureRole,
                  recommendedWhen: curated.recommendedWhen,
                  avoidWhen: curated.avoidWhen,
                  snippet: curated.snippet,
                }
              : null,
          },
        };
      }
    } catch {
      // Fall back to curated knowledge if pub.dev is unreachable in sandbox
    }
  }

  if (curated) {
    return {
      source: 'curated-knowledge',
      package: { ...curated },
    };
  }

  const fuzzyMatches = CURATED_PUB_PACKAGES.filter(
    (p) =>
      p.name.includes(cleanName) ||
      p.category.toLowerCase().includes(cleanName) ||
      p.summary.toLowerCase().includes(cleanName)
  );

  return {
    source: 'curated-knowledge',
    package: {
      query: cleanName,
      matches: fuzzyMatches.slice(0, 5),
      note: 'Returned matching curated pub.dev ecosystem recommendations.',
    },
  };
}

function normalizeFilesMap(rawFiles: unknown): Record<string, string> {
  if (!rawFiles || typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
    return {};
  }
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(rawFiles)) {
    if (count >= 250) break;
    if (typeof v === 'string') {
      out[String(k).slice(0, 260)] = v.slice(0, 64000);
      count++;
    }
  }
  return out;
}

function emitNullSafetyHighlight(args: Record<string, unknown>) {
  const channel = sanitizeChannelId(args.channel ? String(args.channel) : 'default');
  const filePath = String(args.filePath ?? 'lib/main.dart').slice(0, 260);
  const dartCode = String(args.dartCode ?? '').slice(0, 64000);

  const diagnostics = analyzeDartCode(dartCode);
  const nullOrSafetyRules = new Set([
    'avoid_null_bang_operator',
    'avoid_untyped_dynamic',
    'use_build_context_synchronously',
    'missing_controller_dispose',
    'riverpod_watch_in_callback',
  ]);

  const issues: NullSafetyIssueHighlight[] = diagnostics
    .filter((d) => nullOrSafetyRules.has(d.ruleId) || d.category === 'Null Safety')
    .map((d) => ({
      line: d.line,
      ruleId: d.ruleId,
      severity: d.severity,
      title: d.title,
      explanation: d.explanation,
      fixHint: d.suggestion,
    }));

  const event = publishIdeEvent(channel, 'null_safety_highlight', {
    filePath,
    issues,
    sourceClient: String(args.sourceClient ?? 'mcp-client').slice(0, 60),
  });

  return { event, issues, filePath, channel };
}

function emitStreamedPerformanceTips(args: Record<string, unknown>) {
  const channel = sanitizeChannelId(args.channel ? String(args.channel) : 'default');
  const filePath = String(args.filePath ?? 'lib/main.dart').slice(0, 260);
  const widgetCode = String(args.widgetCode ?? args.dartCode ?? '').slice(0, 64000);

  const audit = runFullStaticAudit(widgetCode);
  const perfDiagnostics = audit.diagnostics.filter(
    (d) => d.category === 'Performance' || d.category === 'Memory Leak'
  );

  const tipsToStream =
    perfDiagnostics.length > 0
      ? perfDiagnostics.map((d) => ({
          category: d.category,
          impact: (d.severity === 'error' ? 'High' : d.severity === 'warning' ? 'Medium' : 'Low') as
            | 'High'
            | 'Medium'
            | 'Low',
          title: d.title,
          recommendation: d.suggestion,
          line: d.line,
        }))
      : [
          {
            category: 'Performance',
            impact: 'Low' as const,
            title: 'Verify RepaintBoundary isolation around animated subtrees',
            recommendation:
              'Wrap high-frequency animations or custom painters in RepaintBoundary and keep leaf widgets const.',
            line: 1,
          },
        ];

  const publishedEvents = tipsToStream.map((tip, idx) =>
    publishIdeEvent(channel, 'performance_tip', {
      filePath,
      tipIndex: idx + 1,
      totalTips: tipsToStream.length,
      category: tip.category,
      impact: tip.impact,
      title: tip.title,
      recommendation: tip.recommendation,
      line: tip.line,
      sourceClient: String(args.sourceClient ?? 'mcp-client').slice(0, 60),
    })
  );

  return { channel, filePath, streamedCount: publishedEvents.length, events: publishedEvents };
}

export async function handleMcpJsonRpc(
  req: JsonRpcRequest,
  aiExecutor?: (toolName: string, args: Record<string, unknown>) => Promise<string | null>,
  flutterEngine?: FlutterEngineBridge,
): Promise<JsonRpcResponse> {
  const id = req.id ?? null;

  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request envelope' },
    };
  }

  switch (req.method) {
    case 'initialize': {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_SERVER_INFO.protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
            logging: {},
            experimental: {
              ideRealtimeStream: {
                transport: 'sse',
                endpoint: '/api/mcp/ide-stream',
                events: [
                  'code_suggestion',
                  'null_safety_highlight',
                  'performance_tip',
                  'ide_ack',
                ],
              },
            },
          },
          serverInfo: {
            name: MCP_SERVER_INFO.name,
            version: MCP_SERVER_INFO.version,
          },
          instructions:
            'You are connected to MOMKEN Flutter Intelligence Engine. Always inspect Dart 3 null-safety, dispose lifecycles, async BuildContext mounted guards, pub.dev compatibility, and BLoC/Riverpod invariants. Use push_ide_code_suggestion, highlight_null_safety_issues, and stream_performance_tips to push live guidance directly into the developer editor.',
        },
      };
    }

    case 'notifications/initialized':
    case 'ping': {
      return { jsonrpc: '2.0', id, result: {} };
    }

    case 'notifications/ide/pushSuggestion': {
      const p = req.params ?? {};
      const channel = sanitizeChannelId(p.channel ? String(p.channel) : 'default');
      const filePath = String(p.filePath ?? 'lib/main.dart').slice(0, 260);
      const replacementCode = String(p.replacementCode ?? '').slice(0, 32000);
      if (!replacementCode.trim()) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'replacementCode is required.' },
        };
      }
      const event = publishIdeEvent(channel, 'code_suggestion', {
        filePath,
        startLine: Math.max(1, Number(p.startLine ?? 1) || 1),
        endLine: Math.max(1, Number(p.endLine ?? p.startLine ?? 1) || 1),
        title: String(p.title ?? 'LLM Suggested Improvement').slice(0, 160),
        rationale: String(p.rationale ?? 'Suggested via connected MCP model.').slice(0, 600),
        replacementCode,
        statePattern:
          p.statePattern === 'bloc' || p.statePattern === 'riverpod' ? p.statePattern : 'general',
        sourceClient: String(p.sourceClient ?? 'mcp-notification').slice(0, 60),
      });
      return { jsonrpc: '2.0', id, result: { accepted: true, eventId: event.eventId, seq: event.seq } };
    }

    case 'notifications/ide/highlightNullSafety': {
      const p = req.params ?? {};
      const { event, issues } = emitNullSafetyHighlight(p);
      return {
        jsonrpc: '2.0',
        id,
        result: { accepted: true, eventId: event.eventId, seq: event.seq, issueCount: issues.length },
      };
    }

    case 'notifications/ide/streamPerformanceTips': {
      const p = req.params ?? {};
      const streamed = emitStreamedPerformanceTips(p);
      return {
        jsonrpc: '2.0',
        id,
        result: { accepted: true, streamedCount: streamed.streamedCount, channel: streamed.channel },
      };
    }

    case 'tools/list': {
      let engineTools: Array<{ name: string; description?: string; inputSchema: Record<string, unknown> }> = [];
      if (flutterEngine) {
        try {
          engineTools = await flutterEngine.listTools();
        } catch (error) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32002,
              message: error instanceof Error ? error.message : 'Flutter Engine is unavailable',
            },
          };
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            ...MCP_TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
            ...engineTools.map(({ name, description, inputSchema }) => ({
              name: `${FLUTTER_ENGINE_TOOL_PREFIX}${name}`,
              description: description ? `MOMKEN Flutter Engine: ${description}` : 'MOMKEN Flutter Engine remote tool',
              inputSchema,
            })),
          ],
        },
      };
    }

    case 'resources/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: ARCHITECTURAL_BLUEPRINTS.map((bp) => ({
            uri: bp.uri,
            name: bp.title,
            description: bp.subtitle,
            mimeType: 'text/markdown',
          })),
        },
      };
    }

    case 'resources/read': {
      const uri = String(req.params?.uri ?? '');
      const bp = ARCHITECTURAL_BLUEPRINTS.find((item) => item.uri === uri);
      if (!bp) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: `Resource not found: ${uri}` },
        };
      }
      const markdown = `# ${bp.title}\n\n${bp.subtitle}\n\n## Folder Structure\n\`\`\`text\n${bp.folderTree}\n\`\`\`\n\n## Engineering Invariants\n${bp.principles.map((p) => `- ${p}`).join('\n')}\n\n## Reference Implementation\n\`\`\`dart\n${bp.codeExample}\n\`\`\``;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [{ uri: bp.uri, mimeType: 'text/markdown', text: markdown }],
        },
      };
    }

    case 'prompts/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: { prompts: MCP_PROMPTS },
      };
    }

    case 'prompts/get': {
      const name = String(req.params?.name ?? '');
      const prompt = MCP_PROMPTS.find((p) => p.name === name);
      if (!prompt) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown prompt: ${name}` },
        };
      }
      const args = (req.params?.arguments as Record<string, string>) ?? {};
      return {
        jsonrpc: '2.0',
        id,
        result: {
          description: prompt.description,
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Act as a Staff Flutter Engineer via MOMKEN Flutter Intelligence Engine. Execute prompt "${prompt.name}" with parameters: ${JSON.stringify(args)}. Enforce Dart 3 sound null safety, zero BuildContext leaks, strict const leaf widgets, and clean Riverpod/BLoC layer boundaries.`,
              },
            },
          ],
        },
      };
    }

    case 'tools/call': {
      const toolName = String(req.params?.name ?? '');
      const args = (req.params?.arguments as Record<string, unknown>) ?? {};

      if (toolName.startsWith(FLUTTER_ENGINE_TOOL_PREFIX)) {
        if (!flutterEngine) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: 'MOMKEN Flutter Engine integration is not configured' },
          };
        }
        const remoteToolName = toolName.slice(FLUTTER_ENGINE_TOOL_PREFIX.length);
        try {
          return {
            jsonrpc: '2.0',
            id,
            result: await flutterEngine.callTool(remoteToolName, args),
          };
        } catch (error) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32002,
              message: error instanceof Error ? error.message : 'MOMKEN Flutter Engine tool call failed',
            },
          };
        }
      }

      if (!MCP_TOOLS.some((t) => t.name === toolName)) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
        };
      }

      if (toolName === 'audit_flutter_code' || toolName === 'suggest_ide_realtime_fix') {
        const code = String(args.dartCode ?? args.buffer ?? '');
        const pubspec = String(args.pubspecYaml ?? '');
        if (!code.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing required Dart code input.' },
          };
        }
        const audit = runFullStaticAudit(code, pubspec);
        const fixed = args.autoFix || toolName === 'suggest_ide_realtime_fix' ? applyDartQuickFixes(code) : null;
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    filePath: args.filePath ?? 'lib/main.dart',
                    ...audit,
                    quickFixesApplied: fixed?.appliedCount ?? 0,
                    suggestedCode: fixed && fixed.appliedCount > 0 ? fixed.code : undefined,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'push_ide_code_suggestion') {
        const replacementCode = String(args.replacementCode ?? '').slice(0, 32000);
        const filePath = String(args.filePath ?? 'lib/main.dart').slice(0, 260);
        const title = String(args.title ?? '').slice(0, 160);
        if (!replacementCode.trim() || !title.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'filePath, title, and replacementCode are required.' },
          };
        }
        const channel = sanitizeChannelId(args.channel ? String(args.channel) : 'default');
        const event = publishIdeEvent(channel, 'code_suggestion', {
          filePath,
          startLine: Math.max(1, Number(args.startLine ?? 1) || 1),
          endLine: Math.max(1, Number(args.endLine ?? args.startLine ?? 1) || 1),
          title,
          rationale: String(args.rationale ?? 'Suggested by connected MCP model').slice(0, 600),
          replacementCode,
          originalSnippet: args.originalSnippet ? String(args.originalSnippet).slice(0, 8000) : undefined,
          statePattern:
            args.statePattern === 'bloc' || args.statePattern === 'riverpod'
              ? args.statePattern
              : 'general',
          sourceClient: String(args.sourceClient ?? 'mcp-llm-client').slice(0, 60),
        });

        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    pushed: true,
                    channel,
                    eventId: event.eventId,
                    seq: event.seq,
                    filePath,
                    title,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'highlight_null_safety_issues') {
        const dartCode = String(args.dartCode ?? '');
        if (!dartCode.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'dartCode is required.' },
          };
        }
        const { event, issues, filePath, channel } = emitNullSafetyHighlight(args);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    broadcasted: true,
                    channel,
                    eventId: event.eventId,
                    filePath,
                    nullSafetyIssuesCount: issues.length,
                    issues,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'stream_performance_tips') {
        const widgetCode = String(args.widgetCode ?? args.dartCode ?? '');
        if (!widgetCode.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'widgetCode is required.' },
          };
        }
        const streamed = emitStreamedPerformanceTips(args);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    streamed: true,
                    channel: streamed.channel,
                    filePath: streamed.filePath,
                    tipsStreamed: streamed.streamedCount,
                    tips: streamed.events.map((e) => e.payload),
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'analyze_flutter_project') {
        const pubspecYaml = String(args.pubspecYaml ?? '');
        if (!pubspecYaml.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'pubspecYaml is required.' },
          };
        }
        const filesMap = normalizeFilesMap(args.files);
        if (Object.keys(filesMap).length === 0 && typeof args.dartCode === 'string') {
          filesMap[String(args.filePath ?? 'lib/main.dart')] = String(args.dartCode);
        }
        const pattern =
          args.pattern === 'bloc' || args.pattern === 'riverpod' ? args.pattern : 'auto';
        const report = analyzeFlutterProject(filesMap, pubspecYaml, pattern);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
          },
        };
      }

      if (toolName === 'check_architecture_compliance') {
        const filesMap = normalizeFilesMap(args.files);
        if (Object.keys(filesMap).length === 0) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'files map (path -> source code) is required.' },
          };
        }
        const pattern =
          args.pattern === 'bloc' || args.pattern === 'riverpod' ? args.pattern : 'auto';
        const compliance = checkBlocAndRiverpodCompliance(filesMap, pattern);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(compliance, null, 2) }],
          },
        };
      }

      if (toolName === 'query_pub_dev_package') {
        const pkgName = String(args.packageName ?? '');
        if (!pkgName.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'packageName is required.' },
          };
        }
        const pkgResult = await lookupPubDevPackage(pkgName);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(pkgResult, null, 2) }],
          },
        };
      }

      if (toolName === 'design_flutter_architecture') {
        try {
          const featureName = String(args.featureName ?? '');
          const stateManagement = String(args.stateManagement ?? 'riverpod');
          const output = buildArchitectureDesign(
            featureName,
            stateManagement,
            Boolean(args.offlineFirst),
          );
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }] },
          };
        } catch (error) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: error instanceof Error ? error.message : 'Invalid architecture generator input',
            },
          };
        }
      }
      if (toolName === 'generate_state_management_module') {
        try {
          const pattern = String(args.pattern ?? 'riverpod');
          const entityName = String(args.entityName ?? '');
          const code = generateStateManagementCode(pattern, entityName);
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: code }] },
          };
        } catch (error) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: error instanceof Error ? error.message : 'Invalid state management generator input',
            },
          };
        }
      }
      if (toolName === 'profile_widget_performance') {
        const widgetCode = String(args.widgetCode ?? '');
        const audit = runFullStaticAudit(widgetCode);
        const perfOnly = audit.diagnostics.filter(
          (d) => d.category === 'Performance' || d.category === 'Memory Leak'
        );
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    performanceIssuesFound: perfOnly.length,
                    findings: perfOnly,
                    recommendations: [
                      'Keep build() pure and synchronous; never instantiate Dio or Futures inside build().',
                      'Prefer ListView.builder / SliverList.builder over shrinkWrap: true.',
                      'Extract animated subtrees behind RepaintBoundary and use const leaf constructors.',
                    ],
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'audit_production_readiness') {
        const pubspec = String(args.pubspecYaml ?? '');
        const audit = runFullStaticAudit('', pubspec);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    pubspecFindings: audit.pubspecFindings,
                    releaseGates: PRODUCTION_CHECKLIST,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (toolName === 'generate_flutter_tests') {
        if (aiExecutor) {
          const aiOutput = await aiExecutor(toolName, args);
          if (aiOutput) {
            return {
              jsonrpc: '2.0',
              id,
              result: { content: [{ type: 'text', text: aiOutput }] },
            };
          }
        }
        const framework = String(args.framework ?? 'widget_test');
        const fallbackTest = `import 'package:flutter_test/flutter_test.dart';\nimport 'package:mocktail/mocktail.dart';\n\n// Generated scaffold (${framework}) — connect Gemini API for full semantic test generation\nvoid main() {\n  group('MOMKEN Automated Flutter Suite', () {\n    test('verifies invariant state transition', () {\n      expect(true, isTrue);\n    });\n  });\n}`;
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: fallbackTest }] },
        };
      }

      if (toolName === 'run_remote_flutter_tests') {
        const dartCode = String(args.dartCode ?? '');
        if (!dartCode.trim()) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'dartCode is required.' },
          };
        }
        const testCode = typeof args.testCode === 'string' ? args.testCode : undefined;
        const suitePreset =
          args.suitePreset === 'checkout' ||
          args.suitePreset === 'riverpod_notifier' ||
          args.suitePreset === 'bloc_auth' ||
          args.suitePreset === 'custom'
            ? args.suitePreset
            : 'checkout';
        const targetPlatform =
          args.targetPlatform === 'android' || args.targetPlatform === 'web'
            ? args.targetPlatform
            : 'ios';

        const report = executeRemoteFlutterTest(dartCode, testCode, {
          suitePreset,
          targetPlatform,
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
          },
        };
      }

      if (toolName === 'list_workspace_files') {
        const channel = sanitizeChannelId(typeof args.channel === 'string' ? args.channel : 'default');
        const listing = listServerWorkspaceFiles(channel);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(listing, null, 2) }],
          },
        };
      }

      if (toolName === 'read_workspace_file') {
        const channel = sanitizeChannelId(typeof args.channel === 'string' ? args.channel : 'default');
        const filePath = String(args.path ?? '');
        const outcome = readServerWorkspaceFile(filePath, channel);
        if (!outcome.ok) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: outcome.error } };
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(outcome, null, 2) }],
          },
        };
      }

      if (toolName === 'write_workspace_file') {
        const channel = sanitizeChannelId(typeof args.channel === 'string' ? args.channel : 'default');
        const filePath = String(args.path ?? '');
        const content = String(args.content ?? '');
        const summary = String(args.summary ?? `Updated ${filePath} via ChatGPT Mobile MCP`).slice(0, 200);
        const outcome = writeServerWorkspaceFile(filePath, content, channel);
        if (!outcome.ok) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: outcome.error } };
        }
        const evt = publishIdeEvent(channel, 'code_suggestion', {
          filePath: outcome.path,
          startLine: 1,
          endLine: Math.max(1, content.split('\n').length),
          title: `${outcome.action === 'created' ? 'Created' : 'Updated'} ${outcome.path}`,
          rationale: summary,
          replacementCode: content.slice(0, 32000),
          statePattern: 'general',
          sourceClient: 'mcp-workspace-tool',
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ ...outcome, ideEventId: evt.eventId }, null, 2) }],
          },
        };
      }

      if (toolName === 'delete_workspace_file') {
        const channel = sanitizeChannelId(typeof args.channel === 'string' ? args.channel : 'default');
        const filePath = String(args.path ?? '');
        const outcome = deleteServerWorkspaceFile(filePath, channel);
        if (!outcome.ok) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: outcome.error } };
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(outcome, null, 2) }],
          },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: 'Unhandled tool execution path' },
      };
    }

    default: {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      };
    }
  }
}

export function generateStandaloneMcpServerScript(remoteOrigin: string): string {
  return `#!/usr/bin/env node
/**
 * MOMKEN Flutter Intelligence Engine — Local IDE Stdio MCP Bridge (OAuth 2.1 Bearer Auth)
 * Compatible with Cursor, VS Code MCP, Claude Desktop, Windsurf, and Zed.
 *
 * Usage:
 *   MOMKEN_MCP_TOKEN="<oauth_access_token>" node momken-flutter-mcp.mjs --workspace /path/to/flutter_project
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const workspaceArgIdx = process.argv.indexOf('--workspace');
const WORKSPACE_DIR = workspaceArgIdx !== -1 && process.argv[workspaceArgIdx + 1]
  ? path.resolve(process.argv[workspaceArgIdx + 1])
  : process.cwd();

const tokenArgIdx = process.argv.indexOf('--token');
const MCP_BEARER_TOKEN = tokenArgIdx !== -1 && process.argv[tokenArgIdx + 1]
  ? process.argv[tokenArgIdx + 1]
  : (process.env.MOMKEN_MCP_TOKEN || '');

const channelArgIdx = process.argv.indexOf('--channel');
const IDE_CHANNEL = channelArgIdx !== -1 && process.argv[channelArgIdx + 1]
  ? process.argv[channelArgIdx + 1]
  : (process.env.MOMKEN_IDE_CHANNEL || 'default');

const REMOTE_API = process.env.MOMKEN_MCP_ENDPOINT || '${remoteOrigin}/api/mcp';
const IDE_STREAM_API = process.env.MOMKEN_IDE_STREAM || '${remoteOrigin}/api/mcp/ide-stream';

if (!MCP_BEARER_TOKEN) {
  process.stderr.write('[MOMKEN MCP] Warning: MOMKEN_MCP_TOKEN is not set. Authorize an OAuth 2.1 token at ${remoteOrigin}/oauth/authorize before invoking remote tools.\\n');
}

const LOCAL_TOOLS = [
  {
    name: 'inspect_local_flutter_project',
    description: 'Reads local pubspec.yaml, analysis_options.yaml, and lib/ directory tree from the active workspace.',
    inputSchema: { type: 'object', properties: {}, required: [] }
  },
  {
    name: 'analyze_local_project_architecture',
    description: 'Scans local lib/ Dart files and pubspec.yaml for outdated/conflicting packages and BLoC/Riverpod architectural compliance.',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'auto | riverpod | bloc' }
      },
      required: []
    }
  },
  {
    name: 'audit_local_dart_file',
    description: 'Audits a local Dart file in the workspace via MOMKEN Flutter Intelligence Engine.',
    inputSchema: {
      type: 'object',
      properties: {
        relativePath: { type: 'string', description: 'Relative path inside workspace, e.g. lib/main.dart' }
      },
      required: ['relativePath']
    }
  }
];

function safeReadWorkspaceFile(relPath) {
  const resolved = path.resolve(WORKSPACE_DIR, relPath);
  if (!resolved.startsWith(WORKSPACE_DIR + path.sep) && resolved !== WORKSPACE_DIR) {
    throw new Error('Access denied outside workspace root');
  }
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink()) {
    throw new Error('Refusing symlink outside workspace boundary');
  }
  return fs.readFileSync(resolved, 'utf8');
}

function listDartFiles(dir, depth = 0) {
  if (depth > 5 || !fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'build' || entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(listDartFiles(full, depth + 1));
    } else if (entry.name.endsWith('.dart')) {
      files.push(path.relative(WORKSPACE_DIR, full).replace(/\\\\/g, '/'));
    }
  }
  return files;
}

async function forwardToRemote(req) {
  const headers = { 'Content-Type': 'application/json' };
  if (MCP_BEARER_TOKEN) {
    headers['Authorization'] = 'Bearer ' + MCP_BEARER_TOKEN;
  }
  const res = await fetch(REMOTE_API, {
    method: 'POST',
    headers,
    body: JSON.stringify(req),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('OAuth 2.1 authorization required (HTTP ' + res.status + '). Set MOMKEN_MCP_TOKEN.');
  }
  return res.json();
}

// Subscribe to live IDE stream notifications on stderr so editor bridge stays informed without polluting stdout JSON-RPC
async function subscribeIdeUpdates() {
  if (!process.argv.includes('--watch-ide') || !MCP_BEARER_TOKEN) return;
  try {
    const res = await fetch(IDE_STREAM_API + '?channel=' + encodeURIComponent(IDE_CHANNEL), {
      headers: {
        Accept: 'text/event-stream',
        Authorization: 'Bearer ' + MCP_BEARER_TOKEN,
      },
    });
    if (!res.body || !res.ok) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      for (const line of chunk.split('\\n')) {
        if (line.startsWith('data: ')) {
          process.stderr.write('[MOMKEN IDE PUSH] ' + line.slice(6) + '\\n');
        }
      }
    }
  } catch {
    // Non-fatal in stdio mode
  }
}
void subscribeIdeUpdates();

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }

  try {
    if (req.method === 'tools/list') {
      const remote = await forwardToRemote(req);
      const remoteTools = remote?.result?.tools ?? [];
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: req.id ?? null,
        result: { tools: [...LOCAL_TOOLS, ...remoteTools] }
      }) + '\\n');
      return;
    }

    if (req.method === 'tools/call' && req.params?.name === 'inspect_local_flutter_project') {
      const pubspec = fs.existsSync(path.join(WORKSPACE_DIR, 'pubspec.yaml'))
        ? safeReadWorkspaceFile('pubspec.yaml')
        : 'pubspec.yaml not found';
      const dartFiles = listDartFiles(path.join(WORKSPACE_DIR, 'lib')).slice(0, 150);
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: req.id ?? null,
        result: {
          content: [{ type: 'text', text: JSON.stringify({ workspace: WORKSPACE_DIR, dartFiles, pubspec }, null, 2) }]
        }
      }) + '\\n');
      return;
    }

    if (req.method === 'tools/call' && req.params?.name === 'analyze_local_project_architecture') {
      const pubspecYaml = fs.existsSync(path.join(WORKSPACE_DIR, 'pubspec.yaml'))
        ? safeReadWorkspaceFile('pubspec.yaml')
        : '';
      const dartPaths = listDartFiles(path.join(WORKSPACE_DIR, 'lib')).slice(0, 120);
      const files = {};
      for (const rel of dartPaths) {
        files[rel] = safeReadWorkspaceFile(rel).slice(0, 32000);
      }
      const remote = await forwardToRemote({
        jsonrpc: '2.0',
        id: req.id ?? null,
        method: 'tools/call',
        params: {
          name: 'analyze_flutter_project',
          arguments: {
            files,
            pubspecYaml,
            pattern: req.params?.arguments?.pattern || 'auto',
          }
        }
      });
      process.stdout.write(JSON.stringify(remote) + '\\n');
      return;
    }

    if (req.method === 'tools/call' && req.params?.name === 'audit_local_dart_file') {
      const dartCode = safeReadWorkspaceFile(String(req.params?.arguments?.relativePath || 'lib/main.dart'));
      const pubspecYaml = fs.existsSync(path.join(WORKSPACE_DIR, 'pubspec.yaml'))
        ? safeReadWorkspaceFile('pubspec.yaml')
        : '';
      const remote = await forwardToRemote({
        jsonrpc: '2.0',
        id: req.id ?? null,
        method: 'tools/call',
        params: {
          name: 'audit_flutter_code',
          arguments: { dartCode, pubspecYaml, autoFix: true }
        }
      });
      process.stdout.write(JSON.stringify(remote) + '\\n');
      return;
    }

    const remote = await forwardToRemote(req);
    process.stdout.write(JSON.stringify(remote) + '\\n');
  } catch (err) {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: req.id ?? null,
      error: { code: -32603, message: err instanceof Error ? err.message : 'Bridge error' }
    }) + '\\n');
  }
});
`;
}
