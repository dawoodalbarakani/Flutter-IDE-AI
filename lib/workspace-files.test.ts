import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  addPackageToPubspecYaml,
  buildMultiFileTreeFromPreset,
  exportWorkspaceAsZipBytes,
  formatProjectCiQualityReportMarkdown,
  generateGithubActionsWorkflowYaml,
  importWorkspaceFromZipBytes,
  isSafeFlutterFilePath,
  pathToFileDocId,
} from './workspace-files';
import { SAMPLE_WORKSPACES } from './sample-workspaces';
import { analyzeFlutterProject } from './project-analyzer';

test('validates safe Flutter workspace relative paths and rejects traversal attempts', () => {
  assert.equal(isSafeFlutterFilePath('lib/main.dart'), true);
  assert.equal(isSafeFlutterFilePath('test/widget_test.dart'), true);
  assert.equal(isSafeFlutterFilePath('README.md'), true);
  assert.equal(isSafeFlutterFilePath('../secret.dart'), false);
  assert.equal(isSafeFlutterFilePath('/etc/passwd'), false);
  assert.equal(isSafeFlutterFilePath('lib/hack.sh'), false);
  assert.match(pathToFileDocId('lib/features/auth/auth_bloc.dart'), /^[a-zA-Z0-9_]+$/);
});

test('exports multi-file workspace to a valid zip archive with pubspec, analysis_options, and dart files', async () => {
  const preset = SAMPLE_WORKSPACES[1];
  const files = buildMultiFileTreeFromPreset(preset);
  assert.ok(files.length >= 4);

  const bytes = await exportWorkspaceAsZipBytes({
    workspaceName: 'Momken Orders',
    files,
    pubspecYaml: preset.pubspecYaml,
  });

  const archive = await JSZip.loadAsync(bytes);
  const paths = Object.keys(archive.files);
  assert.ok(paths.some((p) => p.endsWith('/pubspec.yaml')));
  assert.ok(paths.some((p) => p.endsWith('/analysis_options.yaml')));
  assert.ok(paths.some((p) => p.endsWith('/lib/main.dart')));
  assert.ok(paths.some((p) => p.endsWith('/test/widget_test.dart')));
});

test('imports zip archives safely with top-folder stripping and skips traversal or dotfiles', async () => {
  const zip = new JSZip();
  zip.file('my_app/pubspec.yaml', 'name: my_app\ndependencies:\n  flutter:\n    sdk: flutter\n');
  zip.file('my_app/lib/main.dart', 'void main() {}');
  zip.file('my_app/.env', 'SECRET=nope');
  zip.file('my_app/../escape.dart', 'evil');
  zip.file('my_app/build/output.js', 'ignored');
  const bytes = await zip.generateAsync({ type: 'uint8array' });

  const result = await importWorkspaceFromZipBytes(bytes);
  assert.equal(result.workspaceName, 'my_app');
  assert.ok(result.pubspecYaml?.includes('name: my_app'));
  assert.deepEqual(
    result.files.map((f) => f.path),
    ['lib/main.dart']
  );
  assert.ok(result.skippedCount >= 3);
});

test('adds and updates packages cleanly in pubspec.yaml dependencies and dev_dependencies', () => {
  const base = [
    'name: demo_app',
    'dependencies:',
    '  flutter:',
    '    sdk: flutter',
    '  dio: ^5.4.0',
    'dev_dependencies:',
    '  flutter_test:',
    '    sdk: flutter',
  ].join('\n');

  const added = addPackageToPubspecYaml(base, 'go_router', '14.6.2', false);
  assert.equal(added.action, 'added');
  assert.match(added.pubspecYaml, /  go_router: \^14\.6\.2/);

  const updated = addPackageToPubspecYaml(added.pubspecYaml, 'dio', '^5.7.0', false);
  assert.equal(updated.action, 'updated');
  assert.match(updated.pubspecYaml, /  dio: \^5\.7\.0/);

  const devAdded = addPackageToPubspecYaml(updated.pubspecYaml, 'mocktail', '1.0.4', true);
  assert.equal(devAdded.action, 'added');
  assert.match(devAdded.pubspecYaml, /dev_dependencies:[\s\S]*  mocktail: \^1\.0\.4/);
});

test('formats exportable CI quality report markdown with metrics and inventory', () => {
  const preset = SAMPLE_WORKSPACES[1];
  const report = analyzeFlutterProject({ [preset.filePath]: preset.dartCode }, preset.pubspecYaml);
  const md = formatProjectCiQualityReportMarkdown({
    workspaceName: 'Orders Feature',
    report,
    dartErrors: 0,
    dartWarnings: 1,
    fileCount: 4,
    testSummary: { total: 4, passed: 4, failed: 0, coveragePercent: 95 },
  });

  assert.ok(md.includes('MOMKEN Flutter CI Quality Report'));
  assert.ok(md.includes('Orders Feature'));
  assert.ok(md.includes('4/4 passed'));
});

test('generates tailored GitHub Actions CI/CD workflow YAML matching pubspec.yaml packages', () => {
  const preset = SAMPLE_WORKSPACES[1];
  const files = buildMultiFileTreeFromPreset(preset);
  const ci = generateGithubActionsWorkflowYaml({
    workspaceName: 'Momken Store',
    pubspecYaml: `${preset.pubspecYaml}\n  intl: ^0.20.2\ndev_dependencies:\n  build_runner: ^2.4.14\n  very_good_analysis: ^7.0.0`,
    files,
    includeGoldenTests: true,
  });

  assert.equal(ci.fileName, '.github/workflows/flutter_ci.yml');
  assert.ok(ci.detectedFeatures.includes('build_runner codegen'));
  assert.ok(ci.detectedFeatures.includes('very_good_analysis (--fatal-infos)'));
  assert.ok(ci.detectedFeatures.includes('Golden + A11y guideline gates'));
  assert.ok(ci.yaml.includes('flutter analyze --fatal-infos'));
  assert.ok(ci.yaml.includes('build_runner build --delete-conflicting-outputs'));
});
