import { FlutterDiagnostic } from './flutter-analyzer';

export type ArchitectureLayout =
  | 'Feature-First Clean Architecture'
  | 'Layer-First Architecture'
  | 'Flat / Modular'
  | 'Empty / Uninitialized';

export interface LibFileInventoryEntry {
  path: string;
  layer: 'domain' | 'data' | 'presentation' | 'bloc' | 'providers' | 'core' | 'entry' | 'unknown';
  feature: string | null;
  lineCount: number;
  importsFlutterMaterial: boolean;
}

export interface LibTreeScanReport {
  architectureStyle: ArchitectureLayout;
  totalDartFiles: number;
  features: string[];
  layersPresent: string[];
  detectedStateManagement: 'Riverpod' | 'BLoC / Cubit' | 'Provider / Legacy' | 'StatefulWidget Local' | 'Mixed';
  inventory: LibFileInventoryEntry[];
  findings: FlutterDiagnostic[];
}

export interface OutdatedPackageEntry {
  name: string;
  declaredConstraint: string;
  minimumRecommended: string;
  latestBaseline: string;
  line: number;
  reason: string;
}

export interface ConflictingPackageEntry {
  packages: string[];
  severity: 'error' | 'warning';
  title: string;
  explanation: string;
  recommendation: string;
}

export interface PubspecProjectAudit {
  packageName: string;
  version: string;
  sdkConstraint: string;
  dependencyCount: number;
  devDependencyCount: number;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  outdatedPackages: OutdatedPackageEntry[];
  conflictingPackages: ConflictingPackageEntry[];
  findings: FlutterDiagnostic[];
  healthScore: number;
}

export interface ArchitectureComplianceReport {
  targetPattern: 'bloc' | 'riverpod';
  detectedPattern: 'bloc' | 'riverpod' | 'mixed' | 'none';
  complianceScore: number;
  passedChecks: number;
  totalChecks: number;
  violations: Array<FlutterDiagnostic & { filePath: string }>;
  strengths: string[];
}

export interface FullProjectAnalysisReport {
  libScan: LibTreeScanReport;
  pubspecAudit: PubspecProjectAudit;
  architectureCompliance: ArchitectureComplianceReport;
  overallScore: number;
}

const MODERN_PACKAGE_BASELINES: Record<
  string,
  { minMajor: number; minMinor: number; latest: string; reason: string }
> = {
  flutter_riverpod: {
    minMajor: 2,
    minMinor: 6,
    latest: '^2.6.1',
    reason: 'Flutter 3.27+ and Riverpod 2.6 AsyncNotifier codegen require >=2.6.0.',
  },
  hooks_riverpod: {
    minMajor: 2,
    minMinor: 6,
    latest: '^2.6.1',
    reason: 'Align hooks_riverpod with flutter_riverpod >=2.6.0.',
  },
  riverpod_annotation: {
    minMajor: 2,
    minMinor: 6,
    latest: '^2.6.1',
    reason: 'Keep riverpod_annotation >=2.6.0 to match modern code generation.',
  },
  flutter_bloc: {
    minMajor: 9,
    minMinor: 0,
    latest: '^9.1.0',
    reason: 'flutter_bloc 9.x introduces Dart 3 strict Event/Emitter safety and fixes legacy deprecations.',
  },
  go_router: {
    minMajor: 14,
    minMinor: 0,
    latest: '^14.8.1',
    reason: 'go_router <14 lacks modern StatefulShellRoute predictive-back fixes.',
  },
  dio: {
    minMajor: 5,
    minMinor: 4,
    latest: '^5.8.0+1',
    reason: 'Dio <5.0 lacks CancelToken robustness and modern Dart 3 HttpClient adapters.',
  },
  freezed_annotation: {
    minMajor: 2,
    minMinor: 4,
    latest: '^3.0.0',
    reason: 'Older freezed_annotation versions lack Dart 3 sealed/pattern integration.',
  },
  drift: {
    minMajor: 2,
    minMinor: 20,
    latest: '^2.24.0',
    reason: 'Drift >=2.20 unlocks background isolate pools and WASM web storage.',
  },
  flutter_secure_storage: {
    minMajor: 9,
    minMinor: 0,
    latest: '^9.2.4',
    reason: 'v9+ updates Android EncryptedSharedPreferences & iOS Keychain accessibility flags.',
  },
  intl: {
    minMajor: 0,
    minMinor: 19,
    latest: '^0.20.2',
    reason: 'Flutter SDK localizations require intl >=0.19.0.',
  },
  very_good_analysis: {
    minMajor: 6,
    minMinor: 0,
    latest: '^7.0.0',
    reason: 'v6/v7 enforces modern Dart 3.5+ strict lints.',
  },
  flutter_lints: {
    minMajor: 4,
    minMinor: 0,
    latest: '^5.0.0',
    reason: 'flutter_lints <4 misses modern Flutter 3.24+ API deprecations.',
  },
};

function normalizeLibPath(rawPath: string): string | null {
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '');
  if (!cleaned || cleaned.includes('..') || !cleaned.endsWith('.dart')) {
    return null;
  }
  return cleaned;
}

function classifyPath(relPath: string): Pick<LibFileInventoryEntry, 'layer' | 'feature'> {
  const lower = relPath.toLowerCase();
  const featureMatch = lower.match(/(?:^|\/)features\/([a-z0-9_]+)\//);
  const feature = featureMatch ? featureMatch[1] : null;

  if (lower === 'lib/main.dart' || lower.endsWith('/main.dart')) {
    return { layer: 'entry', feature };
  }
  if (lower.includes('/domain/')) return { layer: 'domain', feature };
  if (lower.includes('/data/')) return { layer: 'data', feature };
  if (lower.includes('/bloc/') || lower.includes('/cubit/') || lower.endsWith('_bloc.dart') || lower.endsWith('_cubit.dart')) {
    return { layer: 'bloc', feature };
  }
  if (lower.includes('/providers/') || lower.endsWith('_provider.dart') || lower.endsWith('_controller.dart')) {
    return { layer: 'providers', feature };
  }
  if (lower.includes('/presentation/') || lower.includes('/view/') || lower.includes('/widgets/') || lower.includes('/pages/')) {
    return { layer: 'presentation', feature };
  }
  if (lower.includes('/core/') || lower.includes('/shared/')) {
    return { layer: 'core', feature };
  }
  return { layer: 'unknown', feature };
}

export function scanFlutterLibTree(files: Record<string, string>): LibTreeScanReport {
  const inventory: LibFileInventoryEntry[] = [];
  const featuresSet = new Set<string>();
  const layersSet = new Set<string>();
  const findings: FlutterDiagnostic[] = [];

  let hasRiverpod = false;
  let hasBloc = false;
  let hasProviderLegacy = false;
  let hasStateful = false;

  for (const [rawPath, content] of Object.entries(files)) {
    const cleanPath = normalizeLibPath(rawPath);
    if (!cleanPath || (!cleanPath.startsWith('lib/') && cleanPath !== 'main.dart')) {
      continue;
    }

    const { layer, feature } = classifyPath(cleanPath);
    if (feature) featuresSet.add(feature);
    if (layer !== 'unknown') layersSet.add(layer);

    const lines = content.split('\n');
    const importsMaterial = /import\s+['"]package:flutter\/(material|cupertino|widgets)\.dart['"]/.test(content);

    if (/flutter_riverpod|riverpod_annotation|ConsumerWidget|AsyncNotifier/.test(content)) hasRiverpod = true;
    if (/flutter_bloc|BlocBuilder|BlocProvider|extends\s+(?:Bloc|Cubit)</.test(content)) hasBloc = true;
    if (/package:provider|ChangeNotifierProvider|package:get\//.test(content)) hasProviderLegacy = true;
    if (/extends\s+StatefulWidget\b/.test(content)) hasStateful = true;

    inventory.push({
      path: cleanPath,
      layer,
      feature,
      lineCount: lines.length,
      importsFlutterMaterial: importsMaterial,
    });

    if ((layer === 'domain' || layer === 'data') && importsMaterial) {
      findings.push({
        id: `lib-layer-leak-${cleanPath}`,
        ruleId: 'clean_arch_domain_no_flutter_ui',
        severity: 'error',
        category: 'Architecture',
        line: 1,
        title: `UI Framework imported inside ${layer} layer (${cleanPath})`,
        explanation: `Importing package:flutter/material.dart inside ${layer}/ couples pure business logic or data models to the UI toolkit and breaks pure Dart unit testing.`,
        suggestion: 'Move UI widgets to presentation/ and expose pure Dart entities/repositories.',
        canAutoFix: false,
      });
    }

    if (layer === 'unknown' && cleanPath !== 'lib/app.dart' && !cleanPath.endsWith('.g.dart') && !cleanPath.endsWith('.freezed.dart')) {
      findings.push({
        id: `lib-orphan-${cleanPath}`,
        ruleId: 'lib_structure_unlayered_file',
        severity: 'info',
        category: 'Architecture',
        line: 1,
        title: `Unclassified file placement (${cleanPath})`,
        explanation: 'File sits outside standard feature-first (lib/features/<name>/<layer>) or layer-first directories.',
        suggestion: 'Place into lib/features/<feature>/presentation|domain|data or lib/core/.',
        canAutoFix: false,
      });
    }

    if (lines.length > 350) {
      findings.push({
        id: `lib-oversized-${cleanPath}`,
        ruleId: 'avoid_oversized_dart_file',
        severity: 'warning',
        category: 'Architecture',
        line: 1,
        title: `Oversized Dart module (${cleanPath}: ${lines.length} lines)`,
        explanation: 'Large monolithic files trigger deep widget rebuilds and obscure ownership across layers.',
        suggestion: 'Decompose private helper widgets into small const StatelessWidget classes in separate files.',
        canAutoFix: false,
      });
    }
  }

  let architectureStyle: ArchitectureLayout = 'Empty / Uninitialized';
  if (inventory.length > 0) {
    if (featuresSet.size > 0) {
      architectureStyle = 'Feature-First Clean Architecture';
    } else if (layersSet.has('domain') || layersSet.has('data') || layersSet.has('bloc') || layersSet.has('providers')) {
      architectureStyle = 'Layer-First Architecture';
    } else {
      architectureStyle = 'Flat / Modular';
    }
  }

  const activeEngines = [hasRiverpod, hasBloc, hasProviderLegacy].filter(Boolean).length;
  let detectedStateManagement: LibTreeScanReport['detectedStateManagement'] = 'StatefulWidget Local';
  if (activeEngines > 1) {
    detectedStateManagement = 'Mixed';
  } else if (hasRiverpod) {
    detectedStateManagement = 'Riverpod';
  } else if (hasBloc) {
    detectedStateManagement = 'BLoC / Cubit';
  } else if (hasProviderLegacy) {
    detectedStateManagement = 'Provider / Legacy';
  } else if (!hasStateful) {
    detectedStateManagement = 'StatefulWidget Local';
  }

  return {
    architectureStyle,
    totalDartFiles: inventory.length,
    features: Array.from(featuresSet).sort(),
    layersPresent: Array.from(layersSet).sort(),
    detectedStateManagement,
    inventory,
    findings,
  };
}

function parseSemverTuple(constraint: string): { major: number; minor: number; patch: number } | null {
  const match = constraint.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] ?? 0),
  };
}

export function auditPubspecOutdatedAndConflicts(yamlSource: string): PubspecProjectAudit {
  const lines = yamlSource.split('\n');
  let packageName = 'flutter_app';
  let version = '0.0.0';
  let sdkConstraint = 'unspecified';
  const dependencies: Record<string, string> = {};
  const devDependencies: Record<string, string> = {};
  const packageLines = new Map<string, number>();

  let section: 'root' | 'environment' | 'dependencies' | 'dev_dependencies' | 'other' = 'root';

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const withoutComment = rawLine.replace(/#.*$/, '');
    if (!withoutComment.trim()) return;

    const indent = withoutComment.length - withoutComment.trimStart().length;
    const trimmed = withoutComment.trim();

    if (indent === 0) {
      if (trimmed.startsWith('name:')) {
        packageName = trimmed.slice(5).trim().replace(/^['"]|['"]$/g, '');
        section = 'root';
      } else if (trimmed.startsWith('version:')) {
        version = trimmed.slice(8).trim().replace(/^['"]|['"]$/g, '');
        section = 'root';
      } else if (trimmed === 'environment:') {
        section = 'environment';
      } else if (trimmed === 'dependencies:') {
        section = 'dependencies';
      } else if (trimmed === 'dev_dependencies:') {
        section = 'dev_dependencies';
      } else if (/^[a-zA-Z0-9_]+:/.test(trimmed)) {
        section = 'other';
      }
      return;
    }

    if (section === 'environment' && indent >= 2 && trimmed.startsWith('sdk:')) {
      sdkConstraint = trimmed.slice(4).trim().replace(/^['"]|['"]$/g, '');
      return;
    }

    if ((section === 'dependencies' || section === 'dev_dependencies') && indent === 2) {
      const kv = trimmed.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
      if (!kv) return;
      const pkg = kv[1];
      const rawConstraint = kv[2].trim().replace(/^['"]|['"]$/g, '') || 'complex';
      packageLines.set(pkg, lineNum);
      if (section === 'dependencies') {
        dependencies[pkg] = rawConstraint;
      } else {
        devDependencies[pkg] = rawConstraint;
      }
    }
  });

  const allPackages: Record<string, string> = { ...dependencies, ...devDependencies };
  const outdatedPackages: OutdatedPackageEntry[] = [];
  const conflictingPackages: ConflictingPackageEntry[] = [];
  const findings: FlutterDiagnostic[] = [];

  // 1. Check Dart 3.5+ SDK constraint
  const sdkTuple = parseSemverTuple(sdkConstraint);
  if (
    sdkConstraint === 'unspecified' ||
    !sdkTuple ||
    sdkTuple.major < 3 ||
    (sdkTuple.major === 3 && sdkTuple.minor < 5)
  ) {
    findings.push({
      id: 'pubspec-sdk-outdated',
      ruleId: 'pubspec_require_modern_dart3_sdk',
      severity: 'warning',
      category: 'Dependencies',
      line: 1,
      title: `Dart SDK constraint "${sdkConstraint}" is below recommended 3.5.0`,
      explanation:
        'Dart 3.5+ unlocks modern null-safety promotions, sealed pattern improvements, and latest Riverpod/BLoC codegen compatibility.',
      suggestion: 'Upgrade environment.sdk to `">=3.5.0 <4.0.0"` or `"^3.5.0"`.',
      canAutoFix: false,
    });
  }

  // 2. Check outdated packages & unpinned constraints
  for (const [pkg, constraint] of Object.entries(allPackages)) {
    const lineNum = packageLines.get(pkg) ?? 1;

    if (constraint === 'any') {
      findings.push({
        id: `pub-any-${pkg}`,
        ruleId: 'pubspec_avoid_any_constraint',
        severity: 'error',
        category: 'Dependencies',
        line: lineNum,
        title: `Unpinned "any" version constraint on "${pkg}"`,
        explanation: 'Allows breaking major upgrades during pub get and breaks reproducible release builds.',
        suggestion: `Pin "${pkg}" to a caret semantic range.`,
        canAutoFix: false,
      });
      continue;
    }

    const baseline = MODERN_PACKAGE_BASELINES[pkg];
    const parsed = parseSemverTuple(constraint);
    if (baseline && parsed) {
      const isOutdated =
        parsed.major < baseline.minMajor ||
        (parsed.major === baseline.minMajor && parsed.minor < baseline.minMinor);
      if (isOutdated) {
        outdatedPackages.push({
          name: pkg,
          declaredConstraint: constraint,
          minimumRecommended: `^${baseline.minMajor}.${baseline.minMinor}.0`,
          latestBaseline: baseline.latest,
          line: lineNum,
          reason: baseline.reason,
        });
        findings.push({
          id: `pub-outdated-${pkg}`,
          ruleId: 'pubspec_outdated_package',
          severity: parsed.major < baseline.minMajor ? 'error' : 'warning',
          category: 'Dependencies',
          line: lineNum,
          title: `Outdated package "${pkg}: ${constraint}" (upgrade to ${baseline.latest})`,
          explanation: baseline.reason,
          suggestion: `Update ${pkg} constraint to ${baseline.latest} and run \`flutter pub upgrade --major-versions ${pkg}\`.`,
          canAutoFix: false,
        });
      }
    }
  }

  // 3. Check conflicting / redundant packages
  const hasRiverpod = Boolean(dependencies.flutter_riverpod || dependencies.hooks_riverpod);
  const hasBloc = Boolean(dependencies.flutter_bloc);
  const hasProvider = Boolean(dependencies.provider);
  const hasGet = Boolean(dependencies.get);

  const competingSm = [
    hasRiverpod ? 'flutter_riverpod' : null,
    hasBloc ? 'flutter_bloc' : null,
    hasProvider ? 'provider' : null,
    hasGet ? 'get' : null,
  ].filter((x): x is string => Boolean(x));

  if (competingSm.length > 1) {
    conflictingPackages.push({
      packages: competingSm,
      severity: 'error',
      title: `Competing state management frameworks (${competingSm.join(' + ')})`,
      explanation:
        'Mixing multiple global state systems fragments dependency injection, duplicates widget tree rebuild scopes, and increases app binary size.',
      recommendation: 'Standardize on a single state layer (either Riverpod or BLoC) across all feature modules.',
    });
    findings.push({
      id: 'pub-conflict-state-mgmt',
      ruleId: 'pubspec_conflicting_state_management',
      severity: 'error',
      category: 'Architecture',
      line: packageLines.get(competingSm[0]) ?? 1,
      title: `Conflicting state engines declared: ${competingSm.join(', ')}`,
      explanation: 'Simultaneous Riverpod/BLoC/Provider/GetX dependencies cause competing ProviderScope / MultiBlocProvider trees.',
      suggestion: 'Migrate all features into one canonical state engine.',
      canAutoFix: false,
    });
  }

  if (dependencies.riverpod_annotation && dependencies.flutter_riverpod) {
    const annVer = parseSemverTuple(dependencies.riverpod_annotation);
    const rivVer = parseSemverTuple(dependencies.flutter_riverpod);
    if (annVer && rivVer && annVer.major !== rivVer.major) {
      conflictingPackages.push({
        packages: ['flutter_riverpod', 'riverpod_annotation'],
        severity: 'error',
        title: 'Major version mismatch between flutter_riverpod and riverpod_annotation',
        explanation: 'riverpod_annotation major version must align with flutter_riverpod to avoid generated code compile errors.',
        recommendation: 'Align both packages to ^2.6.1.',
      });
    }
  }

  if ((dependencies.riverpod_annotation || dependencies.freezed_annotation) && !devDependencies.build_runner) {
    const triggerPkg = dependencies.riverpod_annotation ? 'riverpod_annotation' : 'freezed_annotation';
    conflictingPackages.push({
      packages: [triggerPkg, 'build_runner (missing)'],
      severity: 'warning',
      title: `${triggerPkg} declared without build_runner in dev_dependencies`,
      explanation: 'Code generation annotations fail to emit .g.dart / .freezed.dart parts without build_runner.',
      recommendation: 'Add `build_runner: ^2.4.14` under dev_dependencies.',
    });
  }

  if (devDependencies.flutter_lints && devDependencies.very_good_analysis) {
    conflictingPackages.push({
      packages: ['flutter_lints', 'very_good_analysis'],
      severity: 'warning',
      title: 'Redundant lint packages (flutter_lints + very_good_analysis)',
      explanation: 'Including both presets causes overlapping or contradictory analysis_options.yaml includes.',
      recommendation: 'Keep very_good_analysis for stricter production enforcement and remove flutter_lints.',
    });
  }

  if (dependencies.http && dependencies.dio) {
    conflictingPackages.push({
      packages: ['http', 'dio'],
      severity: 'warning',
      title: 'Duplicate HTTP client stacks (http + dio)',
      explanation: 'Splitting API calls across package:http and Dio fragments interceptors, auth refresh tokens, and retry policies.',
      recommendation: 'Consolidate networking on Dio with a centralized interceptor pipeline.',
    });
  }

  if (!devDependencies.very_good_analysis && !devDependencies.flutter_lints) {
    findings.push({
      id: 'pub-missing-lints',
      ruleId: 'pubspec_missing_strict_lints',
      severity: 'warning',
      category: 'Dependencies',
      line: 1,
      title: 'Missing strict Dart/Flutter lint package',
      explanation: 'Without very_good_analysis or flutter_lints, dynamic leaks and missing const optimizations go uncaught.',
      suggestion: 'Add `very_good_analysis: ^7.0.0` under dev_dependencies.',
      canAutoFix: false,
    });
  }

  const penalty =
    findings.filter((f) => f.severity === 'error').length * 16 +
    findings.filter((f) => f.severity === 'warning').length * 8 +
    conflictingPackages.length * 10;

  return {
    packageName,
    version,
    sdkConstraint,
    dependencyCount: Object.keys(dependencies).length,
    devDependencyCount: Object.keys(devDependencies).length,
    dependencies,
    devDependencies,
    outdatedPackages,
    conflictingPackages,
    findings,
    healthScore: Math.max(0, Math.min(100, 100 - penalty)),
  };
}

export function checkBlocAndRiverpodCompliance(
  files: Record<string, string>,
  requestedPattern: 'bloc' | 'riverpod' | 'auto' = 'auto'
): ArchitectureComplianceReport {
  const combinedSource = Object.values(files).join('\n');
  const hasBlocSignals = /flutter_bloc|extends\s+(?:Bloc|Cubit)<|BlocBuilder|BlocProvider/.test(combinedSource);
  const hasRiverpodSignals = /flutter_riverpod|riverpod_annotation|@riverpod|ConsumerWidget|AsyncNotifier/.test(
    combinedSource
  );

  let detectedPattern: ArchitectureComplianceReport['detectedPattern'] = 'none';
  if (hasBlocSignals && hasRiverpodSignals) detectedPattern = 'mixed';
  else if (hasBlocSignals) detectedPattern = 'bloc';
  else if (hasRiverpodSignals) detectedPattern = 'riverpod';

  const targetPattern: 'bloc' | 'riverpod' =
    requestedPattern === 'auto'
      ? detectedPattern === 'bloc'
        ? 'bloc'
        : 'riverpod'
      : requestedPattern;

  const violations: Array<FlutterDiagnostic & { filePath: string }> = [];
  const strengths: string[] = [];
  let totalChecks = 0;
  let passedChecks = 0;

  for (const [rawPath, source] of Object.entries(files)) {
    const filePath = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!filePath.endsWith('.dart')) continue;

    if (targetPattern === 'bloc') {
      const isBlocOrCubit = /class\s+\w+\s+extends\s+(?:Bloc|Cubit)</.test(source);
      if (isBlocOrCubit) {
        // 1. No Flutter Material / BuildContext inside Bloc
        totalChecks++;
        if (
          /import\s+['"]package:flutter\/material\.dart['"]/.test(source) ||
          /\bBuildContext\b/.test(source)
        ) {
          violations.push({
            filePath,
            id: `bloc-ui-${filePath}`,
            ruleId: 'bloc_no_ui_or_build_context',
            severity: 'error',
            category: 'Architecture',
            line: 1,
            title: 'BLoC/Cubit imports Flutter Material or references BuildContext',
            explanation: 'Business Logic Components must remain decoupled from Flutter widgets and navigation contexts.',
            suggestion: 'Emit state transitions or navigation effect states; consume them via BlocListener in the UI layer.',
            canAutoFix: false,
          });
        } else {
          passedChecks++;
          strengths.push(`${filePath}: Cleanly decoupled from BuildContext and Material UI`);
        }

        // 2. Event concurrency transformer check for Bloc
        if (/extends\s+Bloc</.test(source)) {
          totalChecks++;
          if (/transformer\s*:/.test(source) || /bloc_concurrency/.test(source)) {
            passedChecks++;
            strengths.push(`${filePath}: Configures bloc_concurrency event transformer`);
          } else {
            violations.push({
              filePath,
              id: `bloc-concurrency-${filePath}`,
              ruleId: 'bloc_specify_concurrency_transformer',
              severity: 'warning',
              category: 'State Management',
              line: 1,
              title: 'Bloc on<Event> handler missing bloc_concurrency transformer',
              explanation: 'Without droppable()/restartable(), rapid taps trigger concurrent race conditions.',
              suggestion: 'Add `transformer: droppable()` or `restartable()` from package:bloc_concurrency.',
              canAutoFix: false,
            });
          }
        }

        // 3. StreamSubscription closed in close()
        if (/\bStreamSubscription\b/.test(source)) {
          totalChecks++;
          if (/Future<void>\s+close\s*\(\)/.test(source) && /\.cancel\s*\(/.test(source)) {
            passedChecks++;
          } else {
            violations.push({
              filePath,
              id: `bloc-close-${filePath}`,
              ruleId: 'bloc_cancel_subscriptions_in_close',
              severity: 'error',
              category: 'Memory Leak',
              line: 1,
              title: 'StreamSubscription in BLoC/Cubit not cancelled in close()',
              explanation: 'Subscriptions held by a BLoC outlive widget disposal unless cancelled in @override Future<void> close().',
              suggestion: 'Override `close()` and await `_subscription?.cancel();` before `super.close()`.',
              canAutoFix: false,
            });
          }
        }
      }

      // 4. Immutable/sealed BLoC states & events
      if (/class\s+\w+(?:State|Event)\b/.test(source)) {
        totalChecks++;
        if (/@immutable|@freezed|sealed\s+class\b|extends\s+Equatable/.test(source)) {
          passedChecks++;
        } else {
          violations.push({
            filePath,
            id: `bloc-immut-${filePath}`,
            ruleId: 'bloc_immutable_sealed_states',
            severity: 'warning',
            category: 'State Management',
            line: 1,
            title: 'BLoC Event/State class missing @immutable, Equatable, or Dart 3 sealed',
            explanation: 'Mutable or non-Equatable states prevent BlocBuilder from deduplicating identical state emissions.',
            suggestion: 'Use Dart 3 `sealed class` with `@immutable` / `@freezed` or `Equatable`.',
            canAutoFix: false,
          });
        }
      }
    } else {
      // Riverpod compliance
      const isProviderFile =
        /@riverpod|extends\s+_\$|AsyncNotifier|NotifierProvider|StateNotifier|ChangeNotifierProvider|ConsumerWidget/.test(
          source
        );

      if (isProviderFile) {
        // 1. Legacy StateNotifier / ChangeNotifier / StateProvider check
        totalChecks++;
        if (/\b(?:StateNotifierProvider|ChangeNotifierProvider|StateProvider)\b/.test(source)) {
          violations.push({
            filePath,
            id: `riv-legacy-${filePath}`,
            ruleId: 'riverpod_avoid_legacy_providers',
            severity: 'warning',
            category: 'State Management',
            line: 1,
            title: 'Legacy Riverpod v1 provider (StateProvider/StateNotifier/ChangeNotifier)',
            explanation: 'Riverpod 2.6+ standardizes on @riverpod AsyncNotifier / Notifier for compile-safe lifecycle disposal and async error guards.',
            suggestion: 'Migrate to `@riverpod class MyController extends _$MyController`.',
            canAutoFix: false,
          });
        } else {
          passedChecks++;
          strengths.push(`${filePath}: Uses modern Riverpod 2.x Notifier/ConsumerWidget APIs`);
        }

        // 2. Callback ref.watch misuse
        totalChecks++;
        if (/on(?:Pressed|Tap|Changed|Submitted)\s*:[^\n]*ref\.watch\s*\(/.test(source)) {
          violations.push({
            filePath,
            id: `riv-watch-cb-${filePath}`,
            ruleId: 'riverpod_no_watch_in_callbacks',
            severity: 'error',
            category: 'State Management',
            line: 1,
            title: 'ref.watch() invoked inside imperative callback',
            explanation: 'Watching providers inside onPressed/onTap triggers provider subscription assertions.',
            suggestion: 'Use `ref.read(...)` inside callbacks and reserve `ref.watch(...)` for build().',
            canAutoFix: true,
          });
        } else {
          passedChecks++;
        }

        // 3. Disposable resource cleanup via ref.onDispose
        if (/CancelToken|Timer\b|StreamSubscription|TextEditingController/.test(source) && /@riverpod|extends\s+_\$/.test(source)) {
          totalChecks++;
          if (/ref\.onDispose\s*\(/.test(source)) {
            passedChecks++;
            strengths.push(`${filePath}: Cleans up resources with ref.onDispose()`);
          } else {
            violations.push({
              filePath,
              id: `riv-dispose-${filePath}`,
              ruleId: 'riverpod_require_on_dispose',
              severity: 'error',
              category: 'Memory Leak',
              line: 1,
              title: 'Resource allocated in Riverpod notifier without ref.onDispose()',
              explanation: 'AutoDispose providers recreate when invalidated; uncancelled CancelTokens or timers leak across rebuilds.',
              suggestion: 'Register `ref.onDispose(resource.cancel)` immediately after allocation.',
              canAutoFix: false,
            });
          }
        }

        // 4. AsyncNotifier mutation should use AsyncValue.guard
        if (/extends\s+_\$/.test(source) && /state\s*=\s*const\s+AsyncLoading/.test(source)) {
          totalChecks++;
          if (/AsyncValue\.guard\s*\(/.test(source)) {
            passedChecks++;
            strengths.push(`${filePath}: Guards async mutations with AsyncValue.guard()`);
          } else {
            violations.push({
              filePath,
              id: `riv-guard-${filePath}`,
              ruleId: 'riverpod_use_async_value_guard',
              severity: 'warning',
              category: 'State Management',
              line: 1,
              title: 'AsyncLoading mutation lacks AsyncValue.guard()',
              explanation: 'Manual try/catch around state assignments risks leaving providers stuck in AsyncLoading on thrown Errors.',
              suggestion: 'Wrap async mutation in `state = await AsyncValue.guard(() => ...);`.',
              canAutoFix: false,
            });
          }
        }
      }
    }
  }

  if (totalChecks === 0) {
    totalChecks = 1;
    passedChecks = detectedPattern === 'none' ? 0 : 1;
    if (detectedPattern === 'none') {
      violations.push({
        filePath: 'lib/main.dart',
        id: 'arch-no-state-layer',
        ruleId: 'architecture_missing_state_layer',
        severity: 'warning',
        category: 'Architecture',
        line: 1,
        title: `No ${targetPattern.toUpperCase()} state management modules found in project files`,
        explanation: 'Business state appears coupled to local StatefulWidgets or is missing.',
        suggestion: `Generate a feature module using MOMKEN (${targetPattern}) to separate UI from domain state.`,
        canAutoFix: false,
      });
    }
  }

  const complianceScore = Math.max(0, Math.min(100, Math.round((passedChecks / totalChecks) * 100)));

  return {
    targetPattern,
    detectedPattern,
    complianceScore,
    passedChecks,
    totalChecks,
    violations,
    strengths: Array.from(new Set(strengths)),
  };
}

export function analyzeFlutterProject(
  files: Record<string, string>,
  pubspecYaml: string,
  pattern: 'bloc' | 'riverpod' | 'auto' = 'auto'
): FullProjectAnalysisReport {
  const libScan = scanFlutterLibTree(files);
  const pubspecAudit = auditPubspecOutdatedAndConflicts(pubspecYaml);
  const architectureCompliance = checkBlocAndRiverpodCompliance(files, pattern);

  const libPenalty = libScan.findings.filter((f) => f.severity === 'error').length * 15;
  const libScore = Math.max(0, 100 - libPenalty - libScan.findings.length * 4);
  const overallScore = Math.round(
    (libScore * 0.3 + pubspecAudit.healthScore * 0.35 + architectureCompliance.complianceScore * 0.35)
  );

  return {
    libScan,
    pubspecAudit,
    architectureCompliance,
    overallScore,
  };
}

export interface PubspecUpgradeCandidate {
  name: string;
  section: 'dependencies' | 'dev_dependencies';
  declaredConstraint: string;
  recommendedConstraint: string;
  isOutdated: boolean;
  isMajorUpgrade: boolean;
  isPinnedAny: boolean;
  line: number;
  breakingChanges: string[];
  migrationNotes: string;
}

export interface PubspecUpgradeReport {
  packageCount: number;
  upToDateCount: number;
  safeUpgradeCount: number;
  majorUpgradeCount: number;
  candidates: PubspecUpgradeCandidate[];
}

const UPGRADE_BREAKING_GUIDANCE: Record<
  string,
  { breakingChanges: string[]; migrationNotes: string }
> = {
  flutter_riverpod: {
    breakingChanges: [
      'v2.6+ deprecates legacy StateProvider/StateNotifier patterns in favor of @riverpod Notifier/AsyncNotifier.',
      'AutoDispose providers require ref.onDispose() for Dio CancelTokens and StreamControllers.',
    ],
    migrationNotes: 'Run `dart run custom_lint` and migrate legacy StateProvider references.',
  },
  riverpod_annotation: {
    breakingChanges: [
      'Must match flutter_riverpod major version; re-run build_runner after bumping.',
    ],
    migrationNotes: 'Execute `dart run build_runner build --delete-conflicting-outputs`.',
  },
  flutter_bloc: {
    breakingChanges: [
      'v9.0 removes BlocOverrides (use Bloc.observer =) and requires Dart 3 strict Event/Emitter typing.',
      'BlocProvider.value & RepositoryProvider semantics enforce explicit generics.',
    ],
    migrationNotes: 'Replace BlocOverrides.runZoned with Bloc.observer = AppBlocObserver().',
  },
  go_router: {
    breakingChanges: [
      'v14+ migrates GoRouterState.location -> state.uri.toString() and updates StatefulShellRoute restoration.',
    ],
    migrationNotes: 'Search project for `.location` on GoRouterState and replace with `.uri`.',
  },
  dio: {
    breakingChanges: [
      'v5.0+ renames DioError -> DioException and removes FormData.fromMap legacy options.',
    ],
    migrationNotes: 'Rename catch (DioError e) blocks to on DioException catch (e).',
  },
  freezed_annotation: {
    breakingChanges: [
      'v3.0 aligns with Dart 3 sealed/abstract class syntax; classes now require `abstract` or `sealed` keyword.',
    ],
    migrationNotes: 'Prefix @freezed classes with `abstract class` or `sealed class` before running build_runner.',
  },
  drift: {
    breakingChanges: [
      'v2.20+ shifts web workers to drift_wasm and deprecates legacy Value.absent() signatures in some tables.',
    ],
    migrationNotes: 'Rebuild `.g.dart` DAOs with build_runner after upgrading.',
  },
  flutter_secure_storage: {
    breakingChanges: [
      'v9+ defaults AndroidOptions(encryptedSharedPreferences: true); test existing key migration on upgrade.',
    ],
    migrationNotes: 'Set resetOnError: true inside AndroidOptions for smooth keystore recovery.',
  },
  intl: {
    breakingChanges: [
      'v0.20+ tracks Flutter 3.29 flutter_localizations pin; run `flutter pub upgrade` alongside SDK bump.',
    ],
    migrationNotes: 'If using flutter_localizations from SDK, use `intl: any` or match SDK pin (`^0.20.2`).',
  },
  very_good_analysis: {
    breakingChanges: [
      'v7.0 enables stricter Dart 3.5+ rules (unawaited_futures, discarded_futures, specify_nonobvious_property_types).',
    ],
    migrationNotes: 'Run `flutter analyze` after upgrading and resolve new strict lint diagnostics.',
  },
  flutter_lints: {
    breakingChanges: [
      'v5.0 enforces use_super_parameters and strict Flutter 3.24+ widget deprecations.',
    ],
    migrationNotes: 'Run `dart fix --apply` to automatically modernize super.key constructors.',
  },
};

export function analyzePubspecUpgrades(yamlSource: string): PubspecUpgradeReport {
  const audit = auditPubspecOutdatedAndConflicts(yamlSource);
  const lines = yamlSource.split('\n');
  const lineIndexMap = new Map<string, number>();
  lines.forEach((line, idx) => {
    const m = line.match(/^\s{2}([a-zA-Z0-9_]+)\s*:/);
    if (m?.[1]) lineIndexMap.set(m[1], idx + 1);
  });

  const candidates: PubspecUpgradeCandidate[] = [];
  const entries: Array<{ name: string; constraint: string; section: 'dependencies' | 'dev_dependencies' }> = [
    ...Object.entries(audit.dependencies).map(([name, constraint]) => ({
      name,
      constraint,
      section: 'dependencies' as const,
    })),
    ...Object.entries(audit.devDependencies).map(([name, constraint]) => ({
      name,
      constraint,
      section: 'dev_dependencies' as const,
    })),
  ];

  for (const item of entries) {
    if (item.name === 'flutter' || item.name === 'flutter_test' || item.name === 'flutter_localizations') {
      continue;
    }
    const baseline = MODERN_PACKAGE_BASELINES[item.name];
    if (!baseline) continue;

    const declaredTuple = parseSemverTuple(item.constraint);
    const latestTuple = parseSemverTuple(baseline.latest);
    const isPinnedAny = item.constraint === 'any';

    let isOutdated = isPinnedAny;
    let isMajorUpgrade = isPinnedAny;

    if (declaredTuple && latestTuple) {
      if (declaredTuple.major < latestTuple.major) {
        isOutdated = true;
        isMajorUpgrade = true;
      } else if (
        declaredTuple.major === latestTuple.major &&
        declaredTuple.minor < latestTuple.minor
      ) {
        isOutdated = true;
      } else if (
        declaredTuple.major === latestTuple.major &&
        declaredTuple.minor === latestTuple.minor &&
        declaredTuple.patch < latestTuple.patch
      ) {
        isOutdated = true;
      }
    }

    const guidance = UPGRADE_BREAKING_GUIDANCE[item.name];
    candidates.push({
      name: item.name,
      section: item.section,
      declaredConstraint: item.constraint,
      recommendedConstraint: baseline.latest,
      isOutdated,
      isMajorUpgrade,
      isPinnedAny,
      line: lineIndexMap.get(item.name) ?? 1,
      breakingChanges: isMajorUpgrade ? (guidance?.breakingChanges ?? [baseline.reason]) : [],
      migrationNotes: guidance?.migrationNotes ?? baseline.reason,
    });
  }

  candidates.sort((a, b) => {
    if (a.isMajorUpgrade !== b.isMajorUpgrade) return a.isMajorUpgrade ? -1 : 1;
    if (a.isOutdated !== b.isOutdated) return a.isOutdated ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const outdated = candidates.filter((c) => c.isOutdated);
  const majorUpgradeCount = outdated.filter((c) => c.isMajorUpgrade).length;
  const safeUpgradeCount = outdated.length - majorUpgradeCount;
  const upToDateCount = candidates.length - outdated.length;

  return {
    packageCount: candidates.length,
    upToDateCount,
    safeUpgradeCount,
    majorUpgradeCount,
    candidates,
  };
}

export function applyPubspecUpgrades(
  yamlSource: string,
  upgrades: Array<{ name: string; version: string }>
): { pubspecYaml: string; upgradedCount: number } {
  const lines = yamlSource.split('\n');
  let upgradedCount = 0;

  for (const up of upgrades) {
    const cleanName = up.name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!cleanName) continue;
    const cleanConstraint = up.version.trim().startsWith('^')
      ? up.version.trim()
      : `^${up.version.trim()}`;

    const regex = new RegExp(`^(\\s{2})${cleanName}\\s*:\\s*(.*)$`);
    for (let i = 0; i < lines.length; i += 1) {
      const m = lines[i].match(regex);
      if (m) {
        const nextLine = `${m[1]}${cleanName}: ${cleanConstraint}`;
        if (lines[i] !== nextLine) {
          lines[i] = nextLine;
          upgradedCount += 1;
        }
        break;
      }
    }
  }

  return {
    pubspecYaml: lines.join('\n'),
    upgradedCount,
  };
}
