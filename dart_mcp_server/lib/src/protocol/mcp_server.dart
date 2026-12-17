import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../debugging/performance_debugger.dart';
import '../generators/architecture_generator.dart';
import '../ide/ide_realtime_channel.dart';
import '../linting/dart_realtime_linter.dart';
import '../project/architecture_compliance_checker.dart';
import '../project/flutter_project_parser.dart';
import '../project/pubspec_analyzer.dart';
import 'mcp_types.dart';

/// Foundational Dart 3 Model Context Protocol (MCP) Server for MOMKEN Flutter Intelligence Engine.
final class MomkenFlutterMcpServer {
  MomkenFlutterMcpServer({
    required this.workspaceRoot,
    FlutterProjectParser? projectParser,
    PubspecAnalyzer? pubspecAnalyzer,
    ArchitectureGenerator? architectureGenerator,
    ArchitectureComplianceChecker? complianceChecker,
    DartRealtimeLinter? realtimeLinter,
    PerformanceDebugger? performanceDebugger,
    IdeRealtimeChannel? ideChannel,
  })  : _projectParser = projectParser ?? const FlutterProjectParser(),
        _pubspecAnalyzer = pubspecAnalyzer ?? const PubspecAnalyzer(),
        _architectureGenerator = architectureGenerator ?? const ArchitectureGenerator(),
        _complianceChecker = complianceChecker ?? const ArchitectureComplianceChecker(),
        _realtimeLinter = realtimeLinter ?? const DartRealtimeLinter(),
        _performanceDebugger = performanceDebugger ?? const PerformanceDebugger(),
        ideChannel = ideChannel ?? IdeRealtimeChannel();

  final String workspaceRoot;
  final FlutterProjectParser _projectParser;
  final PubspecAnalyzer _pubspecAnalyzer;
  final ArchitectureGenerator _architectureGenerator;
  final ArchitectureComplianceChecker _complianceChecker;
  final DartRealtimeLinter _realtimeLinter;
  final PerformanceDebugger _performanceDebugger;
  final IdeRealtimeChannel ideChannel;

  static const List<McpToolDefinition> tools = <McpToolDefinition>[
    McpToolDefinition(
      name: 'parse_flutter_project',
      description:
          'Parses local Flutter workspace directory structure, state management pattern, feature modules, and target platforms.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'workspacePath': <String, Object?>{
            'type': 'string',
            'description': 'Optional override inside workspace root',
          },
        },
        'required': <String>[],
      },
    ),
    McpToolDefinition(
      name: 'analyze_pubspec',
      description:
          'Parses and audits pubspec.yaml for outdated versions, conflicting packages, Dart 3 SDK constraints, and strict lints.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'pubspecYaml': <String, Object?>{
            'type': 'string',
            'description': 'Raw pubspec.yaml content (reads workspace pubspec.yaml if omitted)',
          },
        },
        'required': <String>[],
      },
    ),
    McpToolDefinition(
      name: 'check_architecture_compliance',
      description:
          'Scans lib/ Dart files for Clean Architecture boundary leaks and BLoC/Riverpod best-practice compliance.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'pattern': <String, Object?>{
            'type': 'string',
            'enum': <String>['auto', 'riverpod', 'bloc'],
            'description': 'Target state architecture rule set',
          },
        },
        'required': <String>[],
      },
    ),
    McpToolDefinition(
      name: 'generate_architecture_boilerplate',
      description:
          'Generates clean feature-first Dart 3 boilerplate for BLoC (flutter_bloc + bloc_concurrency) or Riverpod (@riverpod AsyncNotifier).',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'featureName': <String, Object?>{'type': 'string', 'description': 'Feature module name'},
          'stateManagement': <String, Object?>{
            'type': 'string',
            'enum': <String>['riverpod', 'bloc'],
            'description': 'Target state management pattern',
          },
          'offlineFirst': <String, Object?>{
            'type': 'boolean',
            'description': 'Include offline stream contract',
          },
        },
        'required': <String>['featureName', 'stateManagement'],
      },
    ),
    McpToolDefinition(
      name: 'lint_dart_realtime',
      description:
          'Runs real-time Dart 3 & Flutter antipattern linting (null safety, dispose leaks, async mounted gaps, deprecated APIs) with auto-fix patching.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'dartCode': <String, Object?>{'type': 'string', 'description': 'Dart source code buffer'},
          'relativePath': <String, Object?>{
            'type': 'string',
            'description': 'Optional relative path inside workspace to read & lint',
          },
          'autoFix': <String, Object?>{'type': 'boolean', 'description': 'Return patched Dart code'},
        },
        'required': <String>[],
      },
    ),
    McpToolDefinition(
      name: 'debug_flutter_performance',
      description:
          'Analyzes widget trees for 60/120Hz frame drops, shrinkWrap O(N) traps, Opacity saveLayer passes, and production build optimizations.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'dartCode': <String, Object?>{'type': 'string', 'description': 'Flutter widget source code'},
        },
        'required': <String>['dartCode'],
      },
    ),
    McpToolDefinition(
      name: 'push_ide_code_suggestion',
      description:
          'Pushes a live replacement patch and rationale directly to connected IDE clients via MCP notifications.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'filePath': <String, Object?>{'type': 'string', 'description': 'Workspace-relative file path'},
          'startLine': <String, Object?>{'type': 'integer', 'description': '1-indexed start line'},
          'endLine': <String, Object?>{'type': 'integer', 'description': '1-indexed end line'},
          'title': <String, Object?>{'type': 'string', 'description': 'Short suggestion headline'},
          'rationale': <String, Object?>{'type': 'string', 'description': 'Engineering justification'},
          'replacementCode': <String, Object?>{'type': 'string', 'description': 'Replacement Dart 3 snippet'},
        },
        'required': <String>['filePath', 'title', 'replacementCode'],
      },
    ),
    McpToolDefinition(
      name: 'highlight_null_safety_issues',
      description:
          'Scans Dart source code for null-safety hazards and streams line highlight notifications to the editor.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'filePath': <String, Object?>{'type': 'string', 'description': 'Target Dart file path'},
          'dartCode': <String, Object?>{'type': 'string', 'description': 'Dart code buffer'},
        },
        'required': <String>['filePath', 'dartCode'],
      },
    ),
    McpToolDefinition(
      name: 'stream_performance_tips',
      description:
          'Profiles Flutter widgets and streams prioritized 60/120Hz performance tips onto the IDE channel.',
      inputSchema: <String, Object?>{
        'type': 'object',
        'properties': <String, Object?>{
          'filePath': <String, Object?>{'type': 'string', 'description': 'Target widget file path'},
          'dartCode': <String, Object?>{'type': 'string', 'description': 'Widget build() source code'},
        },
        'required': <String>['filePath', 'dartCode'],
      },
    ),
  ];

  /// Starts the stdio JSON-RPC 2.0 transport loop (logs strictly to stderr).
  Future<void> serveStdio() async {
    stderr.writeln('MOMKEN Flutter Intelligence Engine (Dart MCP) listening on stdio...');
    final sub = ideChannel.attachStdout();
    try {
      await for (final line
          in stdin.transform(utf8.decoder).transform(const LineSplitter())) {
        if (line.trim().isEmpty) continue;
        try {
          final decoded = jsonDecode(line);
          if (decoded is! Map<String, Object?>) continue;
          final req = JsonRpcRequest.fromJson(decoded);
          final res = await handleRequest(req);
          if (req.id != null) {
            stdout.writeln(jsonEncode(res.toJson()));
          }
        } catch (err) {
          stderr.writeln('MCP parse error: $err');
          stdout.writeln(
            jsonEncode(
              const JsonRpcResponse.error(
                id: null,
                error: JsonRpcError(code: -32700, message: 'Invalid JSON-RPC payload'),
              ).toJson(),
            ),
          );
        }
      }
    } finally {
      await sub.cancel();
    }
  }

  Future<JsonRpcResponse> handleRequest(JsonRpcRequest req) async {
    if (req.jsonrpc != '2.0' || req.method.isEmpty) {
      return JsonRpcResponse.error(
        id: req.id,
        error: const JsonRpcError(code: -32600, message: 'Invalid JSON-RPC 2.0 request'),
      );
    }

    switch (req.method) {
      case 'initialize':
        return JsonRpcResponse.success(
          id: req.id,
          result: <String, Object?>{
            'protocolVersion': mcpProtocolVersion,
            'capabilities': <String, Object?>{
              'tools': <String, Object?>{'listChanged': false},
              'resources': <String, Object?>{'listChanged': false},
              'prompts': <String, Object?>{'listChanged': false},
              'logging': const <String, Object?>{},
              'experimental': <String, Object?>{
                'ideRealtimeNotifications': const <String>[
                  'notifications/momken/codeSuggestion',
                  'notifications/momken/nullSafetyHighlight',
                  'notifications/momken/performanceTip',
                ],
              },
            },
            'serverInfo': <String, Object?>{
              'name': 'momken-flutter-mcp-dart',
              'version': '1.1.0',
            },
          },
        );

      case 'notifications/initialized':
      case 'ping':
        return JsonRpcResponse.success(id: req.id, result: const <String, Object?>{});

      case 'tools/list':
        return JsonRpcResponse.success(
          id: req.id,
          result: <String, Object?>{
            'tools': tools.map((t) => t.toJson()).toList(growable: false),
          },
        );

      case 'tools/call':
        return _handleToolCall(req);

      default:
        return JsonRpcResponse.error(
          id: req.id,
          error: JsonRpcError(code: -32601, message: 'Method not found: ${req.method}'),
        );
    }
  }

  Future<JsonRpcResponse> _handleToolCall(JsonRpcRequest req) async {
    final toolName = req.params['name']?.toString() ?? '';
    final rawArgs = req.params['arguments'];
    final args = rawArgs is Map
        ? rawArgs.map((k, v) => MapEntry(k.toString(), v))
        : const <String, Object?>{};

    try {
      switch (toolName) {
        case 'parse_flutter_project':
          final report = await _projectParser.parseWorkspace(workspaceRoot);
          return _textToolResult(req.id, jsonEncode(report.toJson()));

        case 'analyze_pubspec':
          var yaml = args['pubspecYaml']?.toString() ?? '';
          if (yaml.trim().isEmpty) {
            final safePubspec =
                FlutterProjectParser.resolveSafePath(workspaceRoot, 'pubspec.yaml');
            yaml = await File(safePubspec).readAsString();
          }
          final analysis = _pubspecAnalyzer.analyze(yaml);
          return _textToolResult(req.id, jsonEncode(analysis.toJson()));

        case 'check_architecture_compliance':
          final pattern = args['pattern']?.toString() ?? 'auto';
          final compliance =
              await _complianceChecker.checkWorkspace(workspaceRoot, pattern: pattern);
          return _textToolResult(req.id, jsonEncode(compliance.toJson()));

        case 'generate_architecture_boilerplate':
          final featureName = args['featureName']?.toString() ?? '';
          if (featureName.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(code: -32602, message: 'featureName is required'),
            );
          }
          final smRaw = args['stateManagement']?.toString() ?? 'riverpod';
          final pattern =
              smRaw == 'bloc' ? StatePattern.bloc : StatePattern.riverpod;
          final offlineFirst = args['offlineFirst'] == true;
          final generated = _architectureGenerator.generateFeature(
            featureName: featureName,
            statePattern: pattern,
            offlineFirst: offlineFirst,
          );
          return _textToolResult(req.id, jsonEncode(generated.toJson()));

        case 'lint_dart_realtime':
          var dartCode = args['dartCode']?.toString() ?? '';
          final relPath = args['relativePath']?.toString();
          if (dartCode.trim().isEmpty && relPath != null && relPath.isNotEmpty) {
            final safeFile = FlutterProjectParser.resolveSafePath(workspaceRoot, relPath);
            dartCode = await File(safeFile).readAsString();
          }
          if (dartCode.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(
                code: -32602,
                message: 'dartCode or relativePath is required',
              ),
            );
          }
          final autoFix = args['autoFix'] == true;
          final lintReport = _realtimeLinter.lint(dartCode, autoFix: autoFix);
          return _textToolResult(req.id, jsonEncode(lintReport.toJson()));

        case 'debug_flutter_performance':
          final dartCode = args['dartCode']?.toString() ?? '';
          if (dartCode.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(code: -32602, message: 'dartCode is required'),
            );
          }
          final perfReport = _performanceDebugger.inspect(dartCode);
          return _textToolResult(req.id, jsonEncode(perfReport.toJson()));

        case 'push_ide_code_suggestion':
          final filePath = args['filePath']?.toString() ?? 'lib/main.dart';
          final title = args['title']?.toString() ?? '';
          final replacementCode = args['replacementCode']?.toString() ?? '';
          if (title.trim().isEmpty || replacementCode.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(
                code: -32602,
                message: 'filePath, title, and replacementCode are required',
              ),
            );
          }
          final startLine = int.tryParse(args['startLine']?.toString() ?? '1') ?? 1;
          final endLine = int.tryParse(args['endLine']?.toString() ?? '$startLine') ?? startLine;
          final notif = ideChannel.pushCodeSuggestion(
            filePath: filePath,
            startLine: startLine,
            endLine: endLine,
            title: title,
            rationale: args['rationale']?.toString() ?? 'Suggested by connected LLM',
            replacementCode: replacementCode,
          );
          return _textToolResult(
            req.id,
            jsonEncode(<String, Object?>{'pushed': true, 'seq': notif.seq, 'filePath': filePath}),
          );

        case 'highlight_null_safety_issues':
          final filePath = args['filePath']?.toString() ?? 'lib/main.dart';
          final dartCode = args['dartCode']?.toString() ?? '';
          if (dartCode.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(code: -32602, message: 'dartCode is required'),
            );
          }
          final lintReport = _realtimeLinter.lint(dartCode);
          final nullIssues = lintReport.diagnostics
              .where((d) =>
                  d.category == 'Null Safety' ||
                  d.ruleId == 'use_build_context_synchronously' ||
                  d.ruleId == 'missing_controller_dispose')
              .map((d) => d.toJson())
              .toList(growable: false);
          final notif = ideChannel.highlightNullSafetyIssues(
            filePath: filePath,
            issues: nullIssues,
          );
          return _textToolResult(
            req.id,
            jsonEncode(<String, Object?>{
              'broadcasted': true,
              'seq': notif.seq,
              'issueCount': nullIssues.length,
              'issues': nullIssues,
            }),
          );

        case 'stream_performance_tips':
          final filePath = args['filePath']?.toString() ?? 'lib/main.dart';
          final dartCode = args['dartCode']?.toString() ?? '';
          if (dartCode.trim().isEmpty) {
            return JsonRpcResponse.error(
              id: req.id,
              error: const JsonRpcError(code: -32602, message: 'dartCode is required'),
            );
          }
          final perfReport = _performanceDebugger.inspect(dartCode);
          final total = perfReport.findings.isEmpty ? 1 : perfReport.findings.length;
          if (perfReport.findings.isEmpty) {
            ideChannel.streamPerformanceTip(
              filePath: filePath,
              tipIndex: 1,
              totalTips: 1,
              category: 'Performance',
              impact: 'Low',
              title: 'Isolate repaints with const leaves and RepaintBoundary',
              recommendation: perfReport.productionRecommendations.first,
              line: 1,
            );
          } else {
            for (var i = 0; i < perfReport.findings.length; i++) {
              final f = perfReport.findings[i];
              ideChannel.streamPerformanceTip(
                filePath: filePath,
                tipIndex: i + 1,
                totalTips: total,
                category: f.category,
                impact: f.severity == 'error' ? 'High' : 'Medium',
                title: f.title,
                recommendation: f.suggestion,
                line: f.line,
              );
            }
          }
          return _textToolResult(
            req.id,
            jsonEncode(<String, Object?>{
              'streamed': true,
              'filePath': filePath,
              'tipsStreamed': total,
            }),
          );

        default:
          return JsonRpcResponse.error(
            id: req.id,
            error: JsonRpcError(code: -32601, message: 'Unknown MCP tool: $toolName'),
          );
      }
    } on ArgumentError catch (err) {
      return JsonRpcResponse.error(
        id: req.id,
        error: JsonRpcError(code: -32602, message: err.message?.toString() ?? 'Invalid params'),
      );
    } catch (err) {
      return JsonRpcResponse.error(
        id: req.id,
        error: JsonRpcError(code: -32603, message: err.toString()),
      );
    }
  }

  JsonRpcResponse _textToolResult(Object? id, String text) {
    return JsonRpcResponse.success(
      id: id,
      result: <String, Object?>{
        'content': <Map<String, Object?>>[
          <String, Object?>{'type': 'text', 'text': text},
        ],
      },
    );
  }
}
