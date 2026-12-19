'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AppLocale = 'en' | 'ar';

const STORAGE_KEY = 'momken.ui.locale';

interface TranslationBundle {
  brandTitle: string;
  navOverview: string;
  navIde: string;
  navAnalyzer: string;
  navAgents: string;
  navMcp: string;
  navPubdev: string;
  navProduction: string;
  mobileOverview: string;
  mobileIde: string;
  mobileAgents: string;
  mobileMcp: string;
  mobileRelease: string;
  cloudSync: string;
  connectIde: string;
  quickJump: string;
  ideSetupGuide: string;
  downloadStdio: string;
  langToggleLabel: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaSim: string;
  heroCtaAgents: string;
  heroCtaMcp: string;
  heroCtaJump: string;
  statsToolsLabel: string;
  statsRulesLabel: string;
  statsNullLabel: string;
  statsStateLabel: string;
  govHeading: string;
  govSubheading: string;
  blueprintsHeading: string;
  blueprintsSubheading: string;
  invariantsLabel: string;
  layoutLabel: string;
  referenceLabel: string;
  copyBtn: string;
  copiedBtn: string;
  arabicDocsTitle: string;
  arabicDocsSummary: string;
  arabicDocsItems: Array<{ title: string; body: string }>;
  // Workbench Shell
  mobileCloudSyncPrefix: string;
  mobileSignInSync: string;
  footerBrand: string;
  // Simulator & RTL/Theme/A11y Lab
  simRunning: string;
  simPaused: string;
  simLaunching: string;
  simStopped: string;
  simRunDebug: string;
  simContinue: string;
  simPause: string;
  simHotReload: string;
  simRestart: string;
  simStop: string;
  simSingleView: string;
  simMatrixView: string;
  simDirectionLtr: string;
  simDirectionRtl: string;
  simThemeSeedLabel: string;
  simDebugPaint: string;
  simInspect: string;
  simSlowMo: string;
  simTabConsole: string;
  simTabInspector: string;
  simTabNetwork: string;
  simTabTimeline: string;
  simTabA11yLab: string;
  simA11yLabHeading: string;
  simA11yOverall: string;
  simA11yRtlScore: string;
  simA11yThemeScore: string;
  simA11yTargets: string;
  simA11yOverflowWarn: string;
  simA11yNoIssues: string;
  // IDE & Live Bridge
  ideHeading: string;
  ideSubLiveAst: string;
  ideSubPreview: string;
  ideStreamConnected: string;
  ideStreamConnecting: string;
  ideStreamRequired: string;
  ideModeSplit: string;
  ideModeSimulator: string;
  ideModeDiagnostics: string;
  ideModeProject: string;
  ideModeTests: string;
  ideImportZip: string;
  ideExportZip: string;
  idePullMcp: string;
  ideAutoSyncOn: string;
  ideAutoSyncOff: string;
  ideHistoryBtn: string;
  ideShareLink: string;
  ideSaveCloud: string;
  ideSaveToCloud: string;
  ideSignInSync: string;
  ideHistoryTitle: string;
  ideHistorySubtitle: string;
  ideSaveCheckpoint: string;
  ideCheckpointPlaceholder: string;
  ideRollbackBtn: string;
  ideNoRevisions: string;
  ideCiWorkflowTitle: string;
  ideCiWorkflowSubtitle: string;
  ideCopyWorkflow: string;
  ideDownloadWorkflow: string;
  ideIncludeGolden: string;
  ideDeepRefactor: string;
  ideGenerateTests: string;
  ideProductionAudit: string;
  // Dart 3 AST Tab
  astTitle: string;
  astStrictStandard: string;
  astStrictNull: string;
  astStrictVeryGood: string;
  astMetricNull: string;
  astMetricSmells: string;
  astMetricNodes: string;
  astMetricComplexity: string;
  astPreviewFixes: string;
  astEditSource: string;
  astAutoFixAll: string;
  astSendWorkspace: string;
  astDeepAuditBtn: string;
  astTabDiagnostics: string;
  astTabOutline: string;
  astTabRules: string;
  // AI Agents Tab
  agentsEyebrow: string;
  agentsTitle: string;
  agentsSubtitle: string;
  agentsTabStudio: string;
  agentsTabSkills: string;
  agentsNewCustom: string;
  agentsCopySpec: string;
  agentsExportSpec: string;
  agentsRosterTitle: string;
  agentsAttachedSkills: string;
  agentsRunTaskTab: string;
  agentsCompiledSpecTab: string;
  agentsTaskLabel: string;
  agentsDartLabel: string;
  agentsApplyWorkspace: string;
  // Remote Flutter Tests & Golden/A11y Exports
  testsTitle: string;
  testsSubtitle: string;
  testsRunBtn: string;
  testsRunningBtn: string;
  testsExportBar: string;
  testsDownloadUnit: string;
  testsDownloadGolden: string;
  testsDownloadA11yMd: string;
  testsExportCiMd: string;
  testsSaveSnapshot: string;
  // pub.dev & Dependency Upgrader
  pubdevTitle: string;
  pubdevSubtitle: string;
  pubdevSearchBtn: string;
  pubdevAddToPubspec: string;
  pubdevUpgraderTitle: string;
  pubdevUpgraderSubtitle: string;
  pubdevApplySafeUpgrades: string;
  pubdevUpgradeBtn: string;
  pubdevBreakingBadge: string;
  pubdevNoUpgrades: string;
  // MCP Tools Console
  mcpToolsTab: string;
  mcpResourcesTab: string;
  mcpPromptsTab: string;
  mcpDartBundleTab: string;
  mcpOAuthE2eTab: string;
  // Unified Live Workspace & GitHub Importer
  ideImportGithub: string;
  ideGithubTitle: string;
  ideGithubPlaceholder: string;
  ideGithubImportBtn: string;
  ideGithubImporting: string;
  astWorkspaceFileLabel: string;
  astSaveToWorkspaceFile: string;
  agentsWorkspaceToggle: string;
  agentsPatchPlanTitle: string;
  agentsApplyAllPatches: string;
  agentsPreviewSimulator: string;
  // Production Release Tab (Full RTL)
  prodTitle: string;
  prodSubtitle: string;
  prodSaveCloudBtn: string;
  prodSignInSaveBtn: string;
  prodDownloadMdBtn: string;
  prodCopyMdBtn: string;
  prodResetBtn: string;
  prodOverallScore: string;
  prodCriticalBlockers: string;
  prodPubspecHealth: string;
  prodScannerTitle: string;
  prodScannerSubtitle: string;
  prodScanClean: string;
  prodPrivacyTitle: string;
  prodPrivacySubtitle: string;
  prodAnalysisTitle: string;
  prodAnalysisSubtitle: string;
  prodSaveAnalysisBtn: string;
  prodDownloadManifestBtn: string;
  prodPubspecAuditorTitle: string;
  prodCloudSnapshotsTitle: string;
  prodSavedReportsHint: string;
}

const EN: TranslationBundle = {
  brandTitle: 'MOMKEN Flutter',
  navOverview: 'Overview',
  navIde: 'IDE & Preview',
  navAnalyzer: 'Dart 3 AST',
  navAgents: 'AI Agents',
  navMcp: 'MCP Tools',
  navPubdev: 'pub.dev',
  navProduction: 'Production',
  mobileOverview: 'Overview',
  mobileIde: 'IDE',
  mobileAgents: 'Agents',
  mobileMcp: 'MCP',
  mobileRelease: 'Release',
  cloudSync: 'Cloud Sync',
  connectIde: 'Connect IDE',
  quickJump: 'Quick Jump (Ctrl+K)',
  ideSetupGuide: 'IDE Setup Guide',
  downloadStdio: 'Download Stdio Bridge',
  langToggleLabel: 'AR',
  heroEyebrow: 'Model Context Protocol · Dart 3 Sound Null Safety · Clean Architecture',
  heroTitle: 'MOMKEN Flutter Intelligence Engine',
  heroSubtitle:
    'Turn any connected AI model into a Principal Flutter Engineer. Beyond code snippets, MOMKEN enforces feature-first Riverpod & BLoC architecture, live multi-file workspace editing from ChatGPT Mobile, real-time IDE static diagnostics, live pub.dev verification, and 120Hz production hardening.',
  heroCtaSim: 'Open UI Simulator',
  heroCtaAgents: 'AI Agents & Skills',
  heroCtaMcp: 'Inspect MCP Protocol',
  heroCtaJump: 'Quick Jump (Ctrl+K)',
  statsToolsLabel: 'MCP Engineering Tools',
  statsRulesLabel: 'Real-Time IDE Rules',
  statsNullLabel: 'Dart 3 Null Safety',
  statsStateLabel: 'Primary State Engines',
  govHeading: '01. State Management Governance: Riverpod vs BLoC',
  govSubheading: 'Opinionated decision criteria exposed to connected AI agents via MCP prompts and tools',
  blueprintsHeading: '02. MCP Architectural Blueprints (Resources)',
  blueprintsSubheading: 'Standardized directory trees and engineering invariants exposed over resources/read',
  invariantsLabel: 'Non-Negotiable Invariants',
  layoutLabel: 'Feature-First Directory Layout',
  referenceLabel: 'Reference Dart 3 Implementation',
  copyBtn: 'Copy',
  copiedBtn: 'Copied',
  arabicDocsTitle: 'Bilingual Flutter Engineering Reference (AR / EN)',
  arabicDocsSummary:
    'Switch between English (LTR) and Arabic (RTL) anytime using the top header toggle to read architecture checklists, MCP setup instructions, and Riverpod/BLoC rules in Arabic.',
  arabicDocsItems: [
    {
      title: 'Direct ChatGPT Mobile File Sync',
      body: 'Use MCP tools list_workspace_files, read_workspace_file, write_workspace_file, and delete_workspace_file to edit multi-file Flutter projects from your phone.',
    },
    {
      title: 'Safe .zip Project Import & Export',
      body: 'Import existing Flutter archives with path-traversal and size caps, audit them live, and export clean zip bundles or shareable read-only snapshot links.',
    },
    {
      title: 'Firestore-Synced AI Patches',
      body: 'Incoming SSE patches, null-safety highlights, and performance tips sync to Cloud Firestore so your phone and desktop stay aligned across reloads.',
    },
  ],
  mobileCloudSyncPrefix: 'Cloud Sync',
  mobileSignInSync: 'Sign In with Google for Cloud Sync',
  footerBrand: 'MOMKEN Flutter Intelligence Engine · MCP OAuth 2.1 Server',
  simRunning: 'Flutter Running (Debug)',
  simPaused: 'Paused at Breakpoint',
  simLaunching: 'Launching Flutter Engine...',
  simStopped: 'Flutter Engine Stopped',
  simRunDebug: 'Run Debug (F5)',
  simContinue: 'Continue (F5)',
  simPause: 'Pause',
  simHotReload: 'Hot Reload (r)',
  simRestart: 'Restart (R)',
  simStop: 'Stop',
  simSingleView: 'Single',
  simMatrixView: 'Matrix 4x',
  simDirectionLtr: 'LTR',
  simDirectionRtl: 'RTL (AR)',
  simThemeSeedLabel: 'Seed',
  simDebugPaint: 'Debug Paint',
  simInspect: 'Inspect',
  simSlowMo: 'Slow-Mo',
  simTabConsole: 'Debug Console',
  simTabInspector: 'Widget Inspector',
  simTabNetwork: 'Network',
  simTabTimeline: '120Hz & Memory',
  simTabA11yLab: 'RTL, Theme & A11y Lab',
  simA11yLabHeading: 'Live Flutter RTL, Material 3 Theme & Accessibility Audit',
  simA11yOverall: 'A11y Score',
  simA11yRtlScore: 'RTL Score',
  simA11yThemeScore: 'Theme Score',
  simA11yTargets: 'Tap Targets',
  simA11yOverflowWarn: '1.6x Font Overflow Risk',
  simA11yNoIssues: 'No RTL, theme contrast, or accessibility issues detected in current screen.',
  ideHeading: 'Real-Time IDE Analyzer, MCP Stream & UI Simulator',
  ideSubLiveAst: 'Live AST-pattern diagnostics',
  ideSubPreview: 'Interactive iOS/Android preview',
  ideStreamConnected: 'OAuth 2.1 SSE Stream Connected',
  ideStreamConnecting: 'Connecting SSE Stream...',
  ideStreamRequired: 'OAuth 2.1 Required for Live Stream',
  ideModeSplit: 'Code + Preview',
  ideModeSimulator: 'Full Simulator',
  ideModeDiagnostics: 'Diagnostics',
  ideModeProject: 'Project',
  ideModeTests: 'Remote Tests',
  ideImportZip: 'Import .zip',
  ideExportZip: 'Export .zip',
  idePullMcp: 'Pull MCP',
  ideAutoSyncOn: 'Auto-Sync On',
  ideAutoSyncOff: 'Auto-Sync Off',
  ideHistoryBtn: 'History',
  ideShareLink: 'Share Link',
  ideSaveCloud: 'Save Cloud',
  ideSaveToCloud: 'Save to Cloud',
  ideSignInSync: 'Sign In to Sync',
  ideHistoryTitle: 'Workspace Snapshot Version History & Rollback',
  ideHistorySubtitle: 'Local checkpoints & Cloud Firestore revisions synced across sessions',
  ideSaveCheckpoint: 'Save Checkpoint',
  ideCheckpointPlaceholder: 'Checkpoint note (e.g. Before Riverpod migration)',
  ideRollbackBtn: 'Rollback',
  ideNoRevisions: 'No saved checkpoints yet. Edit files or save a manual checkpoint to enable one-click rollback.',
  ideCiWorkflowTitle: 'Tailored GitHub Actions Flutter CI/CD Generator',
  ideCiWorkflowSubtitle: 'Generated dynamically from your live pubspec.yaml & workspace tree',
  ideCopyWorkflow: 'Copy Workflow',
  ideDownloadWorkflow: 'Download flutter_ci.yml',
  ideIncludeGolden: 'Include Golden & A11y Tests',
  ideDeepRefactor: 'Deep Refactor (AI)',
  ideGenerateTests: 'Generate Tests',
  ideProductionAudit: 'Production Audit',
  astTitle: 'Dart 3 Sound Null-Safety & Real-Time AST Linter',
  astStrictStandard: 'Standard',
  astStrictNull: 'Strict Null Safety',
  astStrictVeryGood: 'Very Good',
  astMetricNull: 'Null-Safety Hazards',
  astMetricSmells: 'Code Smells & Idioms',
  astMetricNodes: 'AST Declarations',
  astMetricComplexity: 'Control-Flow Complexity',
  astPreviewFixes: 'Preview Fixes',
  astEditSource: 'Edit Source',
  astAutoFixAll: 'Auto-Fix All',
  astSendWorkspace: 'Send to Workspace',
  astDeepAuditBtn: 'AI Deep AST Review',
  astTabDiagnostics: 'Diagnostics',
  astTabOutline: 'AST Outline',
  astTabRules: 'Rules',
  agentsEyebrow: 'Composable Personas · Modular Dart 3 Rulepacks · MCP Tool Bindings',
  agentsTitle: 'Flutter AI Agents & Engineering Skills',
  agentsSubtitle:
    'Compose specialized Flutter engineering agents by attaching modular skill packs, run live AST-grounded reasoning, or export AGENTS.md specs for external MCP IDEs.',
  agentsTabStudio: 'Agent Studio',
  agentsTabSkills: 'Skills Library',
  agentsNewCustom: 'New Custom Agent',
  agentsCopySpec: 'Copy AGENTS.md',
  agentsExportSpec: 'Export Spec',
  agentsRosterTitle: 'Specialized Flutter Agents',
  agentsAttachedSkills: 'Attached Skills',
  agentsRunTaskTab: 'Run Agent Task',
  agentsCompiledSpecTab: 'Compiled System Spec',
  agentsTaskLabel: 'Engineering Task Prompt',
  agentsDartLabel: 'Attached Dart 3 Source Buffer',
  agentsApplyWorkspace: 'Apply to Workspace',
  testsTitle: 'Remote Flutter Development & Testing Sandbox',
  testsSubtitle:
    'Execute unit, widget, and Riverpod/BLoC compliance tests remotely on iOS, Android, or Web—callable directly from ChatGPT Mobile via MCP.',
  testsRunBtn: 'Run Remote Tests',
  testsRunningBtn: 'Running Remote Sandbox...',
  testsExportBar: 'Export Flutter unit, Golden/A11y suites, or CI gate checklists',
  testsDownloadUnit: 'Download *_test.dart',
  testsDownloadGolden: 'Golden & A11y (*_test.dart)',
  testsDownloadA11yMd: 'A11y & RTL Checklist (.md)',
  testsExportCiMd: 'Export CI Report (.md)',
  testsSaveSnapshot: 'Save CI Snapshot',
  pubdevTitle: 'pub.dev Package Intelligence & pubspec.yaml Stack Builder',
  pubdevSubtitle:
    'Live pub.dev registry resolution paired with architectural usage rules, dependency upgrader, and curated Dart 3 snippets',
  pubdevSearchBtn: 'Query pub.dev',
  pubdevAddToPubspec: 'Add to pubspec.yaml',
  pubdevUpgraderTitle: 'In-App pub.dev Dependency Upgrader & Breaking-Change Check',
  pubdevUpgraderSubtitle: 'Inspects your live workspace pubspec.yaml for outdated versions and major migration notes',
  pubdevApplySafeUpgrades: 'Apply Non-Breaking Upgrades',
  pubdevUpgradeBtn: 'Upgrade',
  pubdevBreakingBadge: 'Breaking Major',
  pubdevNoUpgrades: 'All tracked dependencies in your workspace pubspec.yaml are up to date.',
  mcpToolsTab: 'Tools',
  mcpResourcesTab: 'Resources',
  mcpPromptsTab: 'Prompts',
  mcpDartBundleTab: 'Dart 3 MCP Server',
  mcpOAuthE2eTab: 'OAuth 2.1 E2E',
  ideImportGithub: 'Import GitHub',
  ideGithubTitle: 'Import Public GitHub Flutter Repository',
  ideGithubPlaceholder: 'https://github.com/owner/flutter_app or owner/repo',
  ideGithubImportBtn: 'Fetch & Import',
  ideGithubImporting: 'Fetching Tree...',
  astWorkspaceFileLabel: 'Workspace File:',
  astSaveToWorkspaceFile: 'Save to Active File',
  agentsWorkspaceToggle: 'Include Live Workspace Tree',
  agentsPatchPlanTitle: 'Multi-File Workspace Patch Plan',
  agentsApplyAllPatches: 'Apply All Files',
  agentsPreviewSimulator: 'Apply & Preview in Simulator',
  prodTitle: 'Production Hardening & Store Release Gates',
  prodSubtitle: 'Live workspace security scanner, App Store / Play Store manifests, and exportable release sign-off',
  prodSaveCloudBtn: 'Save Snapshot',
  prodSignInSaveBtn: 'Sign In to Save',
  prodDownloadMdBtn: 'Download .md',
  prodCopyMdBtn: 'Copy Checklist',
  prodResetBtn: 'Reset',
  prodOverallScore: 'Overall Release Readiness',
  prodCriticalBlockers: 'Critical Blockers Remaining',
  prodPubspecHealth: 'Workspace pubspec.yaml Health',
  prodScannerTitle: 'Live Workspace Security & Release Scanner',
  prodScannerSubtitle: 'Automatically scans every .dart file and pubspec.yaml in your active workspace',
  prodScanClean: 'Zero critical secrets, unencrypted token leaks, or release blockers detected in your active workspace.',
  prodPrivacyTitle: 'Apple PrivacyInfo.xcprivacy Generator',
  prodPrivacySubtitle: 'Auto-tailored from detected packages (shared_preferences, path_provider, device_info)',
  prodAnalysisTitle: 'Strict Dart 3 analysis_options.yaml',
  prodAnalysisSubtitle: 'Enforces sound typing, strict-casts, avoid_print, and async BuildContext safety',
  prodSaveAnalysisBtn: 'Save to Workspace',
  prodDownloadManifestBtn: 'Download File',
  prodPubspecAuditorTitle: 'Live pubspec.yaml Dependency Auditor',
  prodCloudSnapshotsTitle: 'Cloud-Synced Quality Report Snapshots',
  prodSavedReportsHint: 'Stored in Cloud Firestore across desktop and mobile sessions',
};

const AR: TranslationBundle = {
  brandTitle: 'ممكن Flutter',
  navOverview: 'نظرة عامة',
  navIde: 'المحرّر والمعاينة',
  navAnalyzer: 'تحليل Dart 3',
  navAgents: 'وكلاء الذكاء',
  navMcp: 'أدوات MCP',
  navPubdev: 'حزم pub.dev',
  navProduction: 'الإنتاج',
  mobileOverview: 'الرئيسية',
  mobileIde: 'المحرّر',
  mobileAgents: 'الوكلاء',
  mobileMcp: 'MCP',
  mobileRelease: 'الإصدار',
  cloudSync: 'المزامنة',
  connectIde: 'ربط IDE',
  quickJump: 'انتقال سريع (Ctrl+K)',
  ideSetupGuide: 'دليل ربط المحرّر',
  downloadStdio: 'تحميل جسر Stdio',
  langToggleLabel: 'EN',
  heroEyebrow: 'بروتوكول MCP · أمان القيم الفارغة في Dart 3 · المعمارية النظيفة',
  heroTitle: 'محرّك ممكن الذكي لتطوير Flutter',
  heroSubtitle:
    'حوّل أي نموذج ذكاء اصطناعي متصل إلى مهندس Flutter رئيسي. يفرض ممكن معمارية Feature-First مع Riverpod و BLoC، ويمكّن ChatGPT Mobile من قراءة وتعديل ملفات مشروعك مباشرة، مع فحص فوري للكود وتحقق حي من حزم pub.dev.',
  heroCtaSim: 'فتح المحاكي التفاعلي',
  heroCtaAgents: 'الوكلاء والمهارات',
  heroCtaMcp: 'فحص بروتوكول MCP',
  heroCtaJump: 'انتقال سريع (Ctrl+K)',
  statsToolsLabel: 'أداة MCP هندسية',
  statsRulesLabel: 'قاعدة فحص فوري',
  statsNullLabel: 'سلامة الأنواع في Dart 3',
  statsStateLabel: 'محركات إدارة الحالة',
  govHeading: '01. حوكمة إدارة الحالة: Riverpod مقابل BLoC',
  govSubheading: 'معايير اختيار واضحة متاحة للوكلاء المتصلين عبر أدوات وموجهات MCP',
  blueprintsHeading: '02. المخططات المعمارية عبر MCP (الموارد)',
  blueprintsSubheading: 'هياكل مجلدات موحّدة وضوابط هندسية متاحة عبر resources/read',
  invariantsLabel: 'ثوابت هندسية غير قابلة للتفاوض',
  layoutLabel: 'هيكل المجلدات Feature-First',
  referenceLabel: 'تطبيق مرجعي بـ Dart 3',
  copyBtn: 'نسخ',
  copiedBtn: 'تم النسخ',
  arabicDocsTitle: 'دليل هندسة Flutter السريع بالعربية (RTL)',
  arabicDocsSummary:
    'بدّل بين العربية (RTL) والإنجليزية (LTR) في أي وقت من الشريط العلوي لاستعراض ضوابط المعمارية وتوثيق أدوات MCP وإعدادات الربط مع تطبيق ChatGPT على الهاتف.',
  arabicDocsItems: [
    {
      title: 'قراءة وتعديل ملفات المشروع عبر ChatGPT Mobile',
      body: 'استخدم الأدوات list_workspace_files و read_workspace_file و write_workspace_file و delete_workspace_file لإدارة ملفات Flutter متعددة مباشرة من هاتفك.',
    },
    {
      title: 'استيراد وتصدير مشاريع .zip بأمان',
      body: 'ارفع أرشيف مشروع Flutter مع حماية كاملة من المسارات غير الآمنة وحدود حجم الملفات، وشارك لقطة قراءة فقط مع فريقك عبر رابط آمن.',
    },
    {
      title: 'مزامنة تعديلات الذكاء في Firestore',
      body: 'تُحفظ اقتراحات الكود وتنبيهات سلامة الأنواع ونصائح الأداء تلقائياً في Cloud Firestore لتبقى متزامنة بين الهاتف والحاسوب عند إعادة التحميل.',
    },
  ],
  mobileCloudSyncPrefix: 'المزامنة السحابية',
  mobileSignInSync: 'سجّل الدخول بجوجل للمزامنة السحابية',
  footerBrand: 'محرّك ممكن لتطوير Flutter · خادم MCP OAuth 2.1',
  simRunning: 'تطبيق Flutter قيد التشغيل (Debug)',
  simPaused: 'متوقف عند نقطة التوقف',
  simLaunching: 'جاري تشغيل محرّك Flutter...',
  simStopped: 'تم إيقاف محرّك Flutter',
  simRunDebug: 'تشغيل الفحص (F5)',
  simContinue: 'متابعة (F5)',
  simPause: 'إيقاف مؤقت',
  simHotReload: 'إعادة تحميل سريعة (r)',
  simRestart: 'إعادة تشغيل (R)',
  simStop: 'إيقاف',
  simSingleView: 'جهاز واحد',
  simMatrixView: 'مصفوفة 4x',
  simDirectionLtr: 'LTR يسار-يمين',
  simDirectionRtl: 'RTL عربي',
  simThemeSeedLabel: 'اللون',
  simDebugPaint: 'حدود الرسم',
  simInspect: 'فحص العنصر',
  simSlowMo: 'حركة بطيئة',
  simTabConsole: 'وحدة التحكم',
  simTabInspector: 'شجرة العناصر',
  simTabNetwork: 'الشبكة',
  simTabTimeline: 'الأداء 120Hz',
  simTabA11yLab: 'مختبر RTL والسمة والوصول',
  simA11yLabHeading: 'فحص RTL المباشر وسمة Material 3 وإمكانية الوصول',
  simA11yOverall: 'درجة الوصول',
  simA11yRtlScore: 'درجة RTL',
  simA11yThemeScore: 'درجة السمة',
  simA11yTargets: 'أهداف اللمس',
  simA11yOverflowWarn: 'خطر فيض النص عند 1.6x',
  simA11yNoIssues: 'لا توجد مخالفات في دعم RTL أو تباين الألوان أو إمكانية الوصول.',
  ideHeading: 'محلّل المحرّر الفوري، بث MCP ومحاكاة الأجهزة',
  ideSubLiveAst: 'تشخيصات AST مباشرة',
  ideSubPreview: 'معاينة تفاعلية iOS/Android',
  ideStreamConnected: 'بث OAuth 2.1 SSE متصل',
  ideStreamConnecting: 'جاري الاتصال بالبث...',
  ideStreamRequired: 'مطلوب OAuth 2.1 للبث المباشر',
  ideModeSplit: 'الكود + المعاينة',
  ideModeSimulator: 'المحاكي الكامل',
  ideModeDiagnostics: 'التشخيصات',
  ideModeProject: 'المشروع و CI',
  ideModeTests: 'الاختبارات',
  ideImportZip: 'استيراد .zip',
  ideExportZip: 'تصدير .zip',
  idePullMcp: 'سحب MCP',
  ideAutoSyncOn: 'مزامنة تلقائية مفعلة',
  ideAutoSyncOff: 'مزامنة تلقائية متوقفة',
  ideHistoryBtn: 'السجل',
  ideShareLink: 'مشاركة رابط',
  ideSaveCloud: 'حفظ سحابي',
  ideSaveToCloud: 'حفظ في السحابة',
  ideSignInSync: 'تسجيل للمزامنة',
  ideHistoryTitle: 'سجل الإصدارات واللقطات مع الاسترجاع الفوري',
  ideHistorySubtitle: 'نقاط حفظ محلية ومراجعات Cloud Firestore متزامنة بين أجهزتك',
  ideSaveCheckpoint: 'حفظ نقطة استعادة',
  ideCheckpointPlaceholder: 'وصف اللقطة (مثال: قبل الترقية إلى Riverpod)',
  ideRollbackBtn: 'استرجاع',
  ideNoRevisions: 'لا توجد لقطات محفوظة بعد. عدّل الملفات أو احفظ نقطة استعادة لتفعيل الاسترجاع.',
  ideCiWorkflowTitle: 'مولّد GitHub Actions CI/CD المخصص لمشروعك',
  ideCiWorkflowSubtitle: 'يُبنى ديناميكياً من ملف pubspec.yaml وهيكل ملفات المشروع',
  ideCopyWorkflow: 'نسخ ملف CI',
  ideDownloadWorkflow: 'تحميل flutter_ci.yml',
  ideIncludeGolden: 'تضمين اختبارات Golden والوصول',
  ideDeepRefactor: 'إعادة هيكلة (AI)',
  ideGenerateTests: 'توليد اختبارات',
  ideProductionAudit: 'تدقيق الإنتاج',
  astTitle: 'مدقق Dart 3 لسلامة القيم الفارغة وشجرة AST الفوري',
  astStrictStandard: 'قياسي',
  astStrictNull: 'سلامة صارمة',
  astStrictVeryGood: 'معيار Very Good',
  astMetricNull: 'مخاطر القيم الفارغة',
  astMetricSmells: 'ملاحظات الكود و Dart 3',
  astMetricNodes: 'عقد AST المحللة',
  astMetricComplexity: 'تعقيد التدفق',
  astPreviewFixes: 'معاينة الإصلاحات',
  astEditSource: 'تعديل الكود',
  astAutoFixAll: 'إصلاح الكل تلقائياً',
  astSendWorkspace: 'إرسال للمحرّر',
  astDeepAuditBtn: 'مراجعة عميقة بالذكاء',
  astTabDiagnostics: 'التشخيصات',
  astTabOutline: 'هيكل AST',
  astTabRules: 'القواعد',
  agentsEyebrow: 'شخصيات هندسية قابلة للتركيب · حزم قواعد Dart 3 · ربط أدوات MCP',
  agentsTitle: 'وكلاء الذكاء الاصطناعي ومهارات Flutter',
  agentsSubtitle:
    'ركّب وكلاء Flutter متخصصين عبر تفعيل حزم المهارات، شغّل تحليلاً مبنياً على AST، أو صدّر ملف AGENTS.md لمحرّرات MCP.',
  agentsTabStudio: 'استوديو الوكلاء',
  agentsTabSkills: 'مكتبة المهارات',
  agentsNewCustom: 'وكيل مخصص جديد',
  agentsCopySpec: 'نسخ AGENTS.md',
  agentsExportSpec: 'تصدير المواصفات',
  agentsRosterTitle: 'وكلاء Flutter المتخصصون',
  agentsAttachedSkills: 'المهارات المرفقة',
  agentsRunTaskTab: 'تشغيل مهمة الوكيل',
  agentsCompiledSpecTab: 'تعليمات النظام المجمّعة',
  agentsTaskLabel: 'وصف المهمة الهندسية',
  agentsDartLabel: 'كود Dart 3 المرفق',
  agentsApplyWorkspace: 'تطبيق في مساحة العمل',
  testsTitle: 'بيئة اختبار وتطوير Flutter البعيدة',
  testsSubtitle:
    'نفّذ اختبارات الوحدات والواجهات و Riverpod/BLoC عن بُعد لـ iOS و Android والويب—متاحة مباشرة من ChatGPT Mobile عبر MCP.',
  testsRunBtn: 'تشغيل الاختبارات',
  testsRunningBtn: 'جاري التشغيل عن بُعد...',
  testsExportBar: 'تصدير ملفات اختبار الوحدات أو Golden والوصول أو قوائم التدقيق',
  testsDownloadUnit: 'تحميل *_test.dart',
  testsDownloadGolden: 'اختبار Golden والوصول',
  testsDownloadA11yMd: 'قائمة فحص RTL والوصول (.md)',
  testsExportCiMd: 'تقرير جودة CI (.md)',
  testsSaveSnapshot: 'حفظ لقطة CI',
  pubdevTitle: 'استخبارات حزم pub.dev ومنشئ حزم pubspec.yaml',
  pubdevSubtitle:
    'استعلام مباشر من سجل pub.dev مع أداة ترقية الاعتماديات وكشف التغييرات الجذرية وأنماط Dart 3',
  pubdevSearchBtn: 'فحص pub.dev',
  pubdevAddToPubspec: 'إضافة إلى pubspec.yaml',
  pubdevUpgraderTitle: 'مرقّي اعتماديات pub.dev وفاحص التغييرات الجذرية',
  pubdevUpgraderSubtitle: 'يفحص ملف pubspec.yaml الحي في مساحة العمل لاقتراح الترقيات الآمنة والجذرية',
  pubdevApplySafeUpgrades: 'تطبيق الترقيات الآمنة',
  pubdevUpgradeBtn: 'ترقية',
  pubdevBreakingBadge: 'تغيير جذري',
  pubdevNoUpgrades: 'جميع الحزم المتتبعة في pubspec.yaml محدّثة لأحدث إصدار متوافق.',
  mcpToolsTab: 'الأدوات',
  mcpResourcesTab: 'الموارد',
  mcpPromptsTab: 'الموجهات',
  mcpDartBundleTab: 'خادم Dart 3 MCP',
  mcpOAuthE2eTab: 'فحص OAuth 2.1',
  ideImportGithub: 'استيراد GitHub',
  ideGithubTitle: 'استيراد مستودع Flutter عام من GitHub',
  ideGithubPlaceholder: 'https://github.com/owner/flutter_app أو owner/repo',
  ideGithubImportBtn: 'جلب واستيراد',
  ideGithubImporting: 'جاري الجلب...',
  astWorkspaceFileLabel: 'ملف مساحة العمل:',
  astSaveToWorkspaceFile: 'حفظ في الملف النشط',
  agentsWorkspaceToggle: 'تضمين ملفات مساحة العمل الحية',
  agentsPatchPlanTitle: 'خطة تعديل الملفات المتعددة في مساحة العمل',
  agentsApplyAllPatches: 'تطبيق كل الملفات',
  agentsPreviewSimulator: 'تطبيق ومعاينة في المحاكي',
  prodTitle: 'بوابات الجاهزية للإنتاج وإطلاق المتاجر',
  prodSubtitle: 'فاحص أمان حي لمساحة العمل، توليد ملفات الخصوصية والتدقيق، وتقرير اعتماد قابل للتصدير',
  prodSaveCloudBtn: 'حفظ لقطة سحابية',
  prodSignInSaveBtn: 'سجّل الدخول للحفظ',
  prodDownloadMdBtn: 'تحميل .md',
  prodCopyMdBtn: 'نسخ التقرير',
  prodResetBtn: 'إعادة ضبط',
  prodOverallScore: 'نسبة الجاهزية للإصدار',
  prodCriticalBlockers: 'العوائق الحرجة المتبقية',
  prodPubspecHealth: 'صحة ملف pubspec.yaml الحي',
  prodScannerTitle: 'فاحص الأمان والإصدار الحي لمساحة العمل',
  prodScannerSubtitle: 'يفحص تلقائياً جميع ملفات Dart و pubspec.yaml في مشروعك النشط',
  prodScanClean: 'لم يتم رصد أي مفاتيح سرية مكشوفة أو ثغرات تخزين غير مشفر أو عوائق إصدار في مشروعك.',
  prodPrivacyTitle: 'مولّد بيان الخصوصية Apple PrivacyInfo.xcprivacy',
  prodPrivacySubtitle: 'يُولّد تلقائياً بناءً على حزم مشروعك (shared_preferences، path_provider، وغيرها)',
  prodAnalysisTitle: 'ملف التحليل الصارم Dart 3 analysis_options.yaml',
  prodAnalysisSubtitle: 'يفرض strict-casts و avoid_print وأمان BuildContext بعد العمليات غير المتزامنة',
  prodSaveAnalysisBtn: 'حفظ في مساحة العمل',
  prodDownloadManifestBtn: 'تحميل الملف',
  prodPubspecAuditorTitle: 'مدقق اعتماديات pubspec.yaml الحي',
  prodCloudSnapshotsTitle: 'لقطات تقارير الجودة المحفوظة سحابياً',
  prodSavedReportsHint: 'محفوظة في Cloud Firestore ومزامنة بين الهاتف والحاسوب',
};

interface I18nContextValue {
  locale: AppLocale;
  dir: 'ltr' | 'rtl';
  t: TranslationBundle;
  toggleLocale: () => void;
  setLocale: (next: AppLocale) => void;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  dir: 'ltr',
  t: EN,
  toggleLocale: () => {},
  setLocale: () => {},
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('en');

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'ar' || saved === 'en') {
          setLocaleState(saved);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    }
  }, [locale]);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: AppLocale = prev === 'en' ? 'ar' : 'en';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <I18nContext.Provider
      value={{
        locale,
        dir: locale === 'ar' ? 'rtl' : 'ltr',
        t: locale === 'ar' ? AR : EN,
        toggleLocale,
        setLocale,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
