import 'dart:io';

import 'package:meta/meta.dart';
import 'package:path/path.dart' as p;

import '../protocol/mcp_types.dart';

@immutable
final class ArchitectureComplianceReport {
  const ArchitectureComplianceReport({
    required this.targetPattern,
    required this.detectedPattern,
    required this.scannedFilesCount,
    required this.complianceScore,
    required this.passedChecks,
    required this.totalChecks,
    required this.violations,
    required this.strengths,
  });

  final String targetPattern;
  final String detectedPattern;
  final int scannedFilesCount;
  final int complianceScore;
  final int passedChecks;
  final int totalChecks;
  final List<McpDiagnostic> violations;
  final List<String> strengths;

  Map<String, Object?> toJson() => <String, Object?>{
        'targetPattern': targetPattern,
        'detectedPattern': detectedPattern,
        'scannedFilesCount': scannedFilesCount,
        'complianceScore': complianceScore,
        'passedChecks': passedChecks,
        'totalChecks': totalChecks,
        'violations': violations.map((v) => v.toJson()).toList(growable: false),
        'strengths': strengths,
      };
}

/// Checks Dart files under lib/ for Clean Architecture boundaries and BLoC / Riverpod invariants.
final class ArchitectureComplianceChecker {
  const ArchitectureComplianceChecker();

  Future<ArchitectureComplianceReport> checkWorkspace(
    String workspaceRoot, {
    String pattern = 'auto',
  }) async {
    final canonicalRoot = p.normalize(p.absolute(workspaceRoot));
    final libDir = Directory(p.join(canonicalRoot, 'lib'));
    final files = <String, String>{};

    if (await libDir.exists()) {
      await for (final entity in libDir.list(recursive: true, followLinks: false)) {
        if (entity is File && entity.path.endsWith('.dart')) {
          final normalizedFile = p.normalize(entity.path);
          if (!p.isWithin(canonicalRoot, normalizedFile)) continue;
          final rel = p.relative(normalizedFile, from: canonicalRoot).replaceAll('\\', '/');
          if (!rel.startsWith('.')) {
            files[rel] = await entity.readAsString();
          }
        }
      }
    }

    return checkSources(files, pattern: pattern);
  }

  ArchitectureComplianceReport checkSources(
    Map<String, String> files, {
    String pattern = 'auto',
  }) {
    final combined = files.values.join('\n');
    final hasBloc =
        RegExp(r'flutter_bloc|extends\s+(?:Bloc|Cubit)<|BlocBuilder').hasMatch(combined);
    final hasRiverpod =
        RegExp(r'flutter_riverpod|riverpod_annotation|@riverpod|ConsumerWidget|AsyncNotifier')
            .hasMatch(combined);

    final detectedPattern = hasBloc && hasRiverpod
        ? 'mixed'
        : hasBloc
            ? 'bloc'
            : hasRiverpod
                ? 'riverpod'
                : 'none';

    final target = (pattern == 'bloc' || pattern == 'riverpod')
        ? pattern
        : (detectedPattern == 'bloc' ? 'bloc' : 'riverpod');

    final violations = <McpDiagnostic>[];
    final strengths = <String>[];
    var totalChecks = 0;
    var passedChecks = 0;

    for (final entry in files.entries) {
      final path = entry.key;
      final source = entry.value;
      final lower = path.toLowerCase();

      // Clean Architecture layer isolation check
      if ((lower.contains('/domain/') || lower.contains('/data/')) &&
          RegExp(r"import\s+['\x22]package:flutter/(material|cupertino|widgets)\.dart['\x22]")
              .hasMatch(source)) {
        totalChecks++;
        violations.add(
          McpDiagnostic(
            ruleId: 'clean_arch_domain_no_flutter_ui',
            severity: 'error',
            category: 'Architecture',
            line: 1,
            title: 'UI toolkit imported inside ${lower.contains('/domain/') ? 'domain' : 'data'} layer ($path)',
            explanation: 'Domain and data layers must remain pure Dart without Flutter widget dependencies.',
            suggestion: 'Move Flutter UI types into presentation/ and return pure Dart entities.',
          ),
        );
      }

      if (target == 'bloc') {
        final isBloc = RegExp(r'class\s+\w+\s+extends\s+(?:Bloc|Cubit)<').hasMatch(source);
        if (isBloc) {
          totalChecks++;
          if (RegExp(r'material\.dart|\bBuildContext\b').hasMatch(source)) {
            violations.add(
              McpDiagnostic(
                ruleId: 'bloc_no_ui_or_build_context',
                severity: 'error',
                category: 'Architecture',
                line: 1,
                title: 'BLoC/Cubit references Material UI or BuildContext ($path)',
                explanation: 'BLoCs should emit state rather than manipulating Flutter contexts directly.',
                suggestion: 'Remove BuildContext/Material imports and react via BlocListener in the view.',
              ),
            );
          } else {
            passedChecks++;
            strengths.add('$path: Decoupled from BuildContext and Flutter UI');
          }

          if (RegExp(r'extends\s+Bloc<').hasMatch(source)) {
            totalChecks++;
            if (RegExp(r'transformer\s*:|bloc_concurrency').hasMatch(source)) {
              passedChecks++;
              strengths.add('$path: Configures bloc_concurrency event transformer');
            } else {
              violations.add(
                McpDiagnostic(
                  ruleId: 'bloc_specify_concurrency_transformer',
                  severity: 'warning',
                  category: 'State Management',
                  line: 1,
                  title: 'Bloc missing bloc_concurrency transformer ($path)',
                  explanation: 'Rapid user events can race without droppable() or restartable().',
                  suggestion: 'Pass transformer: droppable() or restartable() to on<Event>(...).',
                ),
              );
            }
          }
        }

        if (RegExp(r'class\s+\w+(?:State|Event)\b').hasMatch(source)) {
          totalChecks++;
          if (RegExp(r'@immutable|@freezed|sealed\s+class\b|extends\s+Equatable').hasMatch(source)) {
            passedChecks++;
          } else {
            violations.add(
              McpDiagnostic(
                ruleId: 'bloc_immutable_sealed_states',
                severity: 'warning',
                category: 'State Management',
                line: 1,
                title: 'BLoC State/Event missing sealed/@immutable/Equatable ($path)',
                explanation: 'Non-immutable states prevent BlocBuilder from deduplicating rebuilds.',
                suggestion: 'Declare states/events as Dart 3 sealed classes with @immutable or @freezed.',
              ),
            );
          }
        }
      } else {
        final isRiverpodFile = RegExp(
          r'@riverpod|extends\s+_\$|AsyncNotifier|StateNotifier|ChangeNotifierProvider|ConsumerWidget',
        ).hasMatch(source);
        if (isRiverpodFile) {
          totalChecks++;
          if (RegExp(r'\b(?:StateNotifierProvider|ChangeNotifierProvider|StateProvider)\b')
              .hasMatch(source)) {
            violations.add(
              McpDiagnostic(
                ruleId: 'riverpod_avoid_legacy_providers',
                severity: 'warning',
                category: 'State Management',
                line: 1,
                title: 'Legacy Riverpod v1 provider detected ($path)',
                explanation: 'Riverpod 2.6+ recommends @riverpod AsyncNotifier / Notifier codegen.',
                suggestion: 'Migrate to @riverpod class Controller extends _\$Controller.',
              ),
            );
          } else {
            passedChecks++;
            strengths.add('$path: Uses modern Riverpod 2.x Notifier/ConsumerWidget APIs');
          }

          if (RegExp(r'CancelToken|StreamSubscription|Timer\b').hasMatch(source) &&
              RegExp(r'@riverpod|extends\s+_\$').hasMatch(source)) {
            totalChecks++;
            if (RegExp(r'ref\.onDispose\s*\(').hasMatch(source)) {
              passedChecks++;
              strengths.add('$path: Registers ref.onDispose() cleanup');
            } else {
              violations.add(
                McpDiagnostic(
                  ruleId: 'riverpod_require_on_dispose',
                  severity: 'error',
                  category: 'Memory Leak',
                  line: 1,
                  title: 'Disposable resource without ref.onDispose() ($path)',
                  explanation: 'AutoDispose providers leak timers/tokens unless bound to ref.onDispose.',
                  suggestion: 'Add ref.onDispose(resource.cancel) immediately after allocation.',
                ),
              );
            }
          }
        }
      }
    }

    if (totalChecks == 0) {
      totalChecks = 1;
      passedChecks = detectedPattern == 'none' ? 0 : 1;
    }

    final score = ((passedChecks / totalChecks) * 100).round().clamp(0, 100);

    return ArchitectureComplianceReport(
      targetPattern: target,
      detectedPattern: detectedPattern,
      scannedFilesCount: files.length,
      complianceScore: score,
      passedChecks: passedChecks,
      totalChecks: totalChecks,
      violations: violations,
      strengths: strengths.toSet().toList(growable: false),
    );
  }
}
