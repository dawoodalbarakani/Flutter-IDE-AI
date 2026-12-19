'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileCode2,
  FlaskConical,
  Play,
  ShieldCheck,
  Terminal,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  buildA11yChecklistMarkdown,
  generateDownloadableFlutterTestSuite,
  generateGoldenAndA11yTestSuite,
  type RemoteTestExecutionResult,
} from '@/lib/remote-flutter-testing';
import { saveCloudQualityReport } from '@/lib/cloud-workspaces';
import {
  formatProjectCiQualityReportMarkdown,
} from '@/lib/workspace-files';
import { analyzeFlutterProject } from '@/lib/project-analyzer';
import { runFullStaticAudit } from '@/lib/flutter-analyzer';
import { useI18n } from '@/lib/i18n';
import { useFirebaseAuth } from './FirebaseAuthProvider';

interface RemoteFlutterTestPanelProps {
  dartCode: string;
  pubspecYaml?: string;
  workspaceId?: string | null;
  workspaceName?: string;
  quickFixCount: number;
  onApplyQuickFixes: () => void;
}

export default function RemoteFlutterTestPanel({
  dartCode,
  pubspecYaml = '',
  workspaceId = 'local_workspace',
  workspaceName = 'MOMKEN Workspace',
  quickFixCount,
  onApplyQuickFixes,
}: RemoteFlutterTestPanelProps) {
  const { user, signInWithGoogle } = useFirebaseAuth();
  const { t } = useI18n();
  const [suitePreset, setSuitePreset] = useState<'checkout' | 'riverpod_notifier' | 'bloc_auth' | 'custom'>('checkout');
  const [targetPlatform, setTargetPlatform] = useState<'ios' | 'android' | 'web'>('ios');
  const [customTestCode, setCustomTestCode] = useState(
    `void main() {\n  test('verifies cart state integrity', () {\n    expect(state.items.length, 3);\n    expect(state.couponApplied, true);\n  });\n}`
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RemoteTestExecutionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cloudSavedMsg, setCloudSavedMsg] = useState<string | null>(null);
  const [savingReport, setSavingReport] = useState(false);

  const handleRunTests = async (overrideCode?: string) => {
    setRunning(true);
    setError(null);
    setCloudSavedMsg(null);
    try {
      const res = await fetch('/api/test-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dartCode: overrideCode ?? dartCode,
          testCode: customTestCode,
          suitePreset,
          targetPlatform,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Failed to execute remote tests.');
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error calling remote test sandbox.');
    } finally {
      setRunning(false);
    }
  };

  const triggerDownload = (fileName: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDartTest = () => {
    const generated = generateDownloadableFlutterTestSuite({
      dartCode,
      customTestCode,
      suitePreset,
      targetPlatform,
    });
    triggerDownload(generated.fileName, generated.content);
  };

  const handleDownloadGoldenA11yTest = () => {
    const generated = generateGoldenAndA11yTestSuite({
      dartCode,
      targetPlatform,
    });
    triggerDownload(generated.fileName, generated.content);
  };

  const handleDownloadA11yChecklist = () => {
    const markdown = buildA11yChecklistMarkdown({
      dartCode,
      workspaceName,
    });
    triggerDownload('momken-a11y-rtl-checklist.md', markdown, 'text/markdown;charset=utf-8');
  };

  const buildCurrentCiReport = () => {
    const projectReport = analyzeFlutterProject({ 'lib/main.dart': dartCode }, pubspecYaml);
    const audit = runFullStaticAudit(dartCode, pubspecYaml);
    const testSummary = result
      ? {
          total: result.summary.total,
          passed: result.summary.passed,
          failed: result.summary.failed,
          coveragePercent: result.coverageSummary.percent,
        }
      : null;

    const markdown = formatProjectCiQualityReportMarkdown({
      workspaceName,
      report: projectReport,
      dartErrors: audit.errors,
      dartWarnings: audit.warnings,
      fileCount: 1,
      testSummary,
    });

    return { projectReport, audit, markdown };
  };

  const handleDownloadCiReport = () => {
    const { markdown } = buildCurrentCiReport();
    triggerDownload('momken-ci-quality-report.md', markdown, 'text/markdown;charset=utf-8');
  };

  const handleSaveCiToCloud = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSavingReport(true);
    setCloudSavedMsg(null);
    try {
      const { projectReport, audit, markdown } = buildCurrentCiReport();
      await saveCloudQualityReport(user.uid, {
        workspaceId: workspaceId || 'local_workspace',
        workspaceName,
        overallScore: projectReport.overallScore,
        dartErrors: audit.errors,
        dartWarnings: audit.warnings,
        pubspecHealth: projectReport.pubspecAudit.healthScore,
        complianceScore: projectReport.architectureCompliance.complianceScore,
        summaryMarkdown: markdown,
      });
      setCloudSavedMsg('CI quality report saved to Cloud Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save CI report.');
    } finally {
      setSavingReport(false);
    }
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Control Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 shrink-0 text-sky-700" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              {t.testsTitle}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {t.testsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Test Suite Preset"
            value={suitePreset}
            onChange={(e) => setSuitePreset(e.target.value as typeof suitePreset)}
            className="max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="checkout">Suite: Checkout &amp; Leaks</option>
            <option value="riverpod_notifier">Suite: Riverpod AsyncNotifier</option>
            <option value="bloc_auth">Suite: BLoC State Machine</option>
            <option value="custom">Suite: Custom Assertions</option>
          </select>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['ios', 'android', 'web'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setTargetPlatform(plat)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium uppercase transition-colors ${
                  targetPlatform === plat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {plat}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleRunTests()}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? t.testsRunningBtn : t.testsRunBtn}</span>
          </button>
        </div>
      </div>

      {/* Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
        <span className="font-medium text-slate-700">
          {t.testsExportBar}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadDartTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
          >
            <FileCode2 className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.testsDownloadUnit}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadGoldenA11yTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-medium text-sky-900 hover:bg-sky-100"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.testsDownloadGolden}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadA11yChecklist}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-emerald-700" />
            <span>{t.testsDownloadA11yMd}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCiReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-slate-700" />
            <span>{t.testsExportCiMd}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCiToCloud}
            disabled={savingReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-semibold text-sky-800 hover:bg-sky-100"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>{user ? (savingReport ? 'Saving...' : t.testsSaveSnapshot) : t.ideSignInSync}</span>
          </button>
        </div>
      </div>

      {cloudSavedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {cloudSavedMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="grid min-w-0 gap-5 lg:grid-cols-12">
        {/* Left: Test Spec Editor */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-xs font-semibold text-slate-800">
              test/widget_test.dart (Custom Assertions)
            </div>
            {quickFixCount > 0 && (
              <button
                type="button"
                onClick={onApplyQuickFixes}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Wand2 className="h-3 w-3" />
                <span>Apply {quickFixCount} Buffer Fixes</span>
              </button>
            )}
          </div>
          <textarea
            aria-label="Remote Flutter test assertions editor"
            value={customTestCode}
            onChange={(e) => setCustomTestCode(e.target.value)}
            spellCheck={false}
            rows={12}
            className="w-full flex-1 resize-none bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
          />
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
            Active source under test: <strong className="text-slate-700">{dartCode.split('\n').length} lines</strong> in editor buffer.
          </div>
        </div>

        {/* Right: Results, Coverage & Logs */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {!result ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <FlaskConical className="h-9 w-9 text-sky-700" />
              <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
                Remote Flutter Sandbox Ready
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Click <strong>Run Remote Tests</strong> to validate Dart 3 null safety, controller lifecycle disposal, Riverpod/BLoC rules, and custom <code className="font-mono">expect(...)</code> assertions, or download the generated <code className="font-mono">*_test.dart</code> file.
              </p>
            </div>
          ) : (
            <div className="min-w-0 space-y-4">
              {/* Scorecard */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Suite Status</div>
                  <div
                    className={`mt-1 flex items-center gap-1.5 font-display text-sm font-bold ${
                      result.success ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {result.success ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>ALL PASSED</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        <span>{result.summary.failed} FAILED</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Assertions</div>
                  <div className="mt-1 font-display text-sm font-bold text-slate-900 tabular-nums">
                    {result.summary.passed} / {result.summary.total}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Line Coverage</div>
                  <div className="mt-1 font-display text-sm font-bold text-sky-800 tabular-nums">
                    {result.coverageSummary.percent}%
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Antipatterns</div>
                  <div className="mt-1 font-display text-sm font-bold text-amber-700 tabular-nums">
                    {result.diagnostics.antipatternsDetected}
                  </div>
                </div>
              </div>

              {/* Assertions list */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800">
                  <span>{result.testSuiteName}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {result.environment.targetPlatform.toUpperCase()} · {result.summary.durationMs}ms
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {result.assertions.map((item, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {item.passed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        )}
                        <div className="min-w-0">
                          <div className="break-words font-medium text-slate-900">{item.description}</div>
                          {item.error && (
                            <div className="mt-1 break-words text-[11px] text-red-700">{item.error}</div>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {item.durationMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommendations */}
              {result.diagnostics.recommendations.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>Engineering Fixes Recommended</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-amber-900">
                    {result.diagnostics.recommendations.map((rec, i) => (
                      <li key={i} className="break-words">• {rec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Console Logs */}
              <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2 text-[11px] font-medium text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-sky-400" />
                    Remote Sandbox Output
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Isolated Execution
                  </span>
                </div>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                  {result.logs.join('\n')}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
