import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildA11yChecklistMarkdown,
  executeRemoteFlutterTest,
  generateDownloadableFlutterTestSuite,
  generateGoldenAndA11yTestSuite,
} from './remote-flutter-testing';

test('remote test runner evaluates checkout test suite correctly on leaky code', () => {
  const leakyCode = `
import 'package:flutter/material.dart';

class CheckoutPage extends StatefulWidget {
  const CheckoutPage({super.key, this.couponCode});
  final String? couponCode;
  @override
  State<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends State<CheckoutPage> {
  final _notesController = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(widget.couponCode!),
        ListView.builder(
          shrinkWrap: true,
          itemCount: 2,
          itemBuilder: (_, i) => const Text('Item'),
        ),
      ],
    );
  }
}
`;

  const result = executeRemoteFlutterTest(leakyCode, undefined, { suitePreset: 'checkout' });
  assert.equal(result.success, false);
  assert.ok(result.summary.failed > 0);
  assert.ok(result.diagnostics.antipatternsDetected >= 2);
  assert.ok(result.diagnostics.recommendations.some((r) => r.includes('TextEditingController')));
  assert.ok(result.diagnostics.recommendations.some((r) => r.includes('bang operator')));
});

test('remote test runner passes on clean Riverpod code', () => {
  const cleanCode = `
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

@riverpod
class ItemsController extends _$ItemsController {
  @override
  FutureOr<List<String>> build() async {
    final cancelToken = CancelToken();
    ref.onDispose(cancelToken.cancel);
    return AsyncValue.guard(() async => ['Item 1', 'Item 2']);
  }
}
`;

  const result = executeRemoteFlutterTest(cleanCode, undefined, { suitePreset: 'riverpod_notifier' });
  assert.equal(result.success, true);
  assert.equal(result.summary.failed, 0);
  assert.ok(result.summary.passed >= 3);
  assert.equal(result.coverageSummary.percent, 100);
});

test('remote test runner evaluates custom expect assertions', () => {
  const customTest = `
void main() {
  test('custom test', () {
    expect(state.isLoading, false);
    expect(state.items.length, 2);
  });
}
`;

  const result = executeRemoteFlutterTest('final state = Loaded();', customTest, { suitePreset: 'riverpod_notifier' });
  assert.ok(result.assertions.length >= 2);
  assert.ok(result.assertions.some((a) => a.description.includes('expect(')));
  assert.ok(result.logs.some((l) => l.includes('expect(')));
});

test('generates downloadable Flutter *_test.dart suite with Riverpod or Material test harness', () => {
  const generated = generateDownloadableFlutterTestSuite({
    dartCode: `class OrdersScreen extends ConsumerWidget { const OrdersScreen({super.key}); }`,
    customTestCode: "test('renders items', () { expect(1, 1); });",
    suitePreset: 'riverpod_notifier',
    targetPlatform: 'android',
  });

  assert.equal(generated.fileName, 'orders_screen_test.dart');
  assert.ok(generated.content.includes("import 'package:flutter_test/flutter_test.dart';"));
  assert.ok(generated.content.includes('ProviderScope'));
  assert.ok(generated.content.includes('ANDROID Target'));
});

test('generates Golden & A11y test suite and RTL/A11y checklist markdown', () => {
  const dartCode = `
class WalletScreen extends ConsumerWidget {
  const WalletScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Container(
      padding: EdgeInsetsDirectional.only(start: 16),
      color: Theme.of(context).colorScheme.surface,
      child: Semantics(label: 'Wallet card', child: const Text('Balance')),
    );
  }
}`;
  const golden = generateGoldenAndA11yTestSuite({ dartCode, targetPlatform: 'ios' });
  assert.equal(golden.fileName, 'wallet_screen_golden_a11y_test.dart');
  assert.ok(golden.content.includes('meetsGuideline(textContrastGuideline)'));
  assert.ok(golden.content.includes('TextDirection.rtl'));
  assert.ok(golden.content.includes('matchesGoldenFile'));

  const md = buildA11yChecklistMarkdown({ dartCode, workspaceName: 'Wallet App' });
  assert.ok(md.includes('Wallet App'));
  assert.ok(md.includes('[x] Uses `EdgeInsetsDirectional`'));
  assert.ok(md.includes('[x] Colors sourced from `Theme.of(context).colorScheme`'));
});
