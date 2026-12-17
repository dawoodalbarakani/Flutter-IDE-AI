import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDartCode,
  analyzePubspecYaml,
  applyDartQuickFixes,
  detectStateManagement,
  runFullStaticAudit,
} from './flutter-analyzer';

test('detects deprecated APIs, shrinkWrap performance trap, and bang operator', () => {
  const sample = `
class OrdersPage extends StatelessWidget {
  OrdersPage({this.title});
  final String? title;

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: () async => true,
      child: Container(
        color: Colors.blue.withOpacity(0.4),
        child: ListView(
          shrinkWrap: true,
          children: [Text(title!)],
        ),
      ),
    );
  }
}
`;
  const diags = analyzeDartCode(sample);
  const rules = new Set(diags.map((d) => d.ruleId));

  assert.equal(rules.has('deprecated_will_pop_scope'), true);
  assert.equal(rules.has('deprecated_with_opacity'), true);
  assert.equal(rules.has('avoid_shrink_wrap_listview'), true);
  assert.equal(rules.has('avoid_null_bang_operator'), true);
  assert.equal(rules.has('prefer_const_constructors_in_immutables'), true);
});

test('detects missing controller dispose and unsafe async BuildContext gap', () => {
  const sample = `
class _LoginState extends State<LoginScreen> {
  final _emailCtrl = TextEditingController();

  Future<void> _submit() async {
    await authRepo.login(_emailCtrl.text);
    Navigator.of(context).pushReplacementNamed('/home');
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
`;
  const diags = analyzeDartCode(sample);
  const rules = new Set(diags.map((d) => d.ruleId));

  assert.equal(rules.has('missing_controller_dispose'), true);
  assert.equal(rules.has('use_build_context_synchronously'), true);
});

test('respects mounted guard after await', () => {
  const sample = `
Future<void> _submit(BuildContext context) async {
  await Future.delayed(const Duration(milliseconds: 50));
  if (!context.mounted) return;
  Navigator.of(context).pop();
}
`;
  const diags = analyzeDartCode(sample);
  assert.equal(
    diags.some((d) => d.ruleId === 'use_build_context_synchronously'),
    false
  );
});

test('detects Riverpod ref.watch inside callback and applies quick fix', () => {
  const sample = `
ElevatedButton(
  onPressed: () => ref.watch(cartProvider.notifier).clear(),
  child: Container(color: Colors.red.withOpacity(0.5)),
)
`;
  const diags = analyzeDartCode(sample);
  assert.equal(
    diags.some((d) => d.ruleId === 'riverpod_watch_in_callback'),
    true
  );

  const fixed = applyDartQuickFixes(sample);
  assert.equal(fixed.appliedCount, 2);
  assert.equal(fixed.code.includes('ref.read(cartProvider.notifier)'), true);
  assert.equal(fixed.code.includes('.withValues(alpha: 0.5)'), true);
});

test('analyzes pubspec.yaml for unpinned any versions and missing strict lints', () => {
  const pubspec = `
name: sample_app
dependencies:
  flutter:
    sdk: flutter
  dio: any
  get: ^4.6.6
`;
  const findings = analyzePubspecYaml(pubspec);
  const rules = new Set(findings.map((f) => f.ruleId));

  assert.equal(rules.has('pubspec_avoid_any_constraint'), true);
  assert.equal(rules.has('architecture_avoid_global_locator_antipattern'), true);
  assert.equal(rules.has('pubspec_missing_strict_lints'), true);
});

test('detects state management pattern accurately', () => {
  assert.equal(detectStateManagement('class MyWidget extends ConsumerWidget {}'), 'Riverpod');
  assert.equal(detectStateManagement('BlocBuilder<AuthBloc, AuthState>()'), 'BLoC / Cubit');
  const full = runFullStaticAudit('class A extends ConsumerWidget {}', 'dev_dependencies:\n  very_good_analysis: ^7.0.0');
  assert.equal(full.detectedStateManagement, 'Riverpod');
  assert.equal(full.pubspecFindings.length, 0);
});
