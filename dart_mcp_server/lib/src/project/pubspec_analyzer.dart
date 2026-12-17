import 'package:meta/meta.dart';
import 'package:yaml/yaml.dart';

import '../protocol/mcp_types.dart';

@immutable
final class PubspecAnalysisResult {
  const PubspecAnalysisResult({
    required this.packageName,
    required this.version,
    required this.sdkConstraint,
    required this.dependencies,
    required this.devDependencies,
    required this.findings,
    required this.outdatedPackages,
    required this.conflictingPackages,
    required this.recommendedPackages,
  });

  final String packageName;
  final String version;
  final String sdkConstraint;
  final Map<String, String> dependencies;
  final Map<String, String> devDependencies;
  final List<McpDiagnostic> findings;
  final List<Map<String, Object?>> outdatedPackages;
  final List<Map<String, Object?>> conflictingPackages;
  final List<String> recommendedPackages;

  Map<String, Object?> toJson() => <String, Object?>{
        'packageName': packageName,
        'version': version,
        'sdkConstraint': sdkConstraint,
        'dependencyCount': dependencies.length,
        'devDependencyCount': devDependencies.length,
        'dependencies': dependencies,
        'devDependencies': devDependencies,
        'outdatedPackages': outdatedPackages,
        'conflictingPackages': conflictingPackages,
        'findings': findings.map((f) => f.toJson()).toList(growable: false),
        'recommendedPackages': recommendedPackages,
      };
}

/// Parses and audits pubspec.yaml for outdated versions, conflicting packages,
/// and Dart 3 / production Flutter best practices.
final class PubspecAnalyzer {
  const PubspecAnalyzer();

  static const Map<String, ({int minMajor, int minMinor, String latest, String reason})>
      _modernBaselines = <String, ({int minMajor, int minMinor, String latest, String reason})>{
    'flutter_riverpod': (
      minMajor: 2,
      minMinor: 6,
      latest: '^2.6.1',
      reason: 'Flutter 3.27+ and Riverpod 2.6 AsyncNotifier codegen require >=2.6.0.',
    ),
    'riverpod_annotation': (
      minMajor: 2,
      minMinor: 6,
      latest: '^2.6.1',
      reason: 'Align riverpod_annotation >=2.6.0 with flutter_riverpod.',
    ),
    'flutter_bloc': (
      minMajor: 9,
      minMinor: 0,
      latest: '^9.1.0',
      reason: 'flutter_bloc 9.x enforces strict Dart 3 Emitter/Event safety.',
    ),
    'go_router': (
      minMajor: 14,
      minMinor: 0,
      latest: '^14.8.1',
      reason: 'go_router <14 misses modern StatefulShellRoute predictive-back fixes.',
    ),
    'dio': (
      minMajor: 5,
      minMinor: 4,
      latest: '^5.8.0+1',
      reason: 'Dio <5.x lacks modern CancelToken and Dart 3 adapter improvements.',
    ),
    'freezed_annotation': (
      minMajor: 2,
      minMinor: 4,
      latest: '^3.0.0',
      reason: 'Older freezed_annotation versions lack Dart 3 sealed/pattern integration.',
    ),
    'intl': (
      minMajor: 0,
      minMinor: 19,
      latest: '^0.20.2',
      reason: 'Modern Flutter SDK localizations require intl >=0.19.0.',
    ),
  };

  PubspecAnalysisResult analyze(String yamlSource) {
    if (yamlSource.trim().isEmpty) {
      throw ArgumentError('pubspec.yaml content cannot be empty.');
    }

    final parsed = loadYaml(yamlSource);
    if (parsed is! YamlMap) {
      throw const FormatException('Root of pubspec.yaml must be a YAML mapping.');
    }

    final packageName = parsed['name']?.toString() ?? 'unknown_app';
    final version = parsed['version']?.toString() ?? '0.0.0';
    final envMap = parsed['environment'];
    final sdkConstraint =
        envMap is YamlMap ? (envMap['sdk']?.toString() ?? 'unspecified') : 'unspecified';

    final deps = _extractDepMap(parsed['dependencies']);
    final devDeps = _extractDepMap(parsed['dev_dependencies']);
    final findings = <McpDiagnostic>[];
    final outdatedPackages = <Map<String, Object?>>[];
    final conflictingPackages = <Map<String, Object?>>[];
    final recommendations = <String>[];

    // 1. Validate Dart 3.5+ SDK constraint
    final sdkTuple = _parseSemver(sdkConstraint);
    if (sdkConstraint == 'unspecified' ||
        sdkTuple == null ||
        sdkTuple.major < 3 ||
        (sdkTuple.major == 3 && sdkTuple.minor < 5)) {
      findings.add(
        const McpDiagnostic(
          ruleId: 'pubspec_require_dart3_sdk',
          severity: 'warning',
          category: 'Dependencies',
          line: 1,
          title: 'Dart 3.5+ SDK constraint not enforced',
          explanation:
              'Projects targeting <3.5.0 miss sealed class exhaustiveness, modern null-safety promotions, and Riverpod/BLoC codegen guarantees.',
          suggestion: 'Set environment.sdk to ">=3.5.0 <4.0.0" or "^3.5.0".',
        ),
      );
    }

    // 2. Check for unpinned `any`, GetX coupling, and outdated major/minor constraints
    final lines = yamlSource.split('\n');
    final combined = <String, String>{...deps, ...devDeps};
    for (final entry in combined.entries) {
      final lineIndex = lines.indexWhere(
        (l) => RegExp('^\\s*${RegExp.escape(entry.key)}\\s*:').hasMatch(l),
      );
      final lineNum = lineIndex >= 0 ? lineIndex + 1 : 1;

      if (entry.value == 'any' || entry.value.isEmpty) {
        findings.add(
          McpDiagnostic(
            ruleId: 'pubspec_avoid_any_constraint',
            severity: 'error',
            category: 'Dependencies',
            line: lineNum,
            title: 'Unpinned dependency constraint on "${entry.key}"',
            explanation:
                'Using "any" allows breaking major versions on pub get and breaks deterministic CI builds.',
            suggestion:
                'Pin "${entry.key}" to a caret semantic constraint (e.g. ^1.0.0) and commit pubspec.lock.',
          ),
        );
        continue;
      }

      if (entry.key == 'get') {
        findings.add(
          McpDiagnostic(
            ruleId: 'architecture_avoid_getx_coupling',
            severity: 'warning',
            category: 'Architecture',
            line: lineNum,
            title: 'Global GetX locator coupling detected',
            explanation:
                'Contextless global routing and mutable Rx state complicate modular testing and tree disposal.',
            suggestion: 'Migrate incrementally to flutter_riverpod or flutter_bloc paired with go_router.',
          ),
        );
      }

      final baseline = _modernBaselines[entry.key];
      final ver = _parseSemver(entry.value);
      if (baseline != null && ver != null) {
        final isOutdated = ver.major < baseline.minMajor ||
            (ver.major == baseline.minMajor && ver.minor < baseline.minMinor);
        if (isOutdated) {
          outdatedPackages.add(<String, Object?>{
            'name': entry.key,
            'declaredConstraint': entry.value,
            'recommended': baseline.latest,
            'line': lineNum,
            'reason': baseline.reason,
          });
          findings.add(
            McpDiagnostic(
              ruleId: 'pubspec_outdated_package',
              severity: ver.major < baseline.minMajor ? 'error' : 'warning',
              category: 'Dependencies',
              line: lineNum,
              title: 'Outdated package "${entry.key}: ${entry.value}" (upgrade to ${baseline.latest})',
              explanation: baseline.reason,
              suggestion: 'Upgrade ${entry.key} to ${baseline.latest}.',
            ),
          );
        }
      }
    }

    // 3. Detect conflicting or redundant dependencies
    final competingState = <String>[
      if (deps.containsKey('flutter_riverpod') || deps.containsKey('hooks_riverpod')) 'flutter_riverpod',
      if (deps.containsKey('flutter_bloc')) 'flutter_bloc',
      if (deps.containsKey('provider')) 'provider',
      if (deps.containsKey('get')) 'get',
    ];
    if (competingState.length > 1) {
      conflictingPackages.add(<String, Object?>{
        'packages': competingState,
        'title': 'Competing state management frameworks (${competingState.join(' + ')})',
        'recommendation': 'Standardize on one state architecture (Riverpod or BLoC).',
      });
      findings.add(
        McpDiagnostic(
          ruleId: 'pubspec_conflicting_state_management',
          severity: 'error',
          category: 'Architecture',
          line: 1,
          title: 'Conflicting state engines declared: ${competingState.join(', ')}',
          explanation: 'Mixing Riverpod, BLoC, Provider, or GetX fragments dependency injection and rebuild scopes.',
          suggestion: 'Standardize all features on a single state engine.',
        ),
      );
    }

    if ((deps.containsKey('riverpod_annotation') || deps.containsKey('freezed_annotation')) &&
        !devDeps.containsKey('build_runner')) {
      final trigger =
          deps.containsKey('riverpod_annotation') ? 'riverpod_annotation' : 'freezed_annotation';
      conflictingPackages.add(<String, Object?>{
        'packages': <String>[trigger, 'build_runner (missing)'],
        'title': '$trigger declared without build_runner in dev_dependencies',
        'recommendation': 'Add build_runner: ^2.4.14 under dev_dependencies.',
      });
    }

    if (deps.containsKey('http') && deps.containsKey('dio')) {
      conflictingPackages.add(<String, Object?>{
        'packages': const <String>['http', 'dio'],
        'title': 'Redundant HTTP stacks (http + dio)',
        'recommendation': 'Consolidate networking on Dio with unified interceptors.',
      });
    }

    if (devDeps.containsKey('flutter_lints') && devDeps.containsKey('very_good_analysis')) {
      conflictingPackages.add(<String, Object?>{
        'packages': const <String>['flutter_lints', 'very_good_analysis'],
        'title': 'Overlapping lint rule packages (flutter_lints + very_good_analysis)',
        'recommendation': 'Retain very_good_analysis for strict production checks and remove flutter_lints.',
      });
    }

    // 4. Lint baseline check
    if (!devDeps.containsKey('very_good_analysis') && !devDeps.containsKey('flutter_lints')) {
      findings.add(
        const McpDiagnostic(
          ruleId: 'pubspec_missing_strict_lints',
          severity: 'warning',
          category: 'Dependencies',
          line: 1,
          title: 'Missing strict Dart/Flutter lint package',
          explanation:
              'Without very_good_analysis or flutter_lints, unawaited futures, missing const constructors, and dynamic leaks slip into production.',
          suggestion: 'Add very_good_analysis: ^7.0.0 under dev_dependencies.',
        ),
      );
      recommendations.add('very_good_analysis: ^7.0.0');
    }

    if (!deps.containsKey('flutter_riverpod') && !deps.containsKey('flutter_bloc')) {
      recommendations.add('flutter_riverpod: ^2.6.1 (or flutter_bloc: ^9.1.0)');
    }
    if (!deps.containsKey('go_router')) {
      recommendations.add('go_router: ^14.8.1');
    }
    if (!deps.containsKey('flutter_secure_storage')) {
      recommendations.add('flutter_secure_storage: ^9.2.4 (for Keychain/Keystore secrets)');
    }
    if (!devDeps.containsKey('mocktail')) {
      recommendations.add('mocktail: ^1.0.4 (null-safe test mocking without codegen)');
    }

    return PubspecAnalysisResult(
      packageName: packageName,
      version: version,
      sdkConstraint: sdkConstraint,
      dependencies: deps,
      devDependencies: devDeps,
      findings: findings,
      outdatedPackages: outdatedPackages,
      conflictingPackages: conflictingPackages,
      recommendedPackages: recommendations,
    );
  }

  ({int major, int minor, int patch})? _parseSemver(String constraint) {
    final m = RegExp(r'(\d+)\.(\d+)(?:\.(\d+))?').firstMatch(constraint);
    if (m == null) return null;
    return (
      major: int.parse(m.group(1)!),
      minor: int.parse(m.group(2)!),
      patch: int.parse(m.group(3) ?? '0'),
    );
  }

  Map<String, String> _extractDepMap(Object? section) {
    if (section is! YamlMap) return const <String, String>{};
    final out = <String, String>{};
    for (final entry in section.entries) {
      final key = entry.key.toString();
      final val = entry.value;
      if (val is YamlMap) {
        out[key] = val.containsKey('sdk') ? 'sdk:${val['sdk']}' : 'complex';
      } else {
        out[key] = val?.toString().trim() ?? 'any';
      }
    }
    return out;
  }
}
