'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Copy,
  Download,
  FileCheck2,
  Info,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import { PRODUCTION_CHECKLIST, ProductionChecklistItem } from '@/lib/flutter-knowledge';
import { auditPubspecOutdatedAndConflicts } from '@/lib/project-analyzer';
import {
  generatePrivacyInfoXcprivacy,
  generateStrictAnalysisOptionsYaml,
  scanWorkspaceReleaseHardening,
} from '@/lib/release-hardening';
import { useI18n } from '@/lib/i18n';
import {
  computeChecklistSummary,
  formatProductionChecklistMarkdown,
} from '@/lib/workbench-helpers';
import type { WorkspaceFileNode } from '@/lib/workspace-files';
import {
  deleteCloudQualityReport,
  saveCloudQualityReport,
  subscribeQualityReports,
  type CloudQualityReport,
} from '@/lib/cloud-workspaces';
import { useFirebaseAuth } from './FirebaseAuthProvider';

const STORAGE_KEY = 'momken_prod_gates_v1';
const DEFAULT_CHECKED: Record<string, boolean> = {
  'const-widgets': true,
  'strict-lints': true,
};

const SAMPLE_RELEASE_PUBSPEC = `name: momken_release_candidate
version: 2.4.0+42
environment:
  sdk: ">=3.5.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.6.1
  dio: ^5.8.0+1
  flutter_secure_storage: ^9.2.4
dev_dependencies:
  very_good_analysis: ^7.0.0`;

interface ProductionChecklistViewProps {
  workspaceName?: string;
  workspaceFiles?: WorkspaceFileNode[];
  pubspecYaml?: string;
  onSaveWorkspaceFile?: (filePath: string, content: string, sourceLabel: string) => void;
}

export default function ProductionChecklistView({
  workspaceName = 'Momken Release Candidate',
  workspaceFiles = [],
  pubspecYaml,
  onSaveWorkspaceFile,
}: ProductionChecklistViewProps = {}) {
  const { user, signInWithGoogle } = useFirebaseAuth();
  const { t, locale } = useI18n();
  const isAr = locale === 'ar';

  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductionChecklistItem['category']>(
    'All'
  );
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(DEFAULT_CHECKED);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customPubspecDraft, setCustomPubspecDraft] = useState<string | null>(null);
  const [savedReports, setSavedReports] = useState<CloudQualityReport[]>([]);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [savedAnalysisNotice, setSavedAnalysisNotice] = useState(false);

  const effectivePubspec =
    customPubspecDraft ?? (pubspecYaml?.trim() ? pubspecYaml : SAMPLE_RELEASE_PUBSPEC);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, boolean>;
          if (parsed && typeof parsed === 'object') {
            setCheckedIds(parsed);
          }
        }
      } catch {
        // Ignore storage read failure
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeQualityReports(
      user.uid,
      (list) => setSavedReports(list),
      () => {}
    );
    return () => unsub();
  }, [user]);

  const persistChecked = (next: Record<string, boolean>) => {
    setCheckedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota failure
    }
  };

  const summary = useMemo(
    () => computeChecklistSummary(PRODUCTION_CHECKLIST, checkedIds),
    [checkedIds]
  );

  const pubspecAudit = useMemo(
    () => auditPubspecOutdatedAndConflicts(effectivePubspec),
    [effectivePubspec]
  );

  const scannerReport = useMemo(
    () => scanWorkspaceReleaseHardening(workspaceFiles, effectivePubspec),
    [workspaceFiles, effectivePubspec]
  );

  const privacyManifestXml = useMemo(
    () => generatePrivacyInfoXcprivacy(effectivePubspec, workspaceFiles),
    [effectivePubspec, workspaceFiles]
  );

  const strictAnalysisYaml = useMemo(
    () => generateStrictAnalysisOptionsYaml(effectivePubspec),
    [effectivePubspec]
  );

  const overallReadinessScore = useMemo(
    () => Math.round((summary.percent + pubspecAudit.healthScore + scannerReport.score) / 3),
    [summary.percent, pubspecAudit.healthScore, scannerReport.score]
  );

  const totalCriticalBlockers =
    scannerReport.criticalCount + pubspecAudit.conflictingPackages.length;

  const categoryLabel = (cat: 'All' | ProductionChecklistItem['category']) => {
    if (!isAr) return cat;
    if (cat === 'All') return 'الكل';
    if (cat === 'Security') return 'الأمان';
    if (cat === 'Performance') return 'الأداء';
    if (cat === 'Architecture') return 'المعمارية';
    return 'المتاجر و CI/CD';
  };

  const impactLabel = (impact: ProductionChecklistItem['impact']) => {
    if (!isAr) return `${impact} Impact`;
    if (impact === 'Critical') return 'تأثير حرج';
    if (impact === 'High') return 'تأثير عالٍ';
    return 'تأثير متوسط';
  };

  const filtered =
    categoryFilter === 'All'
      ? PRODUCTION_CHECKLIST
      : PRODUCTION_CHECKLIST.filter((item) => item.category === categoryFilter);

  const toggleItem = (id: string) => {
    persistChecked({ ...checkedIds, [id]: !checkedIds[id] });
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadTextFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveReleaseSnapshot = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSavingSnapshot(true);
    try {
      const md = formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, checkedIds);
      await saveCloudQualityReport(user.uid, {
        workspaceId: 'release_preflight',
        workspaceName: `${pubspecAudit.packageName || workspaceName} Release Preflight`,
        overallScore: overallReadinessScore,
        dartErrors: scannerReport.criticalCount + pubspecAudit.conflictingPackages.length,
        dartWarnings:
          scannerReport.warningCount +
          pubspecAudit.outdatedPackages.length +
          pubspecAudit.findings.length,
        pubspecHealth: pubspecAudit.healthScore,
        complianceScore: summary.percent,
        summaryMarkdown: md,
      });
    } catch {
      // Handled silently; auth prompts if unauthenticated
    } finally {
      setSavingSnapshot(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-800">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{workspaceName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-500 tabular-nums">
              {workspaceFiles.length} {isAr ? 'ملفات' : 'files'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {t.prodTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.prodSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200 pt-3 lg:border-t-0 lg:pt-0">
          <div className="pe-2 text-end tabular-nums">
            <div className="font-mono text-xl font-bold text-slate-900">
              {summary.completed} / {summary.total} ({summary.percent}%)
            </div>
            <div className="text-xs text-slate-500">
              {isAr ? 'البوابات المعتمدة' : 'Gates Verified'}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              handleCopy(
                formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, checkedIds),
                'export-md'
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {copiedId === 'export-md' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === 'export-md' ? t.copiedBtn : t.prodCopyMdBtn}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleDownloadTextFile(
                'flutter-production-checklist.md',
                formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, checkedIds),
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.prodDownloadMdBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveReleaseSnapshot}
            disabled={savingSnapshot}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>
              {user ? (savingSnapshot ? '...' : t.prodSaveCloudBtn) : t.prodSignInSaveBtn}
            </span>
          </button>
          <button
            type="button"
            onClick={() => persistChecked(DEFAULT_CHECKED)}
            aria-label={t.prodResetBtn}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.prodResetBtn}</span>
          </button>
        </div>
      </div>

      {/* 3-Metric Release Readiness KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">{t.prodOverallScore}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallReadinessScore}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                overallReadinessScore >= 85
                  ? 'bg-emerald-600'
                  : overallReadinessScore >= 60
                    ? 'bg-sky-700'
                    : 'bg-amber-600'
              }`}
              style={{ width: `${overallReadinessScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">{t.prodCriticalBlockers}</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              totalCriticalBlockers > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {totalCriticalBlockers}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {scannerReport.warningCount} {isAr ? 'تحذيرات' : 'warnings'} · {scannerReport.infoCount}{' '}
            {isAr ? 'ملاحظات' : 'hints'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">{t.prodPubspecHealth}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {pubspecAudit.healthScore}%
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            SDK: {pubspecAudit.sdkConstraint}
          </div>
        </div>
      </div>

      {/* Live Workspace Security & Release Scanner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-sky-700" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                {t.prodScannerTitle}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">{t.prodScannerSubtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-slate-700">
              {scannerReport.scannedFilesCount} {isAr ? 'ملفاً مفحوصاً' : 'scanned'}
            </span>
            <span
              className={`rounded-md px-2.5 py-1 font-semibold ${
                scannerReport.score >= 85
                  ? 'bg-emerald-50 text-emerald-800'
                  : scannerReport.score >= 60
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-red-50 text-red-800'
              }`}
            >
              {scannerReport.score}%
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {scannerReport.findings.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{t.prodScanClean}</span>
            </div>
          ) : (
            scannerReport.findings.map((finding) => (
              <div
                key={finding.id}
                className={`rounded-lg border p-4 text-xs ${
                  finding.severity === 'critical'
                    ? 'border-red-200 bg-red-50/60'
                    : finding.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50/60'
                      : 'border-sky-200 bg-sky-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      finding.severity === 'critical'
                        ? 'text-red-800'
                        : finding.severity === 'warning'
                          ? 'text-amber-800'
                          : 'text-sky-800'
                    }`}
                  >
                    {finding.severity === 'critical' ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : finding.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <Info className="h-3.5 w-3.5" />
                    )}
                    <span>{finding.title}</span>
                  </span>
                  <span dir="ltr" className="max-w-full break-all font-mono text-[11px] text-slate-600 tabular-nums">
                    {finding.filePath}:{finding.line}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">{finding.detail}</p>
                <p className="mt-1 font-medium text-slate-900">{finding.remediation}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Store & Compiler Generators: PrivacyInfo.xcprivacy + analysis_options.yaml */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Apple PrivacyInfo.xcprivacy Generator */}
        <section className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.prodPrivacyTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{t.prodPrivacySubtitle}</p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(privacyManifestXml, 'privacy-xml')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedId === 'privacy-xml' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'privacy-xml' ? t.copiedBtn : t.copyBtn}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadTextFile(
                    'PrivacyInfo.xcprivacy',
                    privacyManifestXml,
                    'application/xml;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.prodDownloadManifestBtn}</span>
              </button>
            </div>
          </div>
          <pre
            dir="ltr"
            className="mt-3 max-h-64 flex-1 overflow-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-sky-100"
          >
            {privacyManifestXml}
          </pre>
        </section>

        {/* Strict Dart 3 analysis_options.yaml Generator */}
        <section className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.prodAnalysisTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{t.prodAnalysisSubtitle}</p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
              {onSaveWorkspaceFile && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveWorkspaceFile(
                      'analysis_options.yaml',
                      strictAnalysisYaml,
                      'Production Hardener'
                    );
                    setSavedAnalysisNotice(true);
                    setTimeout(() => setSavedAnalysisNotice(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  {savedAnalysisNotice ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <FileCheck2 className="h-3.5 w-3.5" />
                  )}
                  <span>{savedAnalysisNotice ? t.copiedBtn : t.prodSaveAnalysisBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCopy(strictAnalysisYaml, 'analysis-yaml')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedId === 'analysis-yaml' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'analysis-yaml' ? t.copiedBtn : t.copyBtn}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadTextFile('analysis_options.yaml', strictAnalysisYaml, 'text/yaml;charset=utf-8')
                }
                className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.prodDownloadManifestBtn}</span>
              </button>
            </div>
          </div>
          <pre
            dir="ltr"
            className="mt-3 max-h-64 flex-1 overflow-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-200"
          >
            {strictAnalysisYaml}
          </pre>
        </section>
      </div>

      {/* Category Readiness Progress Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summary.byCategory.map((cat) => (
          <button
            key={cat.category}
            type="button"
            onClick={() => setCategoryFilter(cat.category)}
            className={`rounded-xl border bg-white p-4 text-start transition-colors ${
              categoryFilter === cat.category
                ? 'border-sky-700 bg-sky-50/40'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">{categoryLabel(cat.category)}</span>
              <span className="font-mono text-slate-600 tabular-nums">
                {cat.completed}/{cat.total}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-700 transition-all"
                style={{ width: `${cat.percent}%` }}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Category segmented filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
        {(['All', 'Security', 'Performance', 'Architecture', 'Store & CI/CD'] as const).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {categoryLabel(cat)}
            </button>
          )
        )}
      </div>

      {/* Checklist Items */}
      <div className="min-w-0 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.map((item) => {
          const isChecked = Boolean(checkedIds[item.id]);
          return (
            <div
              key={item.id}
              className="flex min-w-0 flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-label={`Toggle gate: ${item.title}`}
                  className="mt-0.5 shrink-0 text-slate-700 hover:text-sky-700"
                >
                  {isChecked ? (
                    <CheckSquare className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Square className="h-5 w-5 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {categoryLabel(item.category)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        item.impact === 'Critical'
                          ? 'text-red-700'
                          : item.impact === 'High'
                            ? 'text-amber-700'
                            : 'text-sky-700'
                      }`}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      {impactLabel(item.impact)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isChecked ? (isAr ? 'مُتحقق منه' : 'Verified') : isAr ? 'قيد الانتظار' : 'Pending'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className={`mt-1 block text-start text-sm font-semibold ${
                      isChecked ? 'text-slate-500 line-through' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </button>
                  <pre
                    dir="ltr"
                    className="mt-2 max-w-full overflow-x-auto rounded-md bg-slate-950 px-3 py-2 font-mono text-xs text-sky-200"
                  >
                    {item.commandOrRule}
                  </pre>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(item.commandOrRule, item.id)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiedId === item.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{t.copiedBtn}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t.copyBtn}</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Release Candidate pubspec.yaml Verifier */}
      <section className="grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-2 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {t.prodPubspecAuditorTitle}
            </h2>
            {customPubspecDraft !== null && (
              <button
                type="button"
                onClick={() => setCustomPubspecDraft(null)}
                className="text-xs font-medium text-sky-700 hover:underline"
              >
                {isAr ? 'استعادة من مساحة العمل' : 'Sync to Workspace'}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600">
            {isAr
              ? 'يفحص قيود Dart SDK والحزم غير المثبتة وتعارضات إدارة الحالة مباشرة من pubspec.yaml.'
              : 'Inspects SDK constraints, unpinned dependencies, and competing state libraries directly from your workspace pubspec.yaml.'}
          </p>
          <label htmlFor="prod-pubspec-tester" className="sr-only">
            Paste pubspec.yaml to verify release readiness
          </label>
          <textarea
            id="prod-pubspec-tester"
            dir="ltr"
            spellCheck={false}
            value={effectivePubspec}
            onChange={(e) => setCustomPubspecDraft(e.target.value)}
            className="h-52 w-full resize-y rounded-lg bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
          />
        </div>

        <div className="flex min-w-0 flex-col justify-between space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <div className="text-xs text-slate-500">{t.prodPubspecHealth}</div>
              <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {pubspecAudit.healthScore}%
              </div>
            </div>
            <div dir="ltr" className="text-end font-mono text-xs text-slate-600 tabular-nums">
              <div>SDK: {pubspecAudit.sdkConstraint}</div>
              <div>
                {pubspecAudit.outdatedPackages.length} outdated ·{' '}
                {pubspecAudit.conflictingPackages.length} conflicts
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto">
            {pubspecAudit.conflictingPackages.length === 0 &&
            pubspecAudit.outdatedPackages.length === 0 &&
            pubspecAudit.findings.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  {isAr
                    ? 'ملف pubspec.yaml يستوفي شروط SDK وخط أساس الاعتماديات والتدقيق.'
                    : 'Release manifest passes MOMKEN SDK constraint, lint, and dependency baselines.'}
                </span>
              </div>
            ) : (
              <>
                {pubspecAudit.conflictingPackages.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div>
                      <div className="font-semibold">{c.title}</div>
                      <p className="mt-0.5 text-red-800">{c.recommendation}</p>
                    </div>
                  </div>
                ))}
                {pubspecAudit.findings.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950"
                  >
                    <div className="font-semibold">{f.title}</div>
                    <p className="mt-0.5 text-amber-900">{f.suggestion}</p>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      {user && savedReports.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-sky-700" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {t.prodCloudSnapshotsTitle}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{t.prodSavedReportsHint}</p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {savedReports.length} {isAr ? 'محفوظة' : 'saved'}
            </span>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {savedReports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{rep.workspaceName}</div>
                  <div
                    dir="ltr"
                    className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums"
                  >
                    Score {rep.overallScore}% · pubspec {rep.pubspecHealth}% · compliance{' '}
                    {rep.complianceScore}% · {rep.dartErrors} errors / {rep.dartWarnings} warn
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadTextFile(
                        `${rep.workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.md`,
                        rep.summaryMarkdown,
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.prodDownloadMdBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteCloudQualityReport(user.uid, rep.id)}
                    aria-label={`Delete report ${rep.workspaceName}`}
                    className="rounded border border-slate-200 p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
