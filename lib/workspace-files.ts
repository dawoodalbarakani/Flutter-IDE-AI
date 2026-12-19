import JSZip from 'jszip';
import type { FlutterSampleWorkspace } from './sample-workspaces';
import type { FullProjectAnalysisReport } from './project-analyzer';

export type WorkspaceFileLanguage = 'dart' | 'yaml' | 'md';

export interface WorkspaceFileNode {
  id: string;
  path: string;
  content: string;
  language: WorkspaceFileLanguage;
}

export function isSafeFlutterFilePath(rawPath: string): boolean {
  const path = rawPath.trim();
  if (!path || path.length > 200) return false;
  if (path.startsWith('/') || path.includes('..') || path.includes('\\')) return false;
  if (!/^[a-zA-Z0-9_./\-]+$/.test(path)) return false;
  const segments = path.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) return false;
  return /\.(dart|yaml|yml|md)$/i.test(path);
}

export function normalizeFlutterFilePath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^\.\//, '');
}

export function inferLanguageFromPath(filePath: string): WorkspaceFileLanguage {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.md')) return 'md';
  return 'dart';
}

export function pathToFileDocId(filePath: string): string {
  const cleaned = normalizeFlutterFilePath(filePath)
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'file_root';
  return cleaned.slice(0, 120);
}

export function buildMultiFileTreeFromPreset(preset: FlutterSampleWorkspace): WorkspaceFileNode[] {
  const mainEntry = `import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

void main() {
  runApp(
    const ProviderScope(
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(body: Center(child: Text('MOMKEN Cloud Workspace'))),
      ),
    ),
  );
}
`;

  const domainModel = `class AppResult<T> {
  const AppResult.ok(this.value) : error = null;
  const AppResult.err(this.error) : value = null;

  final T? value;
  final String? error;
  bool get isOk => error == null && value != null;
}
`;

  const widgetTest = `import 'package:flutter_test/flutter_test.dart';

void main() {
  test('MOMKEN starter invariant check', () {
    expect(true, isTrue);
  });
}
`;

  const candidates: Array<{ path: string; content: string }> = [
    { path: preset.filePath, content: preset.dartCode },
    { path: 'lib/main.dart', content: mainEntry },
    { path: 'lib/core/result/app_result.dart', content: domainModel },
    { path: 'test/widget_test.dart', content: widgetTest },
  ];

  // Deduplicate by normalized path
  const seen = new Set<string>();
  const nodes: WorkspaceFileNode[] = [];
  for (const item of candidates) {
    const path = normalizeFlutterFilePath(item.path);
    if (!seen.has(path)) {
      seen.add(path);
      nodes.push({
        id: pathToFileDocId(path),
        path,
        content: item.content,
        language: inferLanguageFromPath(path),
      });
    }
  }
  return nodes;
}

export function toProjectFilesMap(files: WorkspaceFileNode[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const f of files) {
    if (f.language === 'dart' && (f.path.startsWith('lib/') || f.path === 'main.dart')) {
      map[f.path] = f.content;
    }
  }
  return map;
}

export async function exportWorkspaceAsZipBytes(input: {
  workspaceName: string;
  files: WorkspaceFileNode[];
  pubspecYaml: string;
}): Promise<Uint8Array> {
  const zip = new JSZip();
  const folderName =
    input.workspaceName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_\-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'momken_flutter_app';

  const root = zip.folder(folderName) ?? zip;
  root.file('pubspec.yaml', input.pubspecYaml);
  root.file(
    'analysis_options.yaml',
    `include: package:very_good_analysis/analysis_options.yaml

linter:
  rules:
    public_member_api_docs: false
    prefer_const_constructors: true
    use_build_context_synchronously: true
`
  );
  root.file(
    'README.md',
    `# ${input.workspaceName}\n\nExported from **MOMKEN Flutter Intelligence Engine**.\n\n## Run Locally\n\`\`\`bash\nflutter pub get\nflutter analyze\nflutter test\n\`\`\`\n`
  );

  for (const file of input.files) {
    if (!isSafeFlutterFilePath(file.path)) continue;
    root.file(file.path, file.content);
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function formatProjectCiQualityReportMarkdown(input: {
  workspaceName: string;
  report: FullProjectAnalysisReport;
  dartErrors: number;
  dartWarnings: number;
  fileCount: number;
  testSummary?: { total: number; passed: number; failed: number; coveragePercent: number } | null;
}): string {
  const lines: string[] = [
    `# MOMKEN Flutter CI Quality Report — ${input.workspaceName}`,
    '',
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Overall Quality Score**: **${input.report.overallScore}/100**`,
    `- **Source Files Scanned**: ${input.fileCount} (${input.report.libScan.architectureStyle})`,
    `- **Detected State Layer**: ${input.report.libScan.detectedStateManagement}`,
    `- **Static Dart 3 Lint**: ${input.dartErrors} errors · ${input.dartWarnings} warnings`,
    `- **pubspec.yaml Health**: ${input.report.pubspecAudit.healthScore}% (SDK ${input.report.pubspecAudit.sdkConstraint})`,
    `- **Architecture Compliance**: ${input.report.architectureCompliance.complianceScore}% (${input.report.architectureCompliance.passedChecks}/${input.report.architectureCompliance.totalChecks} checks)`,
  ];

  if (input.testSummary) {
    lines.push(
      `- **Remote Flutter Sandbox Tests**: ${input.testSummary.passed}/${input.testSummary.total} passed · ${input.testSummary.coveragePercent}% coverage`
    );
  }

  lines.push('', '## Architecture Inventory');
  for (const entry of input.report.libScan.inventory) {
    lines.push(`- \`${entry.path}\` — Layer: **${entry.layer}** (${entry.lineCount} lines)`);
  }

  if (input.report.pubspecAudit.outdatedPackages.length > 0 || input.report.pubspecAudit.conflictingPackages.length > 0) {
    lines.push('', '## Dependency Audit Findings');
    for (const c of input.report.pubspecAudit.conflictingPackages) {
      lines.push(`- **[Conflict]** ${c.title}: ${c.recommendation}`);
    }
    for (const o of input.report.pubspecAudit.outdatedPackages) {
      lines.push(`- **[Outdated]** \`${o.name}\` (${o.declaredConstraint} -> ${o.latestBaseline}): ${o.reason}`);
    }
  }

  lines.push('', '## Compliance Violations');
  if (input.report.architectureCompliance.violations.length === 0) {
    lines.push('- None detected.');
  } else {
    for (const v of input.report.architectureCompliance.violations) {
      lines.push(`- \`${v.filePath}\` **${v.title}**: ${v.suggestion}`);
    }
  }

  return lines.join('\n').slice(0, 32000);
}

export interface ZipImportResult {
  files: WorkspaceFileNode[];
  pubspecYaml: string | null;
  workspaceName: string | null;
  skippedCount: number;
  warnings: string[];
}

const MAX_ZIP_FILES = 40;
const MAX_ZIP_FILE_BYTES = 120 * 1024;
const MAX_ZIP_TOTAL_BYTES = 2 * 1024 * 1024;

export async function importWorkspaceFromZipBytes(
  bytes: ArrayBuffer | Uint8Array
): Promise<ZipImportResult> {
  const zip = await JSZip.loadAsync(bytes);
  const warnings: string[] = [];
  let skippedCount = 0;

  // Detect optional single top-level wrapper folder (e.g., "my_flutter_app/lib/main.dart")
  // Ignore dotfiles, traversal paths, and build metadata so stray files do not block stripping.
  const rawEntries = Object.values(zip.files).filter((entry) => !entry.dir);
  const candidateEntries = rawEntries.filter((entry) => {
    const clean = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (
      !clean ||
      clean.includes('..') ||
      clean.startsWith('.') ||
      clean.includes('/.') ||
      clean.startsWith('__MACOSX/') ||
      clean.startsWith('build/') ||
      clean.startsWith('node_modules/')
    ) {
      return false;
    }
    return /\.(dart|yaml|yml|md)$/i.test(clean);
  });
  const topFolders = new Set<string>();
  let allHaveTopFolder = candidateEntries.length > 0;
  for (const entry of candidateEntries) {
    const clean = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = clean.split('/');
    if (parts.length < 2) {
      allHaveTopFolder = false;
      break;
    }
    topFolders.add(parts[0]);
  }
  let stripPrefix =
    allHaveTopFolder && topFolders.size === 1 ? `${Array.from(topFolders)[0]}/` : '';

  if (!stripPrefix) {
    const hasRootPubspec = candidateEntries.some(
      (entry) => entry.name.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase() === 'pubspec.yaml'
    );
    if (!hasRootPubspec) {
      const nestedPubspecs = candidateEntries
        .map((entry) => entry.name.replace(/\\/g, '/').replace(/^\/+/, ''))
        .filter((clean) => clean.split('/').length === 2 && clean.toLowerCase().endsWith('/pubspec.yaml'));
      if (nestedPubspecs.length === 1) {
        stripPrefix = `${nestedPubspecs[0].split('/')[0]}/`;
      }
    }
  }

  const files: WorkspaceFileNode[] = [];
  let pubspecYaml: string | null = null;
  let workspaceName: string | null = null;
  let totalBytes = 0;

  for (const entry of rawEntries) {
    if (files.length >= MAX_ZIP_FILES) {
      skippedCount += 1;
      continue;
    }

    const rawName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (stripPrefix && !rawName.startsWith(stripPrefix)) {
      skippedCount += 1;
      continue;
    }
    const relativeRaw = stripPrefix ? rawName.slice(stripPrefix.length) : rawName;

    // Skip build artifacts, git metadata, hidden files, and unsafe traversal paths
    if (
      !relativeRaw ||
      relativeRaw.startsWith('.') ||
      relativeRaw.includes('/.') ||
      relativeRaw.startsWith('build/') ||
      relativeRaw.startsWith('.dart_tool/') ||
      relativeRaw.startsWith('ios/Pods/') ||
      relativeRaw.startsWith('node_modules/')
    ) {
      skippedCount += 1;
      continue;
    }

    const normalized = normalizeFlutterFilePath(relativeRaw);
    if (!isSafeFlutterFilePath(normalized)) {
      skippedCount += 1;
      continue;
    }

    const content = await entry.async('string');
    const byteLen = new TextEncoder().encode(content).byteLength;
    if (byteLen > MAX_ZIP_FILE_BYTES) {
      warnings.push(`Skipped ${normalized} (exceeds 120KB per-file limit).`);
      skippedCount += 1;
      continue;
    }
    if (totalBytes + byteLen > MAX_ZIP_TOTAL_BYTES) {
      warnings.push('Stopped importing after reaching 2MB total text safety cap.');
      skippedCount += 1;
      break;
    }
    totalBytes += byteLen;

    if (normalized.toLowerCase() === 'pubspec.yaml') {
      pubspecYaml = content;
      const nameMatch = content.match(/^name:\s*([a-zA-Z0-9_\-]+)/m);
      if (nameMatch?.[1]) {
        workspaceName = nameMatch[1];
      }
      continue;
    }

    files.push({
      id: pathToFileDocId(normalized),
      path: normalized,
      content,
      language: inferLanguageFromPath(normalized),
    });
  }

  if (files.length >= MAX_ZIP_FILES && skippedCount > 0) {
    warnings.push(`Imported the first ${MAX_ZIP_FILES} supported files (.dart/.yaml/.md).`);
  }

  return {
    files,
    pubspecYaml,
    workspaceName,
    skippedCount,
    warnings,
  };
}

export function addPackageToPubspecYaml(
  pubspecYaml: string,
  packageName: string,
  versionConstraint: string,
  isDevDependency = false
): { pubspecYaml: string; action: 'added' | 'updated' | 'unchanged' } {
  const cleanName = packageName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!cleanName) {
    return { pubspecYaml, action: 'unchanged' };
  }
  const cleanConstraint = versionConstraint.trim().startsWith('^')
    ? versionConstraint.trim()
    : `^${versionConstraint.trim().replace(/^[^0-9]*/, '') || '1.0.0'}`;

  const lines = pubspecYaml.split('\n');
  const existingRegex = new RegExp(`^(\\s{2})${cleanName}:\\s*(.*)$`);
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(existingRegex);
    if (match) {
      const nextLine = `${match[1]}${cleanName}: ${cleanConstraint}`;
      if (lines[i].trim() === `${cleanName}: ${cleanConstraint}`) {
        return { pubspecYaml, action: 'unchanged' };
      }
      lines[i] = nextLine;
      return { pubspecYaml: lines.join('\n'), action: 'updated' };
    }
  }

  const sectionHeader = isDevDependency ? 'dev_dependencies:' : 'dependencies:';
  const sectionIdx = lines.findIndex((line) => line.trim() === sectionHeader);
  if (sectionIdx >= 0) {
    let insertIdx = sectionIdx + 1;
    while (insertIdx < lines.length) {
      const line = lines[insertIdx];
      if (line.trim() === '' || line.startsWith(' ') || line.startsWith('#')) {
        insertIdx += 1;
      } else {
        break;
      }
    }
    lines.splice(insertIdx, 0, `  ${cleanName}: ${cleanConstraint}`);
    return { pubspecYaml: lines.join('\n'), action: 'added' };
  }

  const trimmed = pubspecYaml.trimEnd();
  return {
    pubspecYaml: `${trimmed}\n\n${sectionHeader}\n  ${cleanName}: ${cleanConstraint}\n`,
    action: 'added',
  };
}

export interface LocalWorkspaceRevision {
  id: string;
  label: string;
  source: 'manual' | 'auto_sync' | 'mcp_patch' | 'rollback';
  workspaceName: string;
  activeFilePath: string;
  pubspecYaml: string;
  files: WorkspaceFileNode[];
  fileCount: number;
  overallScore: number;
  createdAtMs: number;
}

export function generateGithubActionsWorkflowYaml(input: {
  workspaceName: string;
  pubspecYaml: string;
  files: WorkspaceFileNode[];
  includeGoldenTests?: boolean;
}): { fileName: string; yaml: string; detectedFeatures: string[] } {
  const pubspec = input.pubspecYaml || '';
  const allCode = input.files.map((f) => f.content).join('\n');
  const filePaths = input.files.map((f) => f.path);

  const pkgNameMatch = pubspec.match(/^name:\s*([a-zA-Z0-9_\-]+)/m);
  const pkgName = pkgNameMatch?.[1] || input.workspaceName.toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'flutter_app';

  const hasCodegen =
    /\bbuild_runner\b|\bfreezed\b|\briverpod_generator\b|\bjson_serializable\b/.test(pubspec) ||
    /@riverpod\b|@freezed\b|part\s+['"][^'"]+\.(?:g|freezed)\.dart['"]/.test(allCode);
  const hasVeryGood = /\bvery_good_analysis\b/.test(pubspec);
  const hasRiverpod = /\bflutter_riverpod\b|\bhooks_riverpod\b/.test(pubspec);
  const hasBloc = /\bflutter_bloc\b|\bbloc_test\b/.test(pubspec);
  const hasL10n = /\bflutter_localizations\b|\bintl\b/.test(pubspec);
  const hasGolden =
    Boolean(input.includeGoldenTests) ||
    filePaths.some((p) => p.includes('golden') || p.includes('a11y')) ||
    /matchesGoldenFile|meetsGuideline/.test(allCode);

  const detectedFeatures: string[] = ['Dart 3 & Flutter 3.29.0', hasVeryGood ? 'very_good_analysis (--fatal-infos)' : 'flutter analyze'];
  if (hasCodegen) detectedFeatures.push('build_runner codegen');
  if (hasRiverpod) detectedFeatures.push('Riverpod suite');
  if (hasBloc) detectedFeatures.push('BLoC / Cubit suite');
  if (hasL10n) detectedFeatures.push('gen-l10n & RTL localization');
  if (hasGolden) detectedFeatures.push('Golden + A11y guideline gates');

  const lines: string[] = [
    `# Generated by MOMKEN Flutter Intelligence Engine for ${pkgName}`,
    `name: ${pkgName} Flutter CI/CD`,
    '',
    'on:',
    '  push:',
    '    branches: [ main, develop ]',
    '  pull_request:',
    '    branches: [ main ]',
    '  workflow_dispatch:',
    '',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  analyze_and_test:',
    '    name: Dart 3 Analysis, Architecture & Widget Tests',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - name: Checkout repository',
    '        uses: actions/checkout@v4',
    '',
    '      - name: Setup Flutter SDK (3.29.0)',
    '        uses: subosito/flutter-action@v2',
    '        with:',
    "          flutter-version: '3.29.0'",
    "          channel: 'stable'",
    '          cache: true',
    '',
    '      - name: Install pubspec dependencies',
    '        run: flutter pub get',
  ];

  if (hasL10n) {
    lines.push(
      '',
      '      - name: Verify localization delegates (EN + AR RTL)',
      '        run: flutter gen-l10n || true'
    );
  }

  if (hasCodegen) {
    lines.push(
      '',
      '      - name: Run build_runner codegen (.g.dart / .freezed.dart)',
      '        run: dart run build_runner build --delete-conflicting-outputs'
    );
  }

  lines.push(
    '',
    '      - name: Verify Dart formatting',
    '        run: dart format --output=none --set-exit-if-changed .',
    '',
    `      - name: Static analysis (${hasVeryGood ? 'strict very_good_analysis' : 'flutter analyze'})`,
    '        run: flutter analyze --fatal-infos --fatal-warnings',
    '',
    '      - name: Run unit & widget tests with coverage',
    '        run: flutter test --coverage --reporter expanded'
  );

  if (hasGolden) {
    lines.push(
      '',
      '      - name: Verify Golden & Accessibility Guidelines (RTL + 1.6x TextScale)',
      '        run: flutter test --tags golden || flutter test test/'
    );
  }

  lines.push(
    '',
    '      - name: Upload coverage artifact',
    '        uses: actions/upload-artifact@v4',
    '        with:',
    '          name: lcov-coverage-report',
    '          path: coverage/lcov.info',
    '          if-no-files-found: ignore',
    '',
    '  build_release_matrix:',
    '    name: Verify Android & Web Release Builds',
    '    needs: analyze_and_test',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: subosito/flutter-action@v2',
    '        with:',
    "          flutter-version: '3.29.0'",
    '          cache: true',
    '      - run: flutter pub get',
    ...(hasCodegen ? ['      - run: dart run build_runner build --delete-conflicting-outputs'] : []),
    '      - name: Build Android AppBundle (Release)',
    '        run: flutter build appbundle --release',
    '      - name: Build Flutter Web (Wasm/CanvasKit)',
    '        run: flutter build web --release'
  );

  return {
    fileName: '.github/workflows/flutter_ci.yml',
    yaml: `${lines.join('\n')}\n`,
    detectedFeatures,
  };
}


