import { runDartAstAnalysis } from './dart-ast-linter';
import {
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  normalizeFlutterFilePath,
  type WorkspaceFileLanguage,
} from './workspace-files';

export type SkillCategory = 'Architecture' | 'State' | 'Diagnostics' | 'Testing' | 'Release';

export interface FlutterSkill {
  id: string;
  name: string;
  category: SkillCategory;
  summary: string;
  triggerRule: string;
  mcpToolsUsed: string[];
  rulesCount: number;
  systemInstructionFragment: string;
  outputContract: string;
  sampleTask: string;
}

export interface FlutterAgent {
  id: string;
  name: string;
  roleTitle: string;
  focusSummary: string;
  statePreference: 'riverpod' | 'bloc' | 'agnostic';
  defaultSkillIds: string[];
  recommendedModel: string;
  personaPrompt: string;
  starterTask: string;
  starterCode: string;
  isCustom?: boolean;
}

export interface SkillPreflightResult {
  activeSkillCount: number;
  boundMcpTools: string[];
  astNodeCount: number;
  findingCount: number;
  criticalFindings: number;
  fixableCount: number;
  detectedSignals: string[];
  recommendedSkillIds: string[];
}

export interface WorkspaceContextFile {
  path: string;
  content: string;
}

export interface WorkspaceContextInput {
  workspaceName?: string;
  pubspecYaml?: string;
  files?: WorkspaceContextFile[];
}

export interface ParsedAgentPatchFile {
  path: string;
  content: string;
  language: WorkspaceFileLanguage;
  lineCount: number;
}

export const SKILL_CATEGORIES: Array<SkillCategory | 'All'> = [
  'All',
  'Architecture',
  'State',
  'Diagnostics',
  'Testing',
  'Release',
];

export const FLUTTER_SKILLS: FlutterSkill[] = [
  {
    id: 'clean-architecture-planner',
    name: 'Clean Architecture Planner',
    category: 'Architecture',
    summary:
      'Enforces feature-first layering across data, domain, and presentation with pure domain contracts and GoRouter route guards.',
    triggerRule: 'Triggered when scaffolding modules, splitting bloated StatefulWidgets, or auditing lib/features/** boundaries.',
    mcpToolsUsed: ['design_flutter_architecture', 'analyze_flutter_project', 'check_architecture_compliance'],
    rulesCount: 9,
    systemInstructionFragment:
      'SKILL [Clean Architecture Planner]: Enforce strict feature-first boundaries (lib/features/<feature>/{data,domain,presentation}). Domain repositories and entities must never import package:flutter/material.dart or BuildContext. Use abstract interface repository contracts and sealed Result/Failure types.',
    outputContract: 'Produce feature folder tree, pure domain contract, and boundary violation fixes.',
    sampleTask: 'Refactor this screen and repository into a feature-first Clean Architecture slice with sealed failure states.',
  },
  {
    id: 'dart3-null-safety-auditor',
    name: 'Dart 3 Null-Safety & AST Auditor',
    category: 'Diagnostics',
    summary:
      'Eliminates bang (!) operators, untyped dynamic leaks, mutable late fields, and non-exhaustive switch statements.',
    triggerRule: 'Triggered on Dart source inspection, null-dereference traces, or legacy Dart 2 migration.',
    mcpToolsUsed: ['audit_flutter_code', 'highlight_null_safety_issues', 'push_ide_code_suggestion'],
    rulesCount: 14,
    systemInstructionFragment:
      'SKILL [Dart 3 Null-Safety & AST Auditor]: Forbid null-assertion (!) operators and untyped dynamic JSON payloads. Replace nullable boolean chains and uninitialized late fields with required final constructors, local promotion, Dart 3 records, and exhaustive switch expressions over sealed classes.',
    outputContract: 'List line-specific null-safety hazards and return strictly typed Dart 3 replacements.',
    sampleTask: 'Audit this Dart file for sound null-safety hazards, replace bang operators, and enforce exhaustive sealed matching.',
  },
  {
    id: 'riverpod-async-codegen',
    name: 'Riverpod 2.6+ Codegen Architect',
    category: 'State',
    summary:
      'Generates @riverpod AsyncNotifier providers with AsyncValue.guard, ref.onDispose cancellation, and safe ref.read callbacks.',
    triggerRule: 'Triggered when designing reactive state, async mutations, caching, or migrating away from ChangeNotifier.',
    mcpToolsUsed: ['scaffold_state_management', 'check_architecture_compliance'],
    rulesCount: 11,
    systemInstructionFragment:
      'SKILL [Riverpod 2.6+ Codegen Architect]: Prefer @riverpod annotated AsyncNotifier or Notifier classes over legacy StateNotifierProvider or ChangeNotifier. Cancel HTTP requests via ref.onDispose, wrap async actions with AsyncValue.guard, use ref.watch in build(), and use ref.read strictly inside user callbacks.',
    outputContract: 'Provide compilable @riverpod notifier code with AsyncValue pattern matching in ConsumerWidget.',
    sampleTask: 'Convert this stateful API controller into a @riverpod AsyncNotifier with proper ref.onDispose cleanup.',
  },
  {
    id: 'bloc-concurrency-guard',
    name: 'BLoC 9.x & Concurrency Guard',
    category: 'State',
    summary:
      'Structures unidirectional Event -> Bloc -> Freezed/Equatable State flows with bloc_concurrency transformers.',
    triggerRule: 'Triggered for enterprise event-sourced flows, search debouncing, payment idempotency, or BlocObserver logging.',
    mcpToolsUsed: ['scaffold_state_management', 'check_architecture_compliance'],
    rulesCount: 10,
    systemInstructionFragment:
      'SKILL [BLoC 9.x & Concurrency Guard]: Enforce immutable Freezed or Equatable states paired with sealed Event classes. Specify explicit bloc_concurrency transformers (droppable for submissions, restartable for typeahead search) and clean close() stream cancellations.',
    outputContract: 'Deliver Event, State, and Bloc implementation with explicit event transformers.',
    sampleTask: 'Design a checkout BLoC using droppable() submit concurrency and sealed Dart 3 states.',
  },
  {
    id: 'widget-120hz-perf-tuner',
    name: '120Hz Impeller Performance Tuner',
    category: 'Diagnostics',
    summary:
      'Eliminates 8.3ms frame budget jank: replaces shrinkWrap lists with Slivers, adds const constructors, and isolates heavy JSON.',
    triggerRule: 'Triggered when UI code contains nested scrollables, missing dispose(), async BuildContext gaps, or large JSON decoding.',
    mcpToolsUsed: ['stream_performance_tips', 'audit_flutter_code', 'push_ide_code_suggestion'],
    rulesCount: 12,
    systemInstructionFragment:
      'SKILL [120Hz Impeller Performance Tuner]: Target 120Hz (8.3ms frame budget). Flag shrinkWrap: true in unbounded lists, move jsonDecode of payloads >50KB to Isolate.run, verify context.mounted checks after every await, require const on leaf widgets, and dispose all AnimationController/TextEditingController/Timer instances.',
    outputContract: 'Rank frame bottlenecks by severity and emit drop-in optimized widget subtrees.',
    sampleTask: 'Profile this checkout widget for 120Hz jank, async BuildContext hazards, and controller leaks.',
  },
  {
    id: 'pubdev-stack-advisor',
    name: 'pub.dev Dependency Governance',
    category: 'Architecture',
    summary:
      'Audits pubspec.yaml for outdated versions, conflicting state packages, and high-pub-point Dart 3 replacements.',
    triggerRule: 'Triggered when inspecting pubspec.yaml or selecting packages from pub.dev.',
    mcpToolsUsed: ['query_pub_dev_package', 'analyze_flutter_project'],
    rulesCount: 8,
    systemInstructionFragment:
      'SKILL [pub.dev Dependency Governance]: Inspect pubspec.yaml for SDK >=3.5.0 constraints, flag conflicting dual state managers (e.g., flutter_riverpod + flutter_bloc), check major version freshness (dio, go_router, freezed, drift, flutter_secure_storage), and justify every transitive dependency.',
    outputContract: 'Provide cleaned pubspec.yaml diff and package rationale.',
    sampleTask: 'Recommend a conflict-free pub.dev dependency stack for an offline-capable fintech Flutter app.',
  },
  {
    id: 'patrol-widget-test-gen',
    name: 'Patrol & Test Suite Engineer',
    category: 'Testing',
    summary:
      'Writes deterministic ProviderContainer / blocTest unit tests, mocktail widget tests, and Patrol E2E verification flows.',
    triggerRule: 'Triggered after generating or refactoring features, state machines, or critical user journeys.',
    mcpToolsUsed: ['generate_flutter_tests', 'audit_flutter_code'],
    rulesCount: 9,
    systemInstructionFragment:
      'SKILL [Patrol & Test Suite Engineer]: Generate fast, isolated unit tests using ProviderContainer(overrides: [...]) or blocTest<B, S>() with mocktail, plus widget pump tests covering loading, error recovery, and controller disposal verification.',
    outputContract: 'Output runnable _test.dart files covering happy path, error recovery, and cancellation.',
    sampleTask: 'Generate comprehensive unit and widget tests using mocktail verifying async error recovery and dispose.',
  },
  {
    id: 'store-release-hardener',
    name: 'App Store & Play Store Hardener',
    category: 'Release',
    summary:
      'Verifies flutter_secure_storage usage, symbol obfuscation flags, Apple PrivacyInfo.xcprivacy, and R8/ProGuard readiness.',
    triggerRule: 'Triggered during pre-release checks, security audits, or token persistence reviews.',
    mcpToolsUsed: ['audit_production_readiness', 'analyze_flutter_project'],
    rulesCount: 10,
    systemInstructionFragment:
      'SKILL [App Store & Play Store Hardener]: Reject tokens stored in SharedPreferences or hardcoded API secrets. Require flutter_secure_storage, release build flags (--obfuscate --split-debug-info), Android R8 shrinking, iOS PrivacyInfo.xcprivacy declarations, and strict very_good_analysis lint gates.',
    outputContract: 'Return concrete release blockers, security remediations, and verified build command flags.',
    sampleTask: 'Review this authentication persistence snippet and produce Play Store + App Store release hardening fixes.',
  },
];

const LEAKY_CHECKOUT_CODE = `import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'dart:convert';

class CheckoutSummaryCard extends StatefulWidget {
  final String? couponCode;
  final List<Map<String, dynamic>> lineItems;

  const CheckoutSummaryCard({super.key, this.couponCode, required this.lineItems});

  @override
  State<CheckoutSummaryCard> createState() => _CheckoutSummaryCardState();
}

class _CheckoutSummaryCardState extends State<CheckoutSummaryCard> {
  final TextEditingController _noteController = TextEditingController();
  late String _activeOrderId;

  Future<void> _submitOrder(dynamic payload) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('auth_token', payload['token']);
    final code = widget.couponCode!;
    final parsed = jsonDecode(payload['rawReceipt']);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Submitted $code: $parsed')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      shrinkWrap: true,
      itemCount: widget.lineItems.length,
      itemBuilder: (context, index) {
        final item = widget.lineItems[index];
        return Container(
          color: Colors.amber.withOpacity(0.12),
          child: Text(item['title']),
        );
      },
    );
  }
}`;

export const BUILTIN_FLUTTER_AGENTS: FlutterAgent[] = [
  {
    id: 'principal-architect',
    name: 'Principal Flutter Architect',
    roleTitle: 'Clean Architecture & Riverpod Lead',
    focusSummary:
      'Designs scalable feature-first Flutter codebases, enforces strict domain boundaries, and picks clean pub.dev stacks.',
    statePreference: 'riverpod',
    defaultSkillIds: [
      'clean-architecture-planner',
      'riverpod-async-codegen',
      'dart3-null-safety-auditor',
      'pubdev-stack-advisor',
    ],
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      'Act as Principal Flutter Architect. Prioritize maintainable feature-first boundaries, immutable domain entities, and clean Riverpod 2.6+ state orchestration before writing widget trees.',
    starterTask:
      'Refactor this leaky checkout widget into a clean feature-first Riverpod slice with a pure domain entity, sealed failure state, and zero BuildContext async gaps.',
    starterCode: LEAKY_CHECKOUT_CODE,
  },
  {
    id: 'null-safety-ast-auditor',
    name: 'Dart 3 Null-Safety & AST Auditor',
    roleTitle: 'Static Analysis & Sound Typing Specialist',
    focusSummary:
      'Hunts bang (!) assertions, dynamic leaks, late initialization risks, and converts legacy patterns into Dart 3 sealed switches.',
    statePreference: 'agnostic',
    defaultSkillIds: [
      'dart3-null-safety-auditor',
      'widget-120hz-perf-tuner',
    ],
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      'Act as a Dart 3 compiler and static AST reviewer. Explain every null-safety and lifecycle violation with exact line references, then output zero-warning sound Dart 3 code.',
    starterTask:
      'Run a deep Dart 3 null-safety and lifecycle audit on this widget. Fix TextEditingController leaks, bang operators, late risk, and deprecated Color.withOpacity.',
    starterCode: LEAKY_CHECKOUT_CODE,
  },
  {
    id: 'state-engine-specialist',
    name: 'Riverpod & BLoC State Engineer',
    roleTitle: 'Reactive State & Concurrency Architect',
    focusSummary:
      'Builds deterministic state machines using @riverpod AsyncNotifier or flutter_bloc 9.x with bloc_concurrency and full unit test suites.',
    statePreference: 'bloc',
    defaultSkillIds: [
      'bloc-concurrency-guard',
      'riverpod-async-codegen',
      'patrol-widget-test-gen',
    ],
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      'Act as a Flutter State Management Specialist fluent in both @riverpod 2.6+ and flutter_bloc 9.x. Prevent race conditions, duplicate submits, and untested edge states.',
    starterTask:
      'Design a resilient OrderSubmissionBloc (using droppable submit concurrency + Freezed/sealed states) alongside matching blocTest unit tests.',
    starterCode: `sealed class OrderState {
  const OrderState();
}

class OrderInitial extends OrderState {
  const OrderInitial();
}

class OrderSubmitting extends OrderState {
  const OrderSubmitting();
}`,
  },
  {
    id: 'frame-120hz-profiler',
    name: '120Hz Impeller Performance Tuner',
    roleTitle: 'Rendering, Isolates & Memory Profiler',
    focusSummary:
      'Eliminates shader/layout jank under 8.3ms frame budgets by converting shrinkWrap lists to Slivers and moving JSON off the main isolate.',
    statePreference: 'agnostic',
    defaultSkillIds: [
      'widget-120hz-perf-tuner',
      'dart3-null-safety-auditor',
      'patrol-widget-test-gen',
    ],
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      'Act as an Impeller 120Hz Performance Engineer. Identify O(N) layout traps, un-consted rebuild amplification, main-isolate JSON stalls, and controller memory leaks.',
    starterTask:
      'Optimize this scrolling product feed for 120Hz Impeller rendering: remove shrinkWrap traps, offload JSON decoding to Isolate.run, and add const leaf constructors.',
    starterCode: LEAKY_CHECKOUT_CODE,
  },
  {
    id: 'store-release-gatekeeper',
    name: 'Production Release Gatekeeper',
    roleTitle: 'Security, Store Policy & CI Hardening',
    focusSummary:
      'Audits credential storage, obfuscation build flags, Apple PrivacyInfo manifests, and dependency risks before Play Store / App Store submission.',
    statePreference: 'riverpod',
    defaultSkillIds: [
      'store-release-hardener',
      'pubdev-stack-advisor',
      'patrol-widget-test-gen',
      'dart3-null-safety-auditor',
    ],
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      'Act as a Mobile Release & Security Gatekeeper. Flag insecure SharedPreferences token writes, missing obfuscation configs, and fragile third-party packages.',
    starterTask:
      'Inspect this checkout token persistence logic for App Store & Play Store security compliance and rewrite using flutter_secure_storage.',
    starterCode: LEAKY_CHECKOUT_CODE,
  },
];

export function getActiveSkillsForAgent(
  agent: FlutterAgent,
  enabledSkillIds?: string[],
  allSkills: FlutterSkill[] = FLUTTER_SKILLS
): FlutterSkill[] {
  const targetIds = new Set(enabledSkillIds ?? agent.defaultSkillIds);
  return allSkills.filter((skill) => targetIds.has(skill.id));
}

export function getBoundMcpTools(skills: FlutterSkill[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const skill of skills) {
    for (const tool of skill.mcpToolsUsed) {
      if (!seen.has(tool)) {
        seen.add(tool);
        ordered.push(tool);
      }
    }
  }
  return ordered;
}

export function filterAgentSkills(
  skills: FlutterSkill[],
  query: string,
  category: SkillCategory | 'All'
): FlutterSkill[] {
  const q = query.trim().toLowerCase();
  return skills.filter((skill) => {
    const matchesCategory = category === 'All' || skill.category === category;
    if (!matchesCategory) return false;
    if (!q) return true;
    return (
      skill.name.toLowerCase().includes(q) ||
      skill.summary.toLowerCase().includes(q) ||
      skill.category.toLowerCase().includes(q) ||
      skill.mcpToolsUsed.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export function composeAgentSystemInstruction(
  agent: FlutterAgent,
  activeSkills: FlutterSkill[]
): string {
  const tools = getBoundMcpTools(activeSkills);
  const skillBlocks =
    activeSkills.length > 0
      ? activeSkills.map((s, i) => `${i + 1}. ${s.systemInstructionFragment}`).join('\n')
      : 'No specialized skills attached; apply baseline Dart 3 sound null safety and clean Flutter conventions.';

  return [
    `Agent Identity: ${agent.name} (${agent.roleTitle})`,
    `State Architecture Preference: ${agent.statePreference}`,
    `Persona Directive: ${agent.personaPrompt}`,
    '',
    'Loaded MOMKEN Engineering Skills:',
    skillBlocks,
    '',
    `Bound MCP Tools Available: ${tools.length > 0 ? tools.join(', ') : 'none'}`,
    'Response Format: Summarize top findings concisely, cite exact rules violated, and provide compilable Dart 3 code.',
  ].join('\n');
}

export function runSkillPreflightAudit(
  dartCode: string,
  activeSkills: FlutterSkill[]
): SkillPreflightResult {
  const ast = runDartAstAnalysis(dartCode, { strictness: 'strict_null_safety' });
  const signals: string[] = [];
  const recommended = new Set<string>();

  if (/\w+!\s*[.;)\],[]/.test(dartCode) || /\blate\s+/.test(dartCode) || /\bdynamic\b/.test(dartCode)) {
    signals.push('Null-safety hazard (!, late, or dynamic)');
    recommended.add('dart3-null-safety-auditor');
  }
  if (/shrinkWrap\s*:\s*true/.test(dartCode) || /jsonDecode\s*\(/.test(dartCode) || /TextEditingController|AnimationController/.test(dartCode)) {
    signals.push('120Hz layout or controller lifecycle pattern detected');
    recommended.add('widget-120hz-perf-tuner');
  }
  if (/SharedPreferences|auth_token|password|secret/i.test(dartCode)) {
    signals.push('Sensitive token persistence signal');
    recommended.add('store-release-hardener');
  }
  if (/StatefulWidget|setState\s*\(|ChangeNotifier/.test(dartCode)) {
    signals.push('Legacy stateful controller candidate for Riverpod/BLoC');
    recommended.add('riverpod-async-codegen');
    recommended.add('clean-architecture-planner');
  }
  if (/Bloc<|Cubit<|Emitter</.test(dartCode)) {
    signals.push('BLoC architecture context detected');
    recommended.add('bloc-concurrency-guard');
  }

  return {
    activeSkillCount: activeSkills.length,
    boundMcpTools: getBoundMcpTools(activeSkills),
    astNodeCount: ast.metrics.astNodeCount,
    findingCount: ast.findings.length,
    criticalFindings: ast.findings.filter((f) => f.severity === 'error').length,
    fixableCount: ast.findings.filter((f) => f.fixable).length,
    detectedSignals: signals,
    recommendedSkillIds: Array.from(recommended),
  };
}

export function buildAgentSkillExecutionInput(
  agent: FlutterAgent,
  activeSkills: FlutterSkill[],
  userTask: string,
  dartCode = '',
  preflight?: SkillPreflightResult,
  workspaceContext?: WorkspaceContextInput
): string {
  const preflightBlock = preflight
    ? [
        `Preflight AST Nodes: ${preflight.astNodeCount}`,
        `Preflight Diagnostics: ${preflight.findingCount} total (${preflight.criticalFindings} errors, ${preflight.fixableCount} auto-fixable)`,
        `Detected Signals: ${preflight.detectedSignals.length > 0 ? preflight.detectedSignals.join('; ') : 'None'}`,
      ].join('\n')
    : 'Preflight: Not supplied';

  const deliverables =
    activeSkills.length > 0
      ? activeSkills.map((s) => `- ${s.name}: ${s.outputContract}`).join('\n')
      : '- Provide clean Dart 3 guidance.';

  let workspaceBlock = '';
  if (workspaceContext) {
    const parts: string[] = [];
    if (workspaceContext.workspaceName) {
      parts.push(`Workspace Name: ${workspaceContext.workspaceName}`);
    }
    if (workspaceContext.pubspecYaml?.trim()) {
      parts.push(
        `pubspec.yaml:\n\`\`\`yaml\n${workspaceContext.pubspecYaml.trim().slice(0, 4000)}\n\`\`\``
      );
    }
    const files = Array.isArray(workspaceContext.files) ? workspaceContext.files.slice(0, 10) : [];
    if (files.length > 0) {
      let budget = 22000;
      parts.push(`Workspace File Tree (${files.length} attached):`);
      for (const f of files) {
        if (budget <= 0) break;
        const snippet = f.content.slice(0, Math.min(4500, budget));
        budget -= snippet.length;
        const lang = inferLanguageFromPath(f.path);
        parts.push(`### \`${f.path}\`\n\`\`\`${lang}\n${snippet}\n\`\`\``);
      }
    }
    if (parts.length > 0) {
      workspaceBlock = [
        '',
        'Active Multi-File Workspace Context:',
        ...parts,
        '',
        'Multi-File Patch Output Format: Whenever creating or modifying files in the workspace, precede each fenced code block with a heading or comment specifying its exact relative path (e.g., `### \`lib/features/orders/orders_screen.dart\`` or `// file: lib/...dart`).',
      ].join('\n');
    }
  }

  return [
    `Active Agent: ${agent.name}`,
    `Task Request:\n${userTask.trim()}`,
    '',
    'Expected Skill Deliverables:',
    deliverables,
    '',
    preflightBlock,
    workspaceBlock,
    dartCode.trim()
      ? `\nAttached Dart Focus Buffer:\n\`\`\`dart\n${dartCode.trim().slice(0, 20000)}\n\`\`\``
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseAgentMultiFilePatches(markdown: string): ParsedAgentPatchFile[] {
  if (!markdown || !markdown.trim()) return [];
  const results = new Map<string, ParsedAgentPatchFile>();
  const lines = markdown.split('\n');

  let pendingHintPath: string | null = null;
  const extractCandidatePath = (text: string): string | null => {
    const match = text.match(
      /(?:`|"|'|\/\/\s*(?:file|path)\s*:\s*|#\s*(?:file|path)\s*:\s*|\b)([^\s`"'()]+\.(?:dart|yaml|yml|md))(?=`|"|'|\s|$|:|\))/i
    );
    if (!match) return null;
    const normalized = normalizeFlutterFilePath(match[1]);
    return isSafeFlutterFilePath(normalized) ? normalized : null;
  };

  const extractCommentDirectivePath = (line: string): string | null => {
    const commentMatch = line.match(/^\s*(?:\/\/|#)\s*(?:(?:file|path)\s*:\s*)?(.+)$/i);
    if (!commentMatch) return null;
    return extractCandidatePath(commentMatch[1]);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceOpen = line.match(/^```([a-zA-Z0-9_-]*)(.*)$/);
    if (!fenceOpen) {
      if (line.trim()) {
        if (/\.(?:dart|yaml|yml|md)\b/i.test(line) || /\.\.\//.test(line)) {
          pendingHintPath = extractCandidatePath(line);
        }
      }
      continue;
    }

    // Read fenced block body until closing ```
    const trailingInfo = fenceOpen[2] ?? '';
    const blockLines: string[] = [];
    let j = i + 1;
    while (j < lines.length && !lines[j].startsWith('```')) {
      blockLines.push(lines[j]);
      j++;
    }
    i = j;

    if (blockLines.length === 0) continue;

    // Priority: path on fence info string -> comment directive inside block line 0 -> preceding heading/line
    let resolvedPath =
      extractCandidatePath(trailingInfo) ??
      extractCommentDirectivePath(blockLines[0]) ??
      pendingHintPath;

    if (!resolvedPath && /^ya?ml$/i.test(fenceOpen[1]) && /\bdependencies\s*:/.test(blockLines.join('\n'))) {
      resolvedPath = 'pubspec.yaml';
    }

    if (resolvedPath && isSafeFlutterFilePath(resolvedPath)) {
      let cleanedBody = blockLines.join('\n');
      // Strip redundant leading `// file: ...` directive line if present
      if (/^\s*(?:\/\/|#)\s*(?:file|path)\s*:\s*/i.test(blockLines[0])) {
        cleanedBody = blockLines.slice(1).join('\n').replace(/^\n/, '');
      }
      const finalContent = cleanedBody.trimEnd() + '\n';
      results.set(resolvedPath, {
        path: resolvedPath,
        content: finalContent,
        language: inferLanguageFromPath(resolvedPath),
        lineCount: finalContent.split('\n').length,
      });
    }
    pendingHintPath = null;
  }

  return Array.from(results.values());
}

export function exportAgentMarkdown(
  agent: FlutterAgent,
  activeSkills: FlutterSkill[]
): string {
  const tools = getBoundMcpTools(activeSkills);
  const lines: string[] = [
    `# ${agent.name} — MOMKEN Flutter Agent Spec`,
    '',
    `- **Role**: ${agent.roleTitle}`,
    `- **State Engine**: ${agent.statePreference}`,
    `- **Model**: ${agent.recommendedModel}`,
    `- **MCP Server**: momken-flutter-intelligence-engine`,
    `- **Bound MCP Tools**: ${tools.length > 0 ? tools.map((t) => `\`${t}\``).join(', ') : 'None'}`,
    '',
    '## Persona Directive',
    agent.personaPrompt,
    '',
    `## Attached Engineering Skills (${activeSkills.length})`,
  ];

  for (const skill of activeSkills) {
    lines.push(`### ${skill.name} (${skill.category})`);
    lines.push(`- **Trigger**: ${skill.triggerRule}`);
    lines.push(`- **MCP Tools**: ${skill.mcpToolsUsed.map((t) => `\`${t}\``).join(', ')}`);
    lines.push(`- **Instruction**: ${skill.systemInstructionFragment}`);
    lines.push(`- **Output Contract**: ${skill.outputContract}`);
    lines.push('');
  }

  return lines.join('\n');
}

export function normalizeCustomAgentInput(input: {
  name: string;
  roleTitle: string;
  focusSummary?: string;
  statePreference?: 'riverpod' | 'bloc' | 'agnostic';
  skillIds: string[];
  personaPrompt?: string;
}): FlutterAgent {
  const cleanName = input.name.trim() || 'Custom Flutter Engineer';
  const cleanRole = input.roleTitle.trim() || 'Specialized Dart 3 Agent';
  const validIds = new Set(FLUTTER_SKILLS.map((s) => s.id));
  const cleanSkillIds = input.skillIds.filter((id) => validIds.has(id));
  const fallbackSkills = cleanSkillIds.length > 0 ? cleanSkillIds : ['dart3-null-safety-auditor'];
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 32);

  return {
    id: `custom-${slug || 'agent'}-${Date.now().toString(36)}`,
    name: cleanName,
    roleTitle: cleanRole,
    focusSummary:
      input.focusSummary?.trim() ||
      `Custom Flutter engineering agent configured with ${fallbackSkills.length} specialized skills.`,
    statePreference: input.statePreference ?? 'riverpod',
    defaultSkillIds: fallbackSkills,
    recommendedModel: 'gemini-4-hydrogen',
    personaPrompt:
      input.personaPrompt?.trim() ||
      `Act as ${cleanName} (${cleanRole}). Follow every attached MOMKEN Flutter engineering skill strictly and deliver compilable Dart 3 code.`,
    starterTask:
      FLUTTER_SKILLS.find((s) => s.id === fallbackSkills[0])?.sampleTask ??
      'Review this Flutter feature and enforce Dart 3 sound null safety.',
    starterCode: LEAKY_CHECKOUT_CODE,
    isCustom: true,
  };
}
