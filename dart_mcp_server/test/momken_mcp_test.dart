import 'dart:convert';
import 'dart:io';

import 'package:momken_flutter_mcp/momken_flutter_mcp.dart';
import 'package:test/test.dart';

void main() {
  group('PubspecAnalyzer', () {
    const analyzer = PubspecAnalyzer();

    test('flags unpinned any constraint, outdated packages, and state engine conflicts', () {
      final result = analyzer.analyze('''
name: sample_wallet
version: 1.0.0
environment:
  sdk: ">=2.19.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.3.0
  flutter_bloc: ^8.1.3
  dio: any
''');

      final rules = result.findings.map((f) => f.ruleId).toSet();
      expect(rules, contains('pubspec_require_dart3_sdk'));
      expect(rules, contains('pubspec_avoid_any_constraint'));
      expect(rules, contains('pubspec_missing_strict_lints'));
      expect(rules, contains('pubspec_outdated_package'));
      expect(rules, contains('pubspec_conflicting_state_management'));
      expect(result.outdatedPackages.length, greaterThanOrEqualTo(2));
      expect(result.conflictingPackages, isNotEmpty);
    });
  });

  group('ArchitectureComplianceChecker', () {
    const checker = ArchitectureComplianceChecker();

    test('detects BLoC BuildContext leaks and missing transformers', () {
      final report = checker.checkSources(<String, String>{
        'lib/features/auth/bloc/auth_bloc.dart': '''
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
class AuthState {}
class AuthBloc extends Bloc<Object, AuthState> {
  AuthBloc() : super(AuthState());
}
''',
      }, pattern: 'bloc');

      final ruleIds = report.violations.map((v) => v.ruleId).toSet();
      expect(ruleIds, contains('bloc_no_ui_or_build_context'));
      expect(ruleIds, contains('bloc_specify_concurrency_transformer'));
      expect(ruleIds, contains('bloc_immutable_sealed_states'));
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

  group('MomkenFlutterMcpServer JSON-RPC & Real-Time IDE Channel', () {
    test('handles initialize, boilerplate generation, and real-time IDE push notifications', () async {
      final server = MomkenFlutterMcpServer(workspaceRoot: Directory.current.path);
      final emitted = <IdeRealtimeNotification>[];
      final sub = server.ideChannel.stream.listen(emitted.add);

      final initRes = await server.handleRequest(
        const JsonRpcRequest(jsonrpc: '2.0', id: 1, method: 'initialize'),
      );
      expect(initRes.error, isNull);
      expect(initRes.result!['protocolVersion'], equals(mcpProtocolVersion));

      final pushRes = await server.handleRequest(
        const JsonRpcRequest(
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: <String, Object?>{
            'name': 'push_ide_code_suggestion',
            'arguments': <String, Object?>{
              'filePath': 'lib/features/checkout/checkout_page.dart',
              'startLine': 45,
              'endLine': 45,
              'title': 'Use wide-gamut withValues',
              'replacementCode': 'color: Colors.blue.withValues(alpha: 0.2),',
            },
          },
        ),
      );
      expect(pushRes.error, isNull);

      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(emitted.length, equals(1));
      expect(emitted.first.method, equals('notifications/momken/codeSuggestion'));

      final callRes = await server.handleRequest(
        const JsonRpcRequest(
          jsonrpc: '2.0',
          id: 3,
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

      await sub.cancel();
      await server.ideChannel.dispose();
    });
  });
}
