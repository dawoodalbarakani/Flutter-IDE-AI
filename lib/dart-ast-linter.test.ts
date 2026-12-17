import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAstLintFixes,
  DART3_AST_PRESETS,
  runDartAstAnalysis,
} from './dart-ast-linter';

test('runDartAstAnalysis detects null-safety pitfalls, late fields, dynamic, and verbose null ternaries', () => {
  const preset = DART3_AST_PRESETS.find((p) => p.id === 'null-safety-pitfalls')!;
  const result = runDartAstAnalysis(preset.code, { strictness: 'strict_null_safety' });

  const ruleIds = new Set(result.findings.map((f) => f.ruleId));
  assert.ok(ruleIds.has('avoid_uninitialized_late_field'));
  assert.ok(ruleIds.has('avoid_untyped_dynamic'));
  assert.ok(ruleIds.has('prefer_null_aware_operators'));
  assert.ok(ruleIds.has('avoid_null_bang_operator'));
  assert.ok(ruleIds.has('prefer_string_interpolation'));
  assert.ok(ruleIds.has('avoid_print_in_production'));

  assert.equal(result.metrics.lateDeclarations, 1);
  assert.ok(result.metrics.nullableTypes >= 1);
  assert.ok(result.nodes.some((n) => n.name === 'SessionParser'));
});

test('runDartAstAnalysis detects non-exhaustive sealed switch and redundant is/as cast', () => {
  const preset = DART3_AST_PRESETS.find((p) => p.id === 'sealed-switch-patterns')!;
  const result = runDartAstAnalysis(preset.code);

  assert.equal(result.metrics.sealedTypes, 1);
  assert.ok(
    result.findings.some(
      (f) => f.ruleId === 'non_exhaustive_sealed_switch' && f.title.includes('PaymentTimedOut')
    )
  );
  assert.ok(result.findings.some((f) => f.ruleId === 'prefer_pattern_matching_over_cast'));
});

test('runDartAstAnalysis detects empty catch block and deep nesting smells', () => {
  const preset = DART3_AST_PRESETS.find((p) => p.id === 'code-smells-nesting')!;
  const result = runDartAstAnalysis(preset.code);

  const ruleIds = new Set(result.findings.map((f) => f.ruleId));
  assert.ok(ruleIds.has('avoid_empty_catch_block'));
  assert.ok(ruleIds.has('deep_nesting_smell'));
  assert.ok(ruleIds.has('missing_controller_dispose'));
  assert.ok(result.metrics.maxNestingDepth >= 4);
});

test('clean Dart 3 reference preset reports zero errors and zero warnings', () => {
  const clean = DART3_AST_PRESETS.find((p) => p.id === 'dart3-clean-reference')!;
  const result = runDartAstAnalysis(clean.code, { strictness: 'very_good' });

  assert.equal(result.metrics.errorCount, 0);
  assert.equal(result.metrics.warningCount, 0);
  assert.equal(result.findings.length, 0);
});

test('applyAstLintFixes simplifies null ternaries, redundant casts, print calls, and respects disabledRules', () => {
  const preset = DART3_AST_PRESETS.find((p) => p.id === 'null-safety-pitfalls')!;
  const fixed = applyAstLintFixes(preset.code);

  assert.ok(fixed.appliedCount >= 4);
  assert.ok(fixed.code.includes("nickname ?? 'Guest'"));
  assert.ok(fixed.code.includes('cachedToken?.length'));
  assert.ok(fixed.code.includes('debugPrint('));

  const filtered = runDartAstAnalysis(preset.code, {
    disabledRules: ['avoid_untyped_dynamic', 'avoid_print_in_production'],
  });
  assert.equal(
    filtered.findings.some((f) => f.ruleId === 'avoid_untyped_dynamic'),
    false
  );
  assert.equal(
    filtered.findings.some((f) => f.ruleId === 'avoid_print_in_production'),
    false
  );
});
