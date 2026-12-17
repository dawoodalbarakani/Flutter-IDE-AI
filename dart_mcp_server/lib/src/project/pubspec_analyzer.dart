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
    required this.recommendedPackages,
  });

  final String packageName;
  final String version;
  final String sdkConstraint;
  final Map<String, String> dependencies;
  final Map<String, String> devDependencies;
  final List<McpDiagnostic> findings;
  final List<String> recommendedPackages;

  Map<String, Object?> toJson() => <String, Object?>{
        'packageName': packageName,
        'version': version,
        'sdkConstraint': sdkConstraint,
        'dependencyCount': dependencies.length,
        'devDependencyCount': devDependencies.length,
        'dependencies': dependencies,
        'devDependencies': devDependencies,
        'findings': findings.map((f) => f.toJson()).toList(growable: false),
        'recommendedPackages': recommendedPackages,
      };
}

/// Parses and audits pubspec.yaml against Dart 3 & production Flutter standards.
final class PubspecAnalyzer {
  const PubspecAnalyzer();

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
    final sdkConstraint = envMap is YamlMap ? (envMap['sdk']?.toString() ?? 'unspecified') : 'unspecified';

    final deps = _extractDepMap(parsed['dependencies']);
    final devDeps = _extractDepMap(parsed['dev_dependencies']);
    final findings = <McpDiagnostic>[];
    final recommendations = <String>[];

    // 1. Validate Dart 3 SDK constraint
    if (sdkConstraint == 'unspecified' ||
        (!sdkConstraint.contains('>=3.') && !sdkConstraint.contains('^3.'))) {
      findings.add(
        const McpDiagnostic(
          ruleId: 'pubspec_require_dart3_sdk',
          severity: 'warning',
          category: 'Dependencies',
          line: 1,
          title: 'Dart 3 SDK constraint not enforced',
          explanation:
              'Projects targeting <3.0.0 miss sealed classes, records, exhaustive switch expressions, and modern sound null-safety guarantees.',
          suggestion: 'Set environment.sdk to ">=3.5.0 <4.0.0" or "^3.5.0".',
        ),
      );
    }

    // 2. Check for unpinned `any` or git branchless dependencies
    final lines = yamlSource.split('\n');
    for (final entry in {...deps, ...devDeps}.entries) {
      final lineIndex = lines.indexWhere((l) => RegExp('^\\s*${RegExp.escape(entry.key)}\\s*:').hasMatch(l));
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
            suggestion: 'Pin "${entry.key}" to a caret semantic constraint (e.g. ^1.0.0) and commit pubspec.lock.',
          ),
        );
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
    }

    // 3. Lint baseline check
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

    // 4. Recommend modern state / routing / security packages if absent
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
      recommendedPackages: recommendations,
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
