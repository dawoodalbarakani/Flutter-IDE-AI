import 'dart:io';

import 'package:meta/meta.dart';
import 'package:path/path.dart' as p;

@immutable
final class FlutterProjectReport {
  const FlutterProjectReport({
    required this.workspaceRoot,
    required this.hasPubspec,
    required this.hasAnalysisOptions,
    required this.architectureStyle,
    required this.detectedStateManagement,
    required this.dartFileCount,
    required this.testFileCount,
    required this.features,
    required this.platforms,
    required this.sampleFiles,
  });

  final String workspaceRoot;
  final bool hasPubspec;
  final bool hasAnalysisOptions;
  final String architectureStyle;
  final String detectedStateManagement;
  final int dartFileCount;
  final int testFileCount;
  final List<String> features;
  final List<String> platforms;
  final List<String> sampleFiles;

  Map<String, Object?> toJson() => <String, Object?>{
        'workspaceRoot': workspaceRoot,
        'hasPubspec': hasPubspec,
        'hasAnalysisOptions': hasAnalysisOptions,
        'architectureStyle': architectureStyle,
        'detectedStateManagement': detectedStateManagement,
        'dartFileCount': dartFileCount,
        'testFileCount': testFileCount,
        'features': features,
        'platforms': platforms,
        'sampleFiles': sampleFiles,
      };
}

/// Parses a local Flutter workspace safely without escaping [workspaceRoot].
final class FlutterProjectParser {
  const FlutterProjectParser();

  /// Resolves [relativePath] strictly inside [workspaceRoot].
  static String resolveSafePath(String workspaceRoot, String relativePath) {
    final canonicalRoot = p.normalize(p.absolute(workspaceRoot));
    final resolved = p.normalize(p.join(canonicalRoot, relativePath));
    if (resolved != canonicalRoot && !p.isWithin(canonicalRoot, resolved)) {
      throw ArgumentError.value(
        relativePath,
        'relativePath',
        'Path escapes workspace root boundary.',
      );
    }
    return resolved;
  }

  Future<FlutterProjectReport> parseWorkspace(String workspaceRoot) async {
    final rootDir = Directory(p.normalize(p.absolute(workspaceRoot)));
    if (!await rootDir.exists()) {
      throw FileSystemException('Workspace directory does not exist', workspaceRoot);
    }

    final pubspecFile = File(p.join(rootDir.path, 'pubspec.yaml'));
    final analysisFile = File(p.join(rootDir.path, 'analysis_options.yaml'));
    final hasPubspec = await pubspecFile.exists();
    final hasAnalysisOptions = await analysisFile.exists();

    final pubspecContent = hasPubspec ? await pubspecFile.readAsString() : '';

    final libDir = Directory(p.join(rootDir.path, 'lib'));
    final testDir = Directory(p.join(rootDir.path, 'test'));

    final dartFiles = await _collectDartFiles(libDir);
    final testFiles = await _collectDartFiles(testDir);

    final featuresDir = Directory(p.join(libDir.path, 'features'));
    final features = <String>[];
    if (await featuresDir.exists()) {
      await for (final entity in featuresDir.list(followLinks: false)) {
        if (entity is Directory) {
          features.add(p.basename(entity.path));
        }
      }
      features.sort();
    }

    final platforms = <String>[];
    for (final platform in const ['android', 'ios', 'web', 'macos', 'windows', 'linux']) {
      if (await Directory(p.join(rootDir.path, platform)).exists()) {
        platforms.add(platform);
      }
    }

    final architectureStyle = _detectArchitectureStyle(dartFiles, features);
    final stateManagement = await _detectStateManagement(pubspecContent, libDir, dartFiles);

    return FlutterProjectReport(
      workspaceRoot: rootDir.path,
      hasPubspec: hasPubspec,
      hasAnalysisOptions: hasAnalysisOptions,
      architectureStyle: architectureStyle,
      detectedStateManagement: stateManagement,
      dartFileCount: dartFiles.length,
      testFileCount: testFiles.length,
      features: features,
      platforms: platforms,
      sampleFiles: dartFiles
          .take(40)
          .map((f) => p.relative(f.path, from: rootDir.path))
          .toList(growable: false),
    );
  }

  Future<List<File>> _collectDartFiles(Directory dir) async {
    if (!await dir.exists()) return const <File>[];
    final results = <File>[];
    await for (final entity in dir.list(recursive: true, followLinks: false)) {
      if (entity is File && entity.path.endsWith('.dart')) {
        final rel = p.relative(entity.path, from: dir.path);
        if (!rel.startsWith('.')) {
          results.add(entity);
        }
      }
    }
    return results;
  }

  String _detectArchitectureStyle(List<File> dartFiles, List<String> features) {
    if (features.isNotEmpty) {
      return 'Feature-First Clean Architecture (${features.length} feature modules)';
    }
    final paths = dartFiles.map((f) => f.path).join('\n');
    if (paths.contains('${p.separator}bloc${p.separator}') ||
        paths.contains('${p.separator}cubit${p.separator}')) {
      return 'Layer-First BLoC / Cubit';
    }
    if (paths.contains('${p.separator}providers${p.separator}') ||
        paths.contains('${p.separator}controllers${p.separator}')) {
      return 'Layer-First Provider / Controller';
    }
    return dartFiles.isEmpty ? 'Empty / Uninitialized' : 'Flat / Modular';
  }

  Future<String> _detectStateManagement(
    String pubspec,
    Directory libDir,
    List<File> dartFiles,
  ) async {
    if (RegExp(r'flutter_riverpod|hooks_riverpod|riverpod_annotation').hasMatch(pubspec)) {
      return 'Riverpod';
    }
    if (RegExp(r'flutter_bloc|bloc_concurrency').hasMatch(pubspec)) {
      return 'BLoC / Cubit';
    }
    if (RegExp(r'\bprovider\s*:').hasMatch(pubspec)) {
      return 'Provider (Legacy)';
    }
    if (RegExp(r'\bget\s*:').hasMatch(pubspec)) {
      return 'GetX (Anti-pattern candidate)';
    }

    for (final file in dartFiles.take(15)) {
      final content = await file.readAsString();
      if (content.contains('ConsumerWidget') || content.contains('AsyncNotifier')) {
        return 'Riverpod';
      }
      if (content.contains('BlocBuilder') || content.contains('BlocProvider')) {
        return 'BLoC / Cubit';
      }
    }
    return 'StatefulWidget / Local';
  }
}
