import type { WorkspaceFileNode } from './workspace-files';

export type HardeningSeverity = 'critical' | 'warning' | 'info';

export type HardeningCategory = 'Security' | 'Store Policy' | 'Dart 3' | 'Dependencies';

export interface WorkspaceHardeningFinding {
  id: string;
  severity: HardeningSeverity;
  category: HardeningCategory;
  filePath: string;
  line: number;
  title: string;
  detail: string;
  remediation: string;
}

export interface WorkspaceHardeningReport {
  score: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  scannedFilesCount: number;
  findings: WorkspaceHardeningFinding[];
  autoCheckedGateIds: string[];
}

export function scanWorkspaceReleaseHardening(
  files: WorkspaceFileNode[],
  pubspecYaml: string
): WorkspaceHardeningReport {
  const findings: WorkspaceHardeningFinding[] = [];
  const dartFiles = files.filter((f) => f.language === 'dart');
  const libFiles = dartFiles.filter((f) => !f.path.startsWith('test/'));

  let hasPrintLeak = false;
  let hasInsecureToken = false;
  let hasHardcodedSecret = false;
  let hasShrinkWrap = false;
  let hasControllerLeak = false;
  let hasBangHazard = false;

  for (const file of libFiles) {
    const lines = file.content.split('\n');
    const joined = file.content;

    // 1. Hardcoded API keys / credentials
    lines.forEach((lineText, idx) => {
      const lineNum = idx + 1;
      if (/(AIza[0-9A-Za-z\-_]{20,}|sk_live_[0-9A-Za-z]{16,}|ghp_[0-9A-Za-z]{20,})/.test(lineText)) {
        hasHardcodedSecret = true;
        findings.push({
          id: `secret-${file.path}-${lineNum}`,
          severity: 'critical',
          category: 'Security',
          filePath: file.path,
          line: lineNum,
          title: 'Hardcoded API key or secret token detected',
          detail: 'Embedded secrets in Dart client code can be extracted from compiled APK/IPA binaries.',
          remediation: 'Move sensitive credentials behind a server proxy or inject build-time values via --dart-define.',
        });
      }

      // 2. Cleartext HTTP URLs (skipping localhost / XML schema namespaces)
      if (/http:\/\/(?!(localhost|127\.0\.0\.1|10\.0\.2\.2|schemas\.android\.com|www\.w3\.org))/i.test(lineText)) {
        findings.push({
          id: `cleartext-${file.path}-${lineNum}`,
          severity: 'warning',
          category: 'Store Policy',
          filePath: file.path,
          line: lineNum,
          title: 'Cleartext HTTP endpoint URL',
          detail: 'Apple App Transport Security (ATS) and Android network security reject cleartext HTTP traffic.',
          remediation: 'Upgrade endpoint URLs to HTTPS or declare explicit exceptions in Info.plist / network_security_config.xml.',
        });
      }

      // 3. Raw print() in lib/
      if (/^\s*print\s*\(/.test(lineText)) {
        hasPrintLeak = true;
        findings.push({
          id: `print-${file.path}-${lineNum}`,
          severity: 'warning',
          category: 'Dart 3',
          filePath: file.path,
          line: lineNum,
          title: 'Unstripped print() statement in production lib/',
          detail: 'Raw print() logs leak diagnostics into release system logs and violate avoid_print.',
          remediation: 'Remove print() or guard structured logging behind kDebugMode / Talker / Logger.',
        });
      }

      // 4. Null-assertion bang operator (!)
      if (/\w+!\s*[.;)\],[]/.test(lineText) && !/!=/.test(lineText)) {
        hasBangHazard = true;
        findings.push({
          id: `bang-${file.path}-${lineNum}`,
          severity: 'info',
          category: 'Dart 3',
          filePath: file.path,
          line: lineNum,
          title: 'Null-assertion (!) operator risk',
          detail: 'Force unwrapping nullable fields can throw StateError / Null check operator runtime crashes.',
          remediation: 'Use local null-promotion (if (val != null)), pattern matching, or ?? fallbacks.',
        });
      }
    });

    // 5. SharedPreferences storing auth tokens / passwords
    if (
      /SharedPreferences/i.test(joined) &&
      /(token|jwt|secret|password|session)/i.test(joined)
    ) {
      hasInsecureToken = true;
      findings.push({
        id: `prefs-token-${file.path}`,
        severity: 'critical',
        category: 'Security',
        filePath: file.path,
        line: 1,
        title: 'Sensitive auth/session value stored in SharedPreferences',
        detail: 'SharedPreferences writes unencrypted XML/plist storage vulnerable on rooted/jailbroken devices.',
        remediation: 'Persist tokens in Keychain / EncryptedSharedPreferences via flutter_secure_storage.',
      });
    }

    // 6. Controller created without dispose()
    if (
      /(TextEditingController|AnimationController|ScrollController)\s*\(/.test(joined) &&
      !/\.dispose\s*\(/.test(joined)
    ) {
      hasControllerLeak = true;
      findings.push({
        id: `dispose-${file.path}`,
        severity: 'warning',
        category: 'Dart 3',
        filePath: file.path,
        line: 1,
        title: 'Controller initialized without dispose() cleanup',
        detail: 'Retained TextEditingController/AnimationController listeners cause memory leaks after route pop.',
        remediation: 'Override dispose() and call controller.dispose() before super.dispose().',
      });
    }

    // 7. shrinkWrap: true in scrollable widgets
    if (/shrinkWrap\s*:\s*true/.test(joined)) {
      hasShrinkWrap = true;
      findings.push({
        id: `shrinkwrap-${file.path}`,
        severity: 'info',
        category: 'Dart 3',
        filePath: file.path,
        line: 1,
        title: 'shrinkWrap: true disables lazy viewport culling',
        detail: 'Forces eager measurement of every list item, harming 120Hz Impeller frame budgets.',
        remediation: 'Replace nested ListView(shrinkWrap: true) with CustomScrollView + SliverList.builder.',
      });
    }
  }

  // 8. pubspec.yaml release checks
  const hasStrictLintPkg =
    /very_good_analysis|flutter_lints/.test(pubspecYaml);
  if (!hasStrictLintPkg) {
    findings.push({
      id: 'pubspec-lints',
      severity: 'warning',
      category: 'Dependencies',
      filePath: 'pubspec.yaml',
      line: 1,
      title: 'No static lint package configured in dev_dependencies',
      detail: 'Missing very_good_analysis or flutter_lints weakens Dart 3 CI enforcement.',
      remediation: 'Add very_good_analysis: ^7.0.0 and generate a strict analysis_options.yaml.',
    });
  }

  if (/:\s*any\b/i.test(pubspecYaml)) {
    findings.push({
      id: 'pubspec-any',
      severity: 'warning',
      category: 'Dependencies',
      filePath: 'pubspec.yaml',
      line: 1,
      title: 'Unpinned "any" dependency constraint found',
      detail: 'Unconstrained package versions break reproducible release builds across CI and local machines.',
      remediation: 'Pin dependencies using caret constraints (e.g., ^2.6.1) and commit pubspec.lock.',
    });
  }

  const hasSecureStorage = /flutter_secure_storage/.test(pubspecYaml);
  const hasIsolateRun = libFiles.some((f) => /Isolate\.run|compute\s*\(/.test(f.content));

  const autoCheckedGateIds: string[] = [];
  if (!hasHardcodedSecret && !hasInsecureToken && hasSecureStorage) {
    autoCheckedGateIds.push('secure-storage', 'no-secrets');
  } else if (!hasHardcodedSecret && !hasInsecureToken) {
    autoCheckedGateIds.push('no-secrets');
  }
  if (!hasControllerLeak && !hasShrinkWrap) {
    autoCheckedGateIds.push('const-widgets');
  }
  if (!hasBangHazard && !hasPrintLeak && hasStrictLintPkg) {
    autoCheckedGateIds.push('strict-lints');
  }
  if (hasIsolateRun) {
    autoCheckedGateIds.push('isolate-json');
  }

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const infoCount = findings.filter((f) => f.severity === 'info').length;

  const rawScore = 100 - criticalCount * 22 - warningCount * 9 - infoCount * 3;
  const score = Math.max(0, Math.min(100, rawScore));

  return {
    score,
    criticalCount,
    warningCount,
    infoCount,
    scannedFilesCount: libFiles.length + 1,
    findings,
    autoCheckedGateIds,
  };
}

export function generatePrivacyInfoXcprivacy(
  pubspecYaml: string,
  files: WorkspaceFileNode[]
): string {
  const combinedSource = `${pubspecYaml}\n${files.map((f) => f.content).join('\n')}`;

  const apiEntries: Array<{ type: string; reasons: string[] }> = [];

  if (/shared_preferences|SharedPreferences/i.test(combinedSource)) {
    apiEntries.push({
      type: 'NSPrivacyAccessedAPICategoryUserDefaults',
      reasons: ['CA92.1'],
    });
  }
  if (/path_provider|file_picker|image_picker|dart:io/i.test(combinedSource)) {
    apiEntries.push({
      type: 'NSPrivacyAccessedAPICategoryFileTimestamp',
      reasons: ['C617.1'],
    });
  }
  if (/device_info_plus|package_info_plus|flutter_udid/i.test(combinedSource)) {
    apiEntries.push({
      type: 'NSPrivacyAccessedAPICategorySystemBootTime',
      reasons: ['35F9.1'],
    });
    apiEntries.push({
      type: 'NSPrivacyAccessedAPICategoryDiskSpace',
      reasons: ['E174.1'],
    });
  }

  if (apiEntries.length === 0) {
    // Baseline UserDefaults declaration recommended for Flutter Engine preferences
    apiEntries.push({
      type: 'NSPrivacyAccessedAPICategoryUserDefaults',
      reasons: ['CA92.1'],
    });
  }

  const apiDictBlocks = apiEntries
    .map(
      (entry) => `    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>${entry.type}</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
${entry.reasons.map((r) => `        <string>${r}</string>`).join('\n')}
      </array>
    </dict>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Generated by MOMKEN Flutter Intelligence Engine for ios/Runner/PrivacyInfo.xcprivacy -->
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
${apiDictBlocks}
  </array>
</dict>
</plist>
`;
}

export function generateStrictAnalysisOptionsYaml(pubspecYaml: string): string {
  const usesVeryGood = /very_good_analysis/.test(pubspecYaml);
  const includeLine = usesVeryGood
    ? 'include: package:very_good_analysis/analysis_options.yaml'
    : 'include: package:flutter_lints/flutter.yaml';

  return `# Generated by MOMKEN Flutter Intelligence Engine (Dart 3 Sound Null-Safety & 120Hz Profile)
${includeLine}

analyzer:
  exclude:
    - "**/*.g.dart"
    - "**/*.freezed.dart"
    - "build/**"
  language:
    strict-casts: true
    strict-inference: true
    strict-raw-types: true
  errors:
    missing_required_param: error
    missing_return: error
    invalid_annotation_target: ignore
    dead_code: warning

linter:
  rules:
    avoid_print: true
    avoid_dynamic_calls: true
    cancel_subscriptions: true
    close_sinks: true
    prefer_const_constructors: true
    prefer_const_declarations: true
    prefer_final_locals: true
    unawaited_futures: true
    use_build_context_synchronously: true
    always_declare_return_types: true
`;
}
