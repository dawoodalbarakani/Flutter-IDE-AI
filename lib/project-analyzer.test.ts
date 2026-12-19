import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeFlutterProject,
  analyzePubspecUpgrades,
  applyPubspecUpgrades,
  auditPubspecOutdatedAndConflicts,
  checkBlocAndRiverpodCompliance,
  scanFlutterLibTree,
} from './project-analyzer';

test('scanFlutterLibTree classifies feature-first structure and detects UI leakage in domain/', () => {
  const report = scanFlutterLibTree({
    'lib/main.dart': 'void main() {}',
    'lib/features/orders/domain/order_entity.dart':
      "import 'package:flutter/material.dart';\nclass OrderEntity { final Color tint; const OrderEntity(this.tint); }",
    'lib/features/orders/presentation/orders_page.dart':
      "import 'package:flutter_riverpod/flutter_riverpod.dart';\nclass OrdersPage extends ConsumerWidget { const OrdersPage({super.key}); }",
  });

  assert.equal(report.architectureStyle, 'Feature-First Clean Architecture');
  assert.deepEqual(report.features, ['orders']);
  assert.equal(report.detectedStateManagement, 'Riverpod');
  assert.equal(
    report.findings.some((f) => f.ruleId === 'clean_arch_domain_no_flutter_ui'),
    true
  );
});

test('auditPubspecOutdatedAndConflicts flags outdated packages and competing state managers', () => {
  const audit = auditPubspecOutdatedAndConflicts(`
name: legacy_shop
version: 1.0.0
environment:
  sdk: ">=2.19.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.3.0
  flutter_bloc: ^8.1.3
  go_router: ^12.0.0
  dio: ^4.0.6
  http: ^1.2.0
dev_dependencies:
  flutter_lints: ^3.0.0
  very_good_analysis: ^5.1.0
`);

  const outdatedNames = audit.outdatedPackages.map((p) => p.name);
  assert.equal(outdatedNames.includes('flutter_riverpod'), true);
  assert.equal(outdatedNames.includes('flutter_bloc'), true);
  assert.equal(outdatedNames.includes('go_router'), true);
  assert.equal(outdatedNames.includes('dio'), true);

  assert.equal(audit.conflictingPackages.length >= 3, true);
  assert.equal(audit.healthScore < 70, true);
});

test('checkBlocAndRiverpodCompliance enforces BLoC and Riverpod architectural invariants', () => {
  const blocCheck = checkBlocAndRiverpodCompliance(
    {
      'lib/features/auth/bloc/auth_bloc.dart': `
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
class AuthState {}
class AuthBloc extends Bloc<Object, AuthState> {
  AuthBloc() : super(AuthState());
}
`,
    },
    'bloc'
  );

  const blocRules = blocCheck.violations.map((v) => v.ruleId);
  assert.equal(blocRules.includes('bloc_no_ui_or_build_context'), true);
  assert.equal(blocRules.includes('bloc_specify_concurrency_transformer'), true);
  assert.equal(blocRules.includes('bloc_immutable_sealed_states'), true);

  const riverpodCheck = checkBlocAndRiverpodCompliance(
    {
      'lib/features/cart/presentation/cart_controller.dart': `
import 'package:dio/dio.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
@riverpod
class CartController extends _$CartController {
  @override
  Future<void> build() async {
    final token = CancelToken();
    ref.onDispose(token.cancel);
  }
  Future<void> refresh() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {});
  }
}
`,
    },
    'riverpod'
  );

  assert.equal(riverpodCheck.complianceScore, 100);
  assert.equal(riverpodCheck.violations.length, 0);
});

test('analyzeFlutterProject computes combined project scorecard', () => {
  const report = analyzeFlutterProject(
    {
      'lib/features/wallet/presentation/wallet_controller.dart':
        'import "package:riverpod_annotation/riverpod_annotation.dart";\n@riverpod\nclass WalletController extends _$WalletController {}',
    },
    `name: clean_wallet\nversion: 1.0.0\nenvironment:\n  sdk: ">=3.5.0 <4.0.0"\ndependencies:\n  flutter:\n    sdk: flutter\n  flutter_riverpod: ^2.6.1\n  riverpod_annotation: ^2.6.1\ndev_dependencies:\n  very_good_analysis: ^7.0.0\n  build_runner: ^2.4.14`,
    'riverpod'
  );

  assert.equal(report.overallScore >= 85, true);
  assert.equal(report.pubspecAudit.conflictingPackages.length, 0);
});

test('analyzePubspecUpgrades separates safe minor upgrades from breaking majors and applies updates cleanly', () => {
  const yaml = [
    'name: momken_shop',
    'dependencies:',
    '  flutter:',
    '    sdk: flutter',
    '  flutter_riverpod: ^2.4.0',
    '  dio: ^4.0.6',
    'dev_dependencies:',
    '  very_good_analysis: ^7.0.0',
  ].join('\n');

  const report = analyzePubspecUpgrades(yaml);
  assert.equal(report.safeUpgradeCount, 1);
  assert.equal(report.majorUpgradeCount, 1);
  assert.equal(report.upToDateCount, 1);

  const dioCand = report.candidates.find((c) => c.name === 'dio');
  assert.ok(dioCand?.isMajorUpgrade);
  assert.ok((dioCand?.breakingChanges.length ?? 0) > 0);

  const updated = applyPubspecUpgrades(yaml, [{ name: 'flutter_riverpod', version: '^2.6.1' }]);
  assert.equal(updated.upgradedCount, 1);
  assert.ok(updated.pubspecYaml.includes('flutter_riverpod: ^2.6.1'));
});
