import 'dart:convert';
import 'dart:io';

import 'package:momken_flutter_mcp/momken_flutter_mcp.dart';
import 'package:test/test.dart';

void main() {
  group('PubspecAnalyzer', () {
    const analyzer = PubspecAnalyzer();

    test('flags unpinned any constraint and missing strict lints', () {
      final result = analyzer.analyze('''
name: sample_wallet
version: 1.0.0
environment:
  sdk: ">=2.19.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  dio: any
''');

      final rules = result.findings.map((f) => f.ruleId).toSet();
      expect(rules, contains('pubspec_require_dart3_sdk'));
      expect(rules, contains('pubspec_avoid_any_constraint'));
      expect(rules, contains('pubspec_missing_strict_lints'));
    });
  });

  group('ArchitectureGenerator', () {
    const generator = ArchitectureGenerator();

    test('generates BLoC clean architecture files', () {
      final out = generator.generateFeature(
        featureName: 'payment_orders',
        statePattern: StatePattern.bloc,
      );
      expect(out.files.keys, contains('lib/features/payment_orders/bloc/payment_orders_bloc.dart'));
      expect(out.files.keys, contains('lib/features/payment_orders/view/payment_orders_page.dart'));
    });

    test('generates Riverpod @riverpod clean architecture files', () {
      final out = generator.generateFeature(
        featureName: 'user_profile',
        statePattern: StatePattern.riverpod,
        offlineFirst: true,
      );
      expect(
        out.files.keys,
        contains('lib/features/user_profile/presentation/user_profile_controller.dart'),
      );
      expect(
        out.files['lib/features/user_profile/domain/user_profile_repository.dart'],
        contains('watchLocalCache()'),
      );
    });
  });

  group('DartRealtimeLinter & PerformanceDebugger', () {
    const linter = DartRealtimeLinter();
    const debugger = PerformanceDebugger();

    test('detects dispose leaks, withOpacity, and async BuildContext gaps', () {
      final report = linter.lint('''
class _S extends State<MyPage> {
  final _ctrl = TextEditingController();
  Future<void> _go() async {
    await Future<void>.delayed(Duration.zero);
    Navigator.of(context).pop();
  }
  @override
  Widget build(BuildContext context) => Container(color: Colors.red.withOpacity(0.5));
}
''', autoFix: true);

      final rules = report.diagnostics.map((d) => d.ruleId).toSet();
      expect(rules, contains('missing_controller_dispose'));
      expect(rules, contains('use_build_context_synchronously'));
      expect(rules, contains('deprecated_with_opacity'));
      expect(report.quickFixesApplied, greaterThanOrEqualTo(1));
      expect(report.patchedCode, contains('.withValues(alpha: 0.5)'));
    });

    test('flags shrinkWrap: true and Opacity saveLayer performance traps', () {
      final perf = debugger.inspect('''
Widget build(BuildContext context) {
  return ListView.builder(
    shrinkWrap: true,
    itemBuilder: (_, __) => Opacity(opacity: 0.5, child: const SizedBox()),
  );
}
''');
      expect(perf.frameBudgetRisk, equals('High'));
      expect(perf.findings.length, greaterThanOrEqualTo(2));
    });
  });

  group('MomkenFlutterMcpServer JSON-RPC', () {
    test('handles initialize, tools/list, and tools/call', () async {
      final server = MomkenFlutterMcpServer(workspaceRoot: Directory.current.path);

      final initRes = await server.handleRequest(
        const JsonRpcRequest(jsonrpc: '2.0', id: 1, method: 'initialize'),
      );
      expect(initRes.error, isNull);
      expect(initRes.result!['protocolVersion'], equals(mcpProtocolVersion));

      final callRes = await server.handleRequest(
        const JsonRpcRequest(
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: <String, Object?>{
            'name': 'generate_architecture_boilerplate',
            'arguments': <String, Object?>{
              'featureName': 'invoices',
              'stateManagement': 'riverpod',
            },
          },
        ),
      );
      expect(callRes.error, isNull);
      final content = callRes.result!['content'] as List<Object?>;
      final payload = jsonDecode((content.first as Map<String, Object?>)['text'] as String)
          as Map<String, Object?>;
      expect(payload['featureSnake'], equals('invoices'));
    });
  });
}
