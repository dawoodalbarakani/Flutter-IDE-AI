'use client';

import { useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCode2,
  FlaskConical,
  Info,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  SplitSquareHorizontal,
  Stethoscope,
  Wand2,
} from 'lucide-react';
import {
  applyDartQuickFixes,
  FlutterDiagnostic,
  runFullStaticAudit,
} from '@/lib/flutter-analyzer';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import FlutterDeviceSimulator from './FlutterDeviceSimulator';

export type IdeWorkspaceViewMode = 'split' | 'diagnostics' | 'simulator';

interface IdeLiveBridgeProps {
  viewMode?: IdeWorkspaceViewMode;
  onChangeViewMode?: (mode: IdeWorkspaceViewMode) => void;
}

export default function IdeLiveBridge({
  viewMode: controlledViewMode,
  onChangeViewMode,
}: IdeLiveBridgeProps = {}) {
  const [internalViewMode, setInternalViewMode] = useState<IdeWorkspaceViewMode>('split');
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onChangeViewMode ?? setInternalViewMode;

  const [selectedPresetId, setSelectedPresetId] = useState(SAMPLE_WORKSPACES[0].id);
  const [activeFileTab, setActiveFileTab] = useState<'dart' | 'pubspec'>('dart');
  const [dartCode, setDartCode] = useState(SAMPLE_WORKSPACES[0].dartCode);
  const [pubspecYaml, setPubspecYaml] = useState(SAMPLE_WORKSPACES[0].pubspecYaml);
  const [targetStateManagement, setTargetStateManagement] = useState<'riverpod' | 'bloc'>('riverpod');

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const activePreset =
    SAMPLE_WORKSPACES.find((w) => w.id === selectedPresetId) ?? SAMPLE_WORKSPACES[0];

  // Real-time synchronous diagnostic computation as the developer edits
  const audit = useMemo(() => runFullStaticAudit(dartCode, pubspecYaml), [dartCode, pubspecYaml]);
  const quickFixPreview = useMemo(() => applyDartQuickFixes(dartCode), [dartCode]);

  const handleSelectPreset = (id: string) => {
    const preset = SAMPLE_WORKSPACES.find((w) => w.id === id);
    if (!preset) return;
    setSelectedPresetId(id);
    setDartCode(preset.dartCode);
    setPubspecYaml(preset.pubspecYaml);
    setAiReport(null);
    setAiError(null);
  };

  const handleApplyQuickFixes = () => {
    if (quickFixPreview.appliedCount > 0) {
      setDartCode(quickFixPreview.code);
    }
  };

  const handleRunDeepAi = async (mode: 'refactor' | 'tests' | 'production_review') => {
    setAiLoading(true);
    setAiError(null);
    setAiMode(mode);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dartCode,
          pubspecYaml,
          mode,
          targetStateManagement,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data?.error || 'Analysis request failed.');
      } else {
        setAiReport(data.aiReport ?? 'No output returned.');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Network error calling /api/analyze');
    } finally {
      setAiLoading(false);
    }
  };

  const allFindings: FlutterDiagnostic[] = [...audit.diagnostics, ...audit.pubspecFindings];

  const renderSeverity = (sev: FlutterDiagnostic['severity']) => {
    if (sev === 'error') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5" />
          <span>Error</span>
        </span>
      );
    }
    if (sev === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Warning</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-medium text-sky-700">
        <Info className="h-3.5 w-3.5" />
        <span>Suggestion</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 xl:flex-row xl:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Real-Time IDE Analyzer &amp; UI Simulator
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Live AST-pattern diagnostics · Interactive iOS/Android preview · One-click safe fixes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                viewMode === 'split'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SplitSquareHorizontal className="h-3.5 w-3.5" />
              <span>Code + Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('simulator')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                viewMode === 'simulator'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Full Simulator</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('diagnostics')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                viewMode === 'diagnostics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span className="tabular-nums">Diagnostics ({audit.totalIssues})</span>
            </button>
          </div>

          <label htmlFor="preset-select" className="sr-only">
            Load Flutter Workspace Preset
          </label>
          <select
            id="preset-select"
            value={selectedPresetId}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            {SAMPLE_WORKSPACES.map((w) => (
              <option key={w.id} value={w.id}>
                Preset: {w.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTargetStateManagement('riverpod')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                targetStateManagement === 'riverpod'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Target: Riverpod
            </button>
            <button
              type="button"
              onClick={() => setTargetStateManagement('bloc')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                targetStateManagement === 'bloc'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Target: BLoC
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area: Full Simulator OR Code + Preview / Diagnostics Split */}
      {viewMode === 'simulator' ? (
        <FlutterDeviceSimulator
          dartCode={dartCode}
          pubspecYaml={pubspecYaml}
          quickFixCount={quickFixPreview.appliedCount}
          onApplyQuickFixes={handleApplyQuickFixes}
          layout="expanded"
        />
      ) : (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Code Buffer */}
        <div
          className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-950 ${
            viewMode === 'split' ? 'lg:col-span-6' : 'lg:col-span-7'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveFileTab('dart')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                  activeFileTab === 'dart'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                <span>{activePreset.filePath.split('/').pop()}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFileTab('pubspec')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                  activeFileTab === 'pubspec'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="h-3.5 w-3.5 text-amber-400" />
                <span>pubspec.yaml</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {quickFixPreview.appliedCount > 0 && (
                <button
                  type="button"
                  onClick={handleApplyQuickFixes}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    Apply {quickFixPreview.appliedCount} Quick Fix
                    {quickFixPreview.appliedCount > 1 ? 'es' : ''}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-2 font-mono text-xs text-slate-400">
            {activeFileTab === 'dart' ? activePreset.filePath : 'pubspec.yaml'} · Detected State:{' '}
            <span className="text-sky-300">{audit.detectedStateManagement}</span>
          </div>

          <label htmlFor="ide-code-buffer" className="sr-only">
            {activeFileTab === 'dart' ? 'Dart source editor' : 'pubspec.yaml editor'}
          </label>
          <textarea
            id="ide-code-buffer"
            spellCheck={false}
            value={activeFileTab === 'dart' ? dartCode : pubspecYaml}
            onChange={(e) =>
              activeFileTab === 'dart'
                ? setDartCode(e.target.value)
                : setPubspecYaml(e.target.value)
            }
            className="min-h-[440px] w-full flex-1 resize-y bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
          />

          {/* AI Engineering Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3">
            <span className="text-xs text-slate-400">
              Escalate buffer to Gemini Staff Engineer via MOMKEN Engine
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => handleRunDeepAi('refactor')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-600 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${aiLoading && aiMode === 'refactor' ? 'animate-spin' : ''}`} />
                <span>Deep Refactor (AI)</span>
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => handleRunDeepAi('tests')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50"
              >
                <FlaskConical className="h-3.5 w-3.5 text-sky-400" />
                <span>Generate Tests</span>
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => handleRunDeepAi('production_review')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Production Audit</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live UI Simulator OR Real-Time Diagnostics Feed */}
        {viewMode === 'split' ? (
          <div className="lg:col-span-6">
            <FlutterDeviceSimulator
              dartCode={dartCode}
              pubspecYaml={pubspecYaml}
              quickFixCount={quickFixPreview.appliedCount}
              onApplyQuickFixes={handleApplyQuickFixes}
              layout="compact"
            />
          </div>
        ) : (
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Real-Time Editor Diagnostics
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>{audit.errors} Errors</span>
                <span aria-hidden="true">·</span>
                <span>{audit.warnings} Warnings</span>
                <span aria-hidden="true">·</span>
                <span>{audit.infos} Suggestions</span>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {audit.totalIssues} Total
            </span>
          </div>

          <div className="max-h-[500px] flex-1 divide-y divide-slate-200 overflow-y-auto">
            {allFindings.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  Zero Static Violations Detected
                </h3>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Dart 3 null safety, lifecycle disposal, and pubspec constraints pass MOMKEN
                  baseline checks.
                </p>
              </div>
            ) : (
              allFindings.map((diag) => (
                <div key={diag.id} className="space-y-1.5 p-4 hover:bg-slate-50/70">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    {renderSeverity(diag.severity)}
                    <div className="flex items-center gap-2 font-mono text-slate-500 tabular-nums">
                      <span>{diag.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>Line {diag.line}</span>
                    </div>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{diag.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-600">{diag.explanation}</p>
                  <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-800">
                    <span className="font-semibold text-sky-800">Fix: </span>
                    {diag.suggestion}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">rule: {diag.ruleId}</div>
                </div>
              ))
            )}
          </div>
        </div>
        )}
      </div>
      )}

      {/* AI Output Panel (shown when Deep Refactor / Tests / Production Audit runs) */}
      {(aiLoading || aiError || aiReport) && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                MOMKEN Principal Engineer Output
              </h2>
              <p className="text-xs text-slate-500">
                Mode: {aiMode} · Target Architecture: {targetStateManagement.toUpperCase()}
              </p>
            </div>
            {aiReport && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(aiReport);
                    setCopiedReport(true);
                    setTimeout(() => setCopiedReport(false), 1600);
                  } catch {
                    // Ignore
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedReport ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied Markdown</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Report</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="p-6">
            {aiLoading && (
              <div className="space-y-3">
                <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
                <div className="h-24 w-full animate-pulse rounded bg-slate-100" />
              </div>
            )}

            {!aiLoading && aiError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                <span className="font-semibold">Engine Error: </span>
                {aiError}
              </div>
            )}

            {!aiLoading && aiReport && (
              <div className="prose prose-sm prose-slate max-w-none prose-pre:bg-slate-950 prose-pre:text-slate-100 prose-code:font-mono">
                <Markdown>{aiReport}</Markdown>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
