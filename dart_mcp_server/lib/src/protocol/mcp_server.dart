import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../debugging/performance_debugger.dart';
import '../generators/architecture_generator.dart';
import '../linting/dart_realtime_linter.dart';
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
    DartRealtimeLinter? realtimeLinter,
    PerformanceDebugger? performanceDebugger,
  })  : _projectParser = projectParser ?? const FlutterProjectParser(),
        _pubspecAnalyzer = pubspecAnalyzer ?? const PubspecAnalyzer(),
        _architectureGenerator = architectureGenerator ?? const ArchitectureGenerator(),
        _realtimeLinter = realtimeLinter ?? const DartRealtimeLinter(),
        _performanceDebugger = performanceDebugger ?? const PerformanceDebugger();

  final String workspaceRoot;
  final FlutterProjectParser _projectParser;
  final PubspecAnalyzer _pubspecAnalyzer;
  final ArchitectureGenerator _architectureGenerator;
  final DartRealtimeLinter _realtimeLinter;
  final PerformanceDebugger _performanceDebugger;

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
          'Parses and audits pubspec.yaml for Dart 3 SDK constraints, unpinned dependencies, strict lints, and architecture packages.',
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
  ];

  /// Starts the stdio JSON-RPC 2.0 transport loop (logs strictly to stderr).
  Future<void> serveStdio() async {
    stderr.writeln('MOMKEN Flutter Intelligence Engine (Dart MCP) listening on stdio...');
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
            },
            'serverInfo': <String, Object?>{
              'name': 'momken-flutter-mcp-dart',
              'version': '1.0.0',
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
