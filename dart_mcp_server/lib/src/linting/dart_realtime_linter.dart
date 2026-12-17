import 'package:meta/meta.dart';

import '../protocol/mcp_types.dart';

@immutable
final class LintReport {
  const LintReport({
    required this.diagnostics,
    required this.patchedCode,
    required this.quickFixesApplied,
  });

  final List<McpDiagnostic> diagnostics;
  final String? patchedCode;
  final int quickFixesApplied;

  Map<String, Object?> toJson() => <String, Object?>{
        'totalIssues': diagnostics.length,
        'errors': diagnostics.where((d) => d.severity == 'error').length,
        'warnings': diagnostics.where((d) => d.severity == 'warning').length,
        'infos': diagnostics.where((d) => d.severity == 'info').length,
        'quickFixesApplied': quickFixesApplied,
        'diagnostics': diagnostics.map((d) => d.toJson()).toList(growable: false),
        if (patchedCode != null) 'patchedCode': patchedCode,
      };
}

/// Real-time Dart & Flutter linter detecting antipatterns, null-safety hazards,
/// memory leaks, and deprecated Flutter APIs with optional auto-fix patching.
final class DartRealtimeLinter {
  const DartRealtimeLinter();

  LintReport lint(String source, {bool autoFix = false}) {
    if (source.trim().isEmpty) {
      return const LintReport(
        diagnostics: <McpDiagnostic>[],
        patchedCode: null,
        quickFixesApplied: 0,
      );
    }

    final lines = source.split('\n');
    final diagnostics = <McpDiagnostic>[];

    for (var i = 0; i < lines.length; i++) {
      final lineNum = i + 1;
      final line = lines[i];
      final trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('///')) {
        continue;
      }

      if (RegExp(r'\bWillPopScope\b').hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'deprecated_will_pop_scope',
            severity: 'warning',
            category: 'Modern Flutter API',
            line: lineNum,
            title: 'Deprecated WillPopScope detected',
            explanation:
                'WillPopScope breaks Android 14+ predictive back navigation and is deprecated.',
            suggestion:
                'Migrate to PopScope(canPop: ..., onPopInvokedWithResult: (didPop, result) { ... }).',
            canAutoFix: true,
          ),
        );
      }

      if (RegExp(r'\.withOpacity\s*\(').hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'deprecated_with_opacity',
            severity: 'warning',
            category: 'Modern Flutter API',
            line: lineNum,
            title: 'Deprecated Color.withOpacity() precision loss',
            explanation:
                'Color.withOpacity() loses precision in wide-gamut color spaces in Flutter 3.27+.',
            suggestion: 'Use .withValues(alpha: ...) instead.',
            canAutoFix: true,
          ),
        );
      }

      if (RegExp(r'\bMaterialStateProperty\b').hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'deprecated_material_state_property',
            severity: 'info',
            category: 'Modern Flutter API',
            line: lineNum,
            title: 'Legacy MaterialStateProperty usage',
            explanation: 'MaterialStateProperty has been unified under WidgetStateProperty.',
            suggestion: 'Replace MaterialStateProperty with WidgetStateProperty.',
            canAutoFix: true,
          ),
        );
      }

      if (RegExp(r'[\w\)\]]!\s*(\.|,|;|\)|\])').hasMatch(line) &&
          !line.contains('!=')) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'avoid_null_bang_operator',
            severity: 'warning',
            category: 'Null Safety',
            line: lineNum,
            title: 'Unsafe postfix null-assertion operator (!)',
            explanation:
                'Bang operator throws a runtime TypeError if the nullable value is unexpectedly null.',
            suggestion:
                'Use Dart 3 local variable promotion (`final v = x; if (v != null) ...`) or `??`.',
          ),
        );
      }

      if (RegExp(r'\bdynamic\b').hasMatch(line) &&
          !RegExp(r'Map<String,\s*dynamic>').hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'avoid_untyped_dynamic',
            severity: 'warning',
            category: 'Null Safety',
            line: lineNum,
            title: 'Untyped dynamic bypasses Dart 3 sound typing',
            explanation:
                'Raw dynamic disables compile-time null checks and exhaustive pattern matching.',
            suggestion: 'Use Object?, generics <T>, or a Dart 3 sealed class.',
          ),
        );
      }

      if (RegExp(r'on(?:Pressed|Tap|Changed|Submitted)\s*:.*ref\.watch\s*\(')
          .hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'riverpod_watch_in_callback',
            severity: 'error',
            category: 'State Management',
            line: lineNum,
            title: 'Riverpod ref.watch() called inside event callback',
            explanation:
                'Calling ref.watch() inside onPressed/onTap creates unsafe subscriptions outside build().',
            suggestion: 'Replace ref.watch() with ref.read() inside callbacks.',
            canAutoFix: true,
          ),
        );
      }

      if (RegExp(r'\bprint\s*\(').hasMatch(line)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'avoid_print_in_production',
            severity: 'info',
            category: 'Architecture',
            line: lineNum,
            title: 'Raw print() call in production Dart code',
            explanation: 'Raw print() leaks console output in release binaries.',
            suggestion: 'Use debugPrint() or dart:developer log() guarded by kDebugMode.',
            canAutoFix: true,
          ),
        );
      }

      final widgetMatch = RegExp(
        r'class\s+([A-Z]\w+)\s+extends\s+(StatelessWidget|ConsumerWidget|HookConsumerWidget)',
      ).firstMatch(line);
      if (widgetMatch != null) {
        final className = widgetMatch.group(1)!;
        final windowEnd = (i + 8) < lines.length ? i + 8 : lines.length;
        final window = lines.sublist(i, windowEnd).join('\n');
        if (!RegExp('const\\s+$className\\s*\\(').hasMatch(window)) {
          diagnostics.add(
            McpDiagnostic(
              ruleId: 'prefer_const_constructors_in_immutables',
              severity: 'info',
              category: 'Performance',
              line: lineNum,
              title: '$className is missing a const constructor',
              explanation:
                  'const constructors allow Flutter element diffing to short-circuit unchanged subtrees.',
              suggestion: 'Add `const $className({super.key});`.',
            ),
          );
        }
      }
    }

    // Multi-line async BuildContext gap check
    for (var i = 0; i < lines.length; i++) {
      if (!RegExp(r'\bawait\b').hasMatch(lines[i])) continue;
      final end = (i + 8) < lines.length ? i + 8 : lines.length;
      final window = lines.sublist(i + 1, end);
      final hasMounted = window.any((l) => RegExp(r'\bmounted\b').hasMatch(l));
      if (hasMounted) continue;
      final ctxIdx = window.indexWhere(
        (l) => RegExp(
          r'(Navigator\.of\(context\)|ScaffoldMessenger\.of\(context\)|context\.go\(|context\.pop\(|setState\s*\()',
        ).hasMatch(l),
      );
      if (ctxIdx != -1) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'use_build_context_synchronously',
            severity: 'error',
            category: 'Architecture',
            line: i + 1 + ctxIdx + 1,
            title: 'BuildContext or setState used across async gap without mounted guard',
            explanation:
                'If the widget unmounts while awaiting, calling Navigator or setState throws a FlutterError.',
            suggestion: 'Insert `if (!context.mounted) return;` immediately after the await.',
          ),
        );
      }
    }

    // Resource leak checks
    final lifecycleChecks = <({RegExp decl, RegExp cleanup, String label})>[
      (
        decl: RegExp(r'\bTextEditingController\b'),
        cleanup: RegExp(r'\.dispose\s*\('),
        label: 'TextEditingController',
      ),
      (
        decl: RegExp(r'\bAnimationController\b'),
        cleanup: RegExp(r'\.dispose\s*\('),
        label: 'AnimationController',
      ),
      (
        decl: RegExp(r'\bScrollController\b'),
        cleanup: RegExp(r'\.dispose\s*\('),
        label: 'ScrollController',
      ),
      (
        decl: RegExp(r'\bStreamSubscription\b'),
        cleanup: RegExp(r'\.cancel\s*\('),
        label: 'StreamSubscription',
      ),
    ];

    for (final check in lifecycleChecks) {
      final declIdx = lines.indexWhere(
        (l) => check.decl.hasMatch(l) && !l.contains('dispose') && !l.contains('cancel'),
      );
      if (declIdx != -1 && !check.cleanup.hasMatch(source)) {
        diagnostics.add(
          McpDiagnostic(
            ruleId: 'missing_controller_dispose',
            severity: 'error',
            category: 'Memory Leak',
            line: declIdx + 1,
            title: '${check.label} allocated without dispose()/cancel()',
            explanation:
                'Leaking ${check.label} listeners retains widget state and native platform channels in memory.',
            suggestion: 'Dispose/cancel in State.dispose() or via Riverpod ref.onDispose.',
          ),
        );
      }
    }

    if (!autoFix) {
      return LintReport(
        diagnostics: diagnostics,
        patchedCode: null,
        quickFixesApplied: 0,
      );
    }

    final patchResult = applyQuickFixes(source);
    return LintReport(
      diagnostics: diagnostics,
      patchedCode: patchResult.appliedCount > 0 ? patchResult.code : null,
      quickFixesApplied: patchResult.appliedCount,
    );
  }

  ({String code, int appliedCount}) applyQuickFixes(String source) {
    var code = source;
    var count = 0;

    code = code.replaceAllMapped(RegExp(r'\.withOpacity\(([^)]+)\)'), (m) {
      count++;
      return '.withValues(alpha: ${m.group(1)!.trim()})';
    });

    code = code.replaceAllMapped(RegExp(r'\bMaterialStateProperty\b'), (_) {
      count++;
      return 'WidgetStateProperty';
    });

    code = code.replaceAllMapped(
      RegExp(r'(on(?:Pressed|Tap|Changed|Submitted)\s*:[^,\n]*)ref\.watch\s*\('),
      (m) {
        count++;
        return '${m.group(1)}ref.read(';
      },
    );

    code = code.replaceAllMapped(RegExp(r'\bprint\s*\('), (_) {
      count++;
      return 'debugPrint(';
    });

    return (code: code, appliedCount: count);
  }
}
