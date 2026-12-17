import 'package:meta/meta.dart';

import '../protocol/mcp_types.dart';

@immutable
final class PerformanceAuditResult {
  const PerformanceAuditResult({
    required this.findings,
    required this.frameBudgetRisk,
    required this.productionOptimizations,
  });

  final List<McpDiagnostic> findings;
  final String frameBudgetRisk; // 'Low' | 'Moderate' | 'High'
  final List<String> productionOptimizations;

  Map<String, Object?> toJson() => <String, Object?>{
        'frameBudgetRisk': frameBudgetRisk,
        'findingCount': findings.length,
        'findings': findings.map((f) => f.toJson()).toList(growable: false),
        'productionOptimizations': productionOptimizations,
      };
}

/// Inspects Flutter widgets and Dart code for 60/120Hz frame drops, isolate
/// blocking, GPU saveLayer passes, and production build hardening.
final class PerformanceDebugger {
  const PerformanceDebugger();

  PerformanceAuditResult inspect(String source) {
    final lines = source.split('\n');
    final findings = <McpDiagnostic>[];

    for (var i = 0; i < lines.length; i++) {
      final lineNum = i + 1;
      final line = lines[i];

      if (RegExp(r'shrinkWrap\s*:\s*true').hasMatch(line)) {
        findings.add(
          McpDiagnostic(
            ruleId: 'perf_avoid_shrink_wrap',
            severity: 'error',
            category: 'Performance',
            line: lineNum,
            title: 'O(N) eager layout via shrinkWrap: true',
            explanation:
                'shrinkWrap: true disables viewport recycling and forces Flutter to lay out every item simultaneously.',
            suggestion: 'Use CustomScrollView + SliverList.builder or wrap ListView.builder in Expanded.',
          ),
        );
      }

      if (RegExp(r'\bOpacity\s*\(').hasMatch(line) && !line.contains('AnimatedOpacity')) {
        findings.add(
          McpDiagnostic(
            ruleId: 'perf_avoid_opacity_savelayer',
            severity: 'warning',
            category: 'Performance',
            line: lineNum,
            title: 'Expensive GPU saveLayer pass in Opacity widget',
            explanation:
                'Opacity allocates an offscreen render buffer every frame when animating complex subtrees.',
            suggestion: 'Use FadeTransition, AnimatedOpacity, or direct Color.withValues(alpha: ...).',
          ),
        );
      }

      if (RegExp(r'\bjsonDecode\s*\(').hasMatch(line) && !source.contains('Isolate.run')) {
        findings.add(
          McpDiagnostic(
            ruleId: 'perf_offload_json_to_isolate',
            severity: 'info',
            category: 'Performance',
            line: lineNum,
            title: 'Synchronous jsonDecode on UI isolate',
            explanation:
                'Large JSON payloads (>50KB) decoded on the root isolate exceed the 8.3ms (120Hz) frame budget.',
            suggestion: 'Offload large decoding via `await Isolate.run(() => jsonDecode(raw))`.',
          ),
        );
      }

      if (RegExp(r'\bCustomPaint\s*\(').hasMatch(line) &&
          !source.contains('RepaintBoundary')) {
        findings.add(
          McpDiagnostic(
            ruleId: 'perf_wrap_custom_paint_repaint_boundary',
            severity: 'info',
            category: 'Performance',
            line: lineNum,
            title: 'CustomPaint without RepaintBoundary isolation',
            explanation:
                'Frequent canvas repaints propagate dirty rects to ancestor layers without a RepaintBoundary.',
            suggestion: 'Wrap animated CustomPaint widgets in RepaintBoundary.',
          ),
        );
      }
    }

    // Heavy instantiation inside build()
    final buildLine = lines.indexWhere(
      (l) => RegExp(r'\bWidget\s+build\s*\(\s*BuildContext\b').hasMatch(l),
    );
    if (buildLine != -1) {
      final limit = (buildLine + 45) < lines.length ? buildLine + 45 : lines.length;
      for (var i = buildLine + 1; i < limit; i++) {
        if (RegExp(r'\bDio\s*\(|\bhttp\.Client\s*\(|FutureBuilder\s*\([^)]*future\s*:\s*[a-zA-Z0-9_]+\s*\(')
            .hasMatch(lines[i])) {
          findings.add(
            McpDiagnostic(
              ruleId: 'perf_no_allocation_in_build',
              severity: 'error',
              category: 'Performance',
              line: i + 1,
              title: 'Network client or Future instantiated inside build()',
              explanation:
                  'build() runs on every frame tick; creating Futures or HTTP clients inside build() triggers repeated requests.',
              suggestion: 'Hoist async state into Riverpod AsyncNotifier, BLoC, or State.initState().',
            ),
          );
        }
      }
    }

    final hasError = findings.any((f) => f.severity == 'error');
    final risk = hasError
        ? 'High'
        : findings.isNotEmpty
            ? 'Moderate'
            : 'Low';

    return PerformanceAuditResult(
      findings: findings,
      frameBudgetRisk: risk,
      productionOptimizations: const <String>[
        'Build release binaries with `--obfuscate --split-debug-info=build/symbols`.',
        'Verify Impeller rendering is active on iOS & Android API 29+.',
        'Enable tree-shake-icons (`--tree-shake-icons`, default in release builds) and R8 shrinking.',
        'Offload payload parsing > 50KB via `Isolate.run()`.',
      ],
    );
  }
}
