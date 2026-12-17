export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticCategory =
  | 'Null Safety'
  | 'Performance'
  | 'Memory Leak'
  | 'State Management'
  | 'Modern Flutter API'
  | 'Architecture'
  | 'Dependencies';

export interface FlutterDiagnostic {
  id: string;
  ruleId: string;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  line: number;
  title: string;
  explanation: string;
  suggestion: string;
  quickFixLabel?: string;
  canAutoFix: boolean;
}

export interface AnalysisSummary {
  totalIssues: number;
  errors: number;
  warnings: number;
  infos: number;
  detectedStateManagement: 'Riverpod' | 'BLoC / Cubit' | 'Provider / Legacy' | 'StatefulWidget Local' | 'Unknown';
  diagnostics: FlutterDiagnostic[];
  pubspecFindings: FlutterDiagnostic[];
  quickFixesApplied: number;
}

export function analyzeDartCode(source: string): FlutterDiagnostic[] {
  if (!source.trim()) return [];
  const lines = source.split('\n');
  const diagnostics: FlutterDiagnostic[] = [];

  const pushDiag = (diag: Omit<FlutterDiagnostic, 'id'>) => {
    diagnostics.push({
      id: `${diag.ruleId}-L${diag.line}-${diagnostics.length + 1}`,
      ...diag,
    });
  };

  // 1. Line-by-line static checks
  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('///') || trimmed.startsWith('/*')) {
      return;
    }

    // Deprecated WillPopScope -> PopScope
    if (/\bWillPopScope\b/.test(rawLine)) {
      pushDiag({
        ruleId: 'deprecated_will_pop_scope',
        severity: 'warning',
        category: 'Modern Flutter API',
        line: lineNum,
        title: 'Deprecated WillPopScope detected',
        explanation: 'WillPopScope was deprecated in Flutter 3.12+ and breaks predictive back gestures on Android 14+.',
        suggestion: 'Replace WillPopScope with PopScope(canPop: ..., onPopInvokedWithResult: (didPop, result) { ... }).',
        quickFixLabel: 'Migrate to PopScope',
        canAutoFix: true,
      });
    }

    // Deprecated withOpacity -> withValues(alpha: ...)
    if (/\.withOpacity\s*\(/.test(rawLine)) {
      pushDiag({
        ruleId: 'deprecated_with_opacity',
        severity: 'warning',
        category: 'Modern Flutter API',
        line: lineNum,
        title: 'Deprecated Color.withOpacity() precision loss',
        explanation: 'Color.withOpacity() is deprecated in Flutter 3.27+ due to 8-bit precision loss in wide-gamut color spaces.',
        suggestion: 'Use .withValues(alpha: 0.5) for wide-gamut safe alpha blending.',
        quickFixLabel: 'Convert to .withValues(alpha: ...)',
        canAutoFix: true,
      });
    }

    // Deprecated MaterialStateProperty -> WidgetStateProperty
    if (/\bMaterialStateProperty\b/.test(rawLine)) {
      pushDiag({
        ruleId: 'deprecated_material_state',
        severity: 'info',
        category: 'Modern Flutter API',
        line: lineNum,
        title: 'Legacy MaterialStateProperty usage',
        explanation: 'MaterialStateProperty has been generalized to WidgetStateProperty across Flutter SDK.',
        suggestion: 'Replace MaterialStateProperty with WidgetStateProperty.',
        quickFixLabel: 'Upgrade to WidgetStateProperty',
        canAutoFix: true,
      });
    }

    // Performance: shrinkWrap: true inside ListView / GridView
    if (/shrinkWrap\s*:\s*true/.test(rawLine)) {
      pushDiag({
        ruleId: 'avoid_shrink_wrap_listview',
        severity: 'error',
        category: 'Performance',
        line: lineNum,
        title: 'O(N) layout pass via shrinkWrap: true',
        explanation: 'Setting shrinkWrap: true forces Flutter to measure every child offscreen up front, defeating lazy viewport recycling and causing jank.',
        suggestion: 'Use CustomScrollView with SliverList.builder or wrap ListView.builder inside Expanded.',
        canAutoFix: false,
      });
    }

    // Performance: Opacity widget instead of FadeTransition / AnimatedOpacity
    if (/\bconst\s+Opacity\s*\(|\bOpacity\s*\(/.test(rawLine) && !/AnimatedOpacity/.test(rawLine)) {
      pushDiag({
        ruleId: 'prefer_animated_opacity_over_save_layer',
        severity: 'info',
        category: 'Performance',
        line: lineNum,
        title: 'Expensive saveLayer pass in Opacity widget',
        explanation: 'Animating or wrapping complex subtrees in Opacity triggers an offscreen GPU render-target allocation every frame.',
        suggestion: 'For images/colors, apply alpha directly on Color/Image; for animations, use FadeTransition or AnimatedOpacity.',
        canAutoFix: false,
      });
    }

    // Null Safety: Bang operator overuse (exclude !=)
    if (/[\w\)\]]!\s*(\.|,|;|\)|\])/.test(rawLine) && !/!=/.test(rawLine)) {
      pushDiag({
        ruleId: 'avoid_null_bang_operator',
        severity: 'warning',
        category: 'Null Safety',
        line: lineNum,
        title: 'Unsafe null-assertion operator (!)',
        explanation: 'Postfix null assertion (!) throws a runtime TypeError if the underlying nullable value is unexpectedly null.',
        suggestion: 'Use Dart 3 local variable promotion (`final x = maybeX; if (x != null) ...`) or null-coalescing (`??`).',
        canAutoFix: false,
      });
    }

    // Null Safety: dynamic type leak
    if (/\bdynamic\b/.test(rawLine) && !/Map<String,\s*dynamic>/.test(rawLine)) {
      pushDiag({
        ruleId: 'avoid_untyped_dynamic',
        severity: 'warning',
        category: 'Null Safety',
        line: lineNum,
        title: 'Untyped dynamic bypasses static null safety',
        explanation: 'Using raw dynamic disables compile-time type checking and Dart 3 exhaustive pattern matching.',
        suggestion: 'Replace dynamic with a typed generic <T>, Object?, or a Dart 3 sealed class.',
        canAutoFix: false,
      });
    }

    // State Management: Riverpod ref.watch inside callback
    if (/on(?:Pressed|Tap|Changed|Submitted)\s*:.*ref\.watch\s*\(/.test(rawLine)) {
      pushDiag({
        ruleId: 'riverpod_watch_in_callback',
        severity: 'error',
        category: 'State Management',
        line: lineNum,
        title: 'ref.watch() called inside an event callback',
        explanation: 'Calling ref.watch() inside onPressed/onTap registers a rogue subscription outside build() and violates Riverpod invariants.',
        suggestion: 'Use ref.read(provider.notifier).method() inside imperative callbacks.',
        quickFixLabel: 'Replace ref.watch with ref.read',
        canAutoFix: true,
      });
    }

    // Print in production code
    if (/\bprint\s*\(/.test(rawLine)) {
      pushDiag({
        ruleId: 'avoid_print_in_production',
        severity: 'info',
        category: 'Architecture',
        line: lineNum,
        title: 'Raw print() call in production source',
        explanation: 'print() leaks logs in release binaries and bypasses structured crash telemetry.',
        suggestion: 'Use developer.log() from dart:developer or a structured logger guarded by kDebugMode.',
        quickFixLabel: 'Replace with debugPrint',
        canAutoFix: true,
      });
    }
  });

  // 2. Multi-line / structural checks

  // Async BuildContext gap (await followed by context. / Navigator.of(context) / ScaffoldMessenger.of(context) without mounted check)
  const awaitIndices: number[] = [];
  lines.forEach((line, idx) => {
    if (/\bawait\b/.test(line)) awaitIndices.push(idx);
  });
  for (const awaitIdx of awaitIndices) {
    const windowLines = lines.slice(awaitIdx + 1, Math.min(lines.length, awaitIdx + 8));
    const hasMountedGuard = windowLines.some((l) => /\bmounted\b/.test(l));
    const contextUseIdx = windowLines.findIndex((l) =>
      /(Navigator\.of\(context\)|ScaffoldMessenger\.of\(context\)|context\.go\(|context\.pop\(|showDialog\s*\(\s*context\s*:|setState\s*\()/.test(l)
    );
    if (!hasMountedGuard && contextUseIdx !== -1) {
      pushDiag({
        ruleId: 'use_build_context_synchronously',
        severity: 'error',
        category: 'Architecture',
        line: awaitIdx + 1 + contextUseIdx + 1,
        title: 'BuildContext or setState used across async gap without mounted guard',
        explanation: 'If the widget is unmounted while awaiting an async future, invoking Navigator, ScaffoldMessenger, or setState throws a FlutterError.',
        suggestion: 'Add `if (!context.mounted) return;` (or `if (!mounted) return;` in State) immediately after the await.',
        canAutoFix: false,
      });
    }
  }

  // Memory leak check: Controllers / StreamSubscriptions created without dispose()/cancel()
  const resourcePatterns: Array<{ regex: RegExp; cleanup: RegExp; label: string }> = [
    { regex: /\bTextEditingController\b/, cleanup: /\.dispose\s*\(/, label: 'TextEditingController' },
    { regex: /\bAnimationController\b/, cleanup: /\.dispose\s*\(/, label: 'AnimationController' },
    { regex: /\bScrollController\b/, cleanup: /\.dispose\s*\(/, label: 'ScrollController' },
    { regex: /\bStreamSubscription\b/, cleanup: /\.cancel\s*\(/, label: 'StreamSubscription' },
  ];

  for (const res of resourcePatterns) {
    const declLineIdx = lines.findIndex((l) => res.regex.test(l) && !/dispose|cancel/.test(l));
    if (declLineIdx !== -1 && !res.cleanup.test(source)) {
      pushDiag({
        ruleId: 'missing_controller_dispose',
        severity: 'error',
        category: 'Memory Leak',
        line: declLineIdx + 1,
        title: `${res.label} is never disposed/canceled`,
        explanation: `Allocating a ${res.label} without disposing or canceling it in dispose() (or ref.onDispose) leaks native listeners and memory.`,
        suggestion: `Override dispose() in State and call controller.dispose() (or subscription.cancel()), or use flutter_hooks / ref.onDispose.`,
        canAutoFix: false,
      });
    }
  }

  // Heavy instantiation inside build()
  const buildIdx = lines.findIndex((l) => /\bWidget\s+build\s*\(\s*BuildContext\b/.test(l));
  if (buildIdx !== -1) {
    for (let i = buildIdx + 1; i < Math.min(lines.length, buildIdx + 45); i++) {
      const l = lines[i];
      if (/\bDio\s*\(|\bhttp\.Client\s*\(|FutureBuilder\s*\([^)]*future\s*:\s*[a-zA-Z0-9_]+\s*\(/.test(l)) {
        pushDiag({
          ruleId: 'no_side_effect_in_build',
          severity: 'error',
          category: 'Performance',
          line: i + 1,
          title: 'Network client or async Future invoked inside build()',
          explanation: 'build() can run 60–120 times per second during animations. Creating futures or HTTP clients inside build() triggers infinite re-fetches.',
          suggestion: 'Hoist async calls into Riverpod (@riverpod FutureProvider / AsyncNotifier), BLoC, or initState().',
          canAutoFix: false,
        });
      }
    }
  }

  // Missing const on StatelessWidget / ConsumerWidget constructors
  lines.forEach((line, idx) => {
    const match = line.match(/class\s+([A-Z]\w+)\s+extends\s+(StatelessWidget|ConsumerWidget|HookConsumerWidget)/);
    if (match) {
      const className = match[1];
      const snippetWindow = lines.slice(idx, Math.min(lines.length, idx + 8)).join('\n');
      const hasConstCtor = new RegExp(`const\\s+${className}\\s*\\(`).test(snippetWindow);
      if (!hasConstCtor) {
        pushDiag({
          ruleId: 'prefer_const_constructors_in_immutables',
          severity: 'info',
          category: 'Performance',
          line: idx + 1,
          title: `${className} is missing a const constructor`,
          explanation: 'Adding a const constructor allows Flutter element tree diffing to short-circuit unchanged subtrees.',
          suggestion: `Add \`const ${className}({super.key});\` to enable widget subtree canonicalization.`,
          canAutoFix: false,
        });
      }
    }
  });

  return diagnostics;
}

export function analyzePubspecYaml(yaml: string): FlutterDiagnostic[] {
  if (!yaml.trim()) return [];
  const lines = yaml.split('\n');
  const findings: FlutterDiagnostic[] = [];

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || !trimmed) return;

    if (/:\s*any\s*$/.test(trimmed)) {
      findings.push({
        id: `pub-any-${lineNum}`,
        ruleId: 'pubspec_avoid_any_constraint',
        severity: 'error',
        category: 'Dependencies',
        line: lineNum,
        title: 'Unpinned "any" dependency version constraint',
        explanation: 'Using `any` allows breaking major version upgrades during pub get and breaks reproducible builds.',
        suggestion: 'Pin to a caret semantic range (e.g. `^5.8.0`) and commit pubspec.lock.',
        canAutoFix: false,
      });
    }

    if (/^\s*get\s*:/.test(line)) {
      findings.push({
        id: `pub-getx-${lineNum}`,
        ruleId: 'architecture_avoid_global_locator_antipattern',
        severity: 'warning',
        category: 'Architecture',
        line: lineNum,
        title: 'Global service locator / GetX coupling detected',
        explanation: 'Monolithic service locators and contextless global routing make widget tree testing and modular scaling harder.',
        suggestion: 'Prefer flutter_riverpod or flutter_bloc paired with go_router for compile-safe DI and testable navigation.',
        canAutoFix: false,
      });
    }
  });

  if (!/flutter_lints|very_good_analysis/.test(yaml)) {
    findings.push({
      id: 'pub-missing-lints',
      ruleId: 'pubspec_missing_strict_lints',
      severity: 'warning',
      category: 'Dependencies',
      line: 1,
      title: 'Missing strict lint package in dev_dependencies',
      explanation: 'Without flutter_lints or very_good_analysis, unsafe dynamic casts and missing const optimizations go undetected.',
      suggestion: 'Add `very_good_analysis: ^7.0.0` (or `flutter_lints: ^5.0.0`) under dev_dependencies.',
      canAutoFix: false,
    });
  }

  return findings;
}

export function applyDartQuickFixes(source: string): { code: string; appliedCount: number } {
  let code = source;
  let appliedCount = 0;

  if (/\.withOpacity\(([^)]+)\)/.test(code)) {
    code = code.replace(/\.withOpacity\(([^)]+)\)/g, (_m, alpha) => {
      appliedCount++;
      return `.withValues(alpha: ${alpha.trim()})`;
    });
  }

  if (/\bMaterialStateProperty\b/.test(code)) {
    code = code.replace(/\bMaterialStateProperty\b/g, () => {
      appliedCount++;
      return 'WidgetStateProperty';
    });
  }

  if (/\bWillPopScope\s*\(/.test(code)) {
    code = code.replace(/\bWillPopScope\s*\(/g, () => {
      appliedCount++;
      return 'PopScope(/* TODO: set canPop & onPopInvokedWithResult */ ';
    });
  }

  if (/(on(?:Pressed|Tap|Changed|Submitted)\s*:[^,\n]*)ref\.watch\s*\(/.test(code)) {
    code = code.replace(/(on(?:Pressed|Tap|Changed|Submitted)\s*:[^,\n]*)ref\.watch\s*\(/g, (_m, prefix) => {
      appliedCount++;
      return `${prefix}ref.read(`;
    });
  }

  if (/\bprint\s*\(/.test(code)) {
    code = code.replace(/\bprint\s*\(/g, () => {
      appliedCount++;
      return 'debugPrint(';
    });
  }

  return { code, appliedCount };
}

export function detectStateManagement(source: string, pubspec = ''): AnalysisSummary['detectedStateManagement'] {
  const combined = `${source}\n${pubspec}`;
  if (/flutter_riverpod|riverpod_annotation|ConsumerWidget|AsyncNotifier|NotifierProvider/.test(combined)) {
    return 'Riverpod';
  }
  if (/flutter_bloc|BlocBuilder|BlocProvider|Cubit\b|Bloc</.test(combined)) {
    return 'BLoC / Cubit';
  }
  if (/ChangeNotifierProvider|ChangeNotifier|package:provider|get:/.test(combined)) {
    return 'Provider / Legacy';
  }
  if (/StatefulWidget|setState\s*\(/.test(combined)) {
    return 'StatefulWidget Local';
  }
  return 'Unknown';
}

export function runFullStaticAudit(dartSource: string, pubspecYaml = ''): AnalysisSummary {
  const diagnostics = analyzeDartCode(dartSource);
  const pubspecFindings = analyzePubspecYaml(pubspecYaml);
  const all = [...diagnostics, ...pubspecFindings];

  return {
    totalIssues: all.length,
    errors: all.filter((d) => d.severity === 'error').length,
    warnings: all.filter((d) => d.severity === 'warning').length,
    infos: all.filter((d) => d.severity === 'info').length,
    detectedStateManagement: detectStateManagement(dartSource, pubspecYaml),
    diagnostics,
    pubspecFindings,
    quickFixesApplied: 0,
  };
}
