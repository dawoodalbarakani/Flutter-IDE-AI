import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePrivacyInfoXcprivacy,
  generateStrictAnalysisOptionsYaml,
  scanWorkspaceReleaseHardening,
} from './release-hardening';
import type { WorkspaceFileNode } from './workspace-files';

test('scanWorkspaceReleaseHardening detects secrets, cleartext http, SharedPreferences tokens, and print calls', () => {
  const files: WorkspaceFileNode[] = [
    {
      id: 'lib_auth_dart',
      path: 'lib/auth.dart',
      language: 'dart',
      content: `
import 'package:shared_preferences/shared_preferences.dart';
const apiUrl = 'http://api.staging.example.com/v1';
Future<void> login(String? code) async {
  print('Logging in');
  final prefs = await SharedPreferences.getInstance();
  await prefs.setString('auth_token', code!);
}
`,
    },
  ];
  const report = scanWorkspaceReleaseHardening(
    files,
    'name: demo_app\ndependencies:\n  dio: any\n'
  );

  assert.equal(report.criticalCount >= 1, true);
  assert.equal(report.warningCount >= 3, true);
  assert.equal(report.score < 80, true);
  assert.equal(report.findings.some((f) => f.id.startsWith('prefs-token-')), true);
  assert.equal(report.findings.some((f) => f.id.startsWith('cleartext-')), true);
  assert.equal(report.findings.some((f) => f.id === 'pubspec-any'), true);
  assert.equal(report.findings.some((f) => f.id === 'pubspec-lints'), true);
});

test('scanWorkspaceReleaseHardening gives high score and autoCheckedGateIds for clean Flutter code', () => {
  const files: WorkspaceFileNode[] = [
    {
      id: 'lib_main_dart',
      path: 'lib/main.dart',
      language: 'dart',
      content: `
import 'dart:isolate';
import 'package:flutter/material.dart';
Future<int> computeTotal(List<int> items) => Isolate.run(() => items.length);
`,
    },
  ];
  const pubspec = `
name: clean_app
dependencies:
  flutter_secure_storage: ^9.2.4
dev_dependencies:
  very_good_analysis: ^7.0.0
`;
  const report = scanWorkspaceReleaseHardening(files, pubspec);

  assert.equal(report.score, 100);
  assert.equal(report.findings.length, 0);
  assert.equal(report.autoCheckedGateIds.includes('secure-storage'), true);
  assert.equal(report.autoCheckedGateIds.includes('isolate-json'), true);
});

test('generatePrivacyInfoXcprivacy adapts required reason APIs from pubspec and Dart imports', () => {
  const files: WorkspaceFileNode[] = [
    {
      id: 'lib_storage_dart',
      path: 'lib/storage.dart',
      language: 'dart',
      content: `import 'package:shared_preferences/shared_preferences.dart';`,
    },
  ];
  const pubspec = `
name: demo
dependencies:
  shared_preferences: ^2.3.2
  path_provider: ^2.1.5
  device_info_plus: ^11.2.0
`;
  const xml = generatePrivacyInfoXcprivacy(pubspec, files);
  assert.equal(xml.includes('NSPrivacyAccessedAPICategoryUserDefaults'), true);
  assert.equal(xml.includes('CA92.1'), true);
  assert.equal(xml.includes('NSPrivacyAccessedAPICategoryFileTimestamp'), true);
  assert.equal(xml.includes('NSPrivacyAccessedAPICategorySystemBootTime'), true);
});

test('generateStrictAnalysisOptionsYaml targets very_good_analysis when present', () => {
  const vg = generateStrictAnalysisOptionsYaml('dev_dependencies:\n  very_good_analysis: ^7.0.0');
  assert.equal(vg.includes('package:very_good_analysis/analysis_options.yaml'), true);
  assert.equal(vg.includes('strict-casts: true'), true);
  assert.equal(vg.includes('avoid_print: true'), true);

  const fallback = generateStrictAnalysisOptionsYaml('dev_dependencies:\n  flutter_lints: ^5.0.0');
  assert.equal(fallback.includes('package:flutter_lints/flutter.yaml'), true);
});
