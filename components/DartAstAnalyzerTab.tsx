'use client';

import { useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  AlertTriangle,
  Braces,
  Check,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  FileCode2,
  GitCompare,
  Info,
  Layers,
  ListTree,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Wand2,
} from 'lucide-react';
import {
  applyAstLintFixes,
  AstFindingKind,
  AstLintFinding,
  AstLintStrictness,
  DART3_AST_PRESETS,
  DART3_AST_RULE_CATALOG,
  DartAstNode,
  runDartAstAnalysis,
} from '@/lib/dart-ast-linter';
import { useI18n } from '@/lib/i18n';
import { buildLineDiffPreview } from '@/lib/workbench-helpers';
import type { WorkspaceFileNode } from '@/lib/workspace-files';

type InspectorSubTab = 'diagnostics' | 'ast_outline' | 'rules';
type KindFilter = 'all' | AstFindingKind;
type SeverityFilter = 'all' | 'error' | 'warning' | 'info';

interface DartAstAnalyzerTabProps {
  workspaceFiles?: WorkspaceFileNode[];
  activeWorkspaceFilePath?: string;
  onSaveToWorkspace?: (filePath: string, content: string, navigateToIde?: boolean) => void;
  onApplyCodeToWorkspace?: (filePath: string, content: string, sourceLabel: string) => void;
}

export default function DartAstAnalyzerTab({
  workspaceFiles = [],
  activeWorkspaceFilePath,
  onSaveToWorkspace,
  onApplyCodeToWorkspace,
}: DartAstAnalyzerTabProps = {}) {
  const { t } = useI18n();
  const dartWorkspaceFiles = useMemo(
    () => workspaceFiles.filter((f) => f.path.endsWith('.dart')),
    [workspaceFiles]
  );
  const initialWorkspaceFile = useMemo(
    () =>
      dartWorkspaceFiles.find((f) => f.path === activeWorkspaceFilePath) ??
      dartWorkspaceFiles[0] ??
      null,
    [dartWorkspaceFiles, activeWorkspaceFilePath]
  );

  const [bufferMode, setBufferMode] = useState<'workspace' | 'preset'>(() =>
    initialWorkspaceFile ? 'workspace' : 'preset'
  );
  const [selectedWorkspacePath, setSelectedWorkspacePath] = useState<string>(
    () => initialWorkspaceFile?.path ?? ''
  );
  const [selectedPresetId, setSelectedPresetId] = useState(DART3_AST_PRESETS[0].id);
  const [sourceCode, setSourceCode] = useState(
    () => initialWorkspaceFile?.content ?? DART3_AST_PRESETS[0].code
  );
  const [strictness, setStrictness] = useState<AstLintStrictness>('strict_null_safety');
  const [disabledRules, setDisabledRules] = useState<string[]>([]);
  const [inspectorTab, setInspectorTab] = useState<InspectorSubTab>('diagnostics');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const activePreset =
    DART3_AST_PRESETS.find((p) => p.id === selectedPresetId) ?? DART3_AST_PRESETS[0];
  const activeWorkspaceNode =
    dartWorkspaceFiles.find((f) => f.path === selectedWorkspacePath) ?? initialWorkspaceFile;
  const activeBufferPath =
    bufferMode === 'workspace' && activeWorkspaceNode
      ? activeWorkspaceNode.path
      : activePreset.filePath;

  // Real-time AST parsing & linting on every keystroke or rule profile update
  const analysis = useMemo(
    () =>
      runDartAstAnalysis(sourceCode, {
        strictness,
        disabledRules,
      }),
    [sourceCode, strictness, disabledRules]
  );

  const autoFixPreview = useMemo(() => applyAstLintFixes(sourceCode), [sourceCode]);

  const diffHunks = useMemo(() => {
    if (!showDiff) return [];
    const lines = buildLineDiffPreview(sourceCode, autoFixPreview.code);
    return lines.filter((entry, idx, arr) => {
      if (entry.type !== 'same') return true;
      return arr.slice(Math.max(0, idx - 2), idx + 3).some((n) => n.type !== 'same');
    });
  }, [autoFixPreview.code, showDiff, sourceCode]);

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analysis.findings.filter((f) => {
      if (kindFilter !== 'all' && f.kind !== kindFilter) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.ruleId.toLowerCase().includes(q) ||
        f.astScope.toLowerCase().includes(q) ||
        f.explanation.toLowerCase().includes(q)
      );
    });
  }, [analysis.findings, kindFilter, searchQuery, severityFilter]);

  const lineSeverityMap = useMemo(() => {
    const map = new Map<number, 'error' | 'warning' | 'info'>();
    const rank = { error: 3, warning: 2, info: 1 };
    for (const f of analysis.findings) {
      const existing = map.get(f.line);
      if (!existing || rank[f.severity] > rank[existing]) {
        map.set(f.line, f.severity);
      }
    }
    return map;
  }, [analysis.findings]);

  const sourceLines = sourceCode.split('\n');

  const handleSelectPreset = (id: string) => {
    const found = DART3_AST_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setBufferMode('preset');
    setSelectedPresetId(found.id);
    setSourceCode(found.code);
    setFocusedLine(null);
    setShowDiff(false);
    setAiReport(null);
    setAiError(null);
  };

  const handleSelectWorkspaceFile = (filePath: string) => {
    const found = dartWorkspaceFiles.find((f) => f.path === filePath);
    if (!found) return;
    setBufferMode('workspace');
    setSelectedWorkspacePath(found.path);
    setSourceCode(found.content);
    setFocusedLine(null);
    setShowDiff(false);
    setAiReport(null);
    setAiError(null);
  };

  const handleCommitToWorkspace = (navigateToIde: boolean) => {
    const targetPath =
      bufferMode === 'workspace' && activeWorkspaceNode
        ? activeWorkspaceNode.path
        : `lib/features/ast_lab/${selectedPresetId.replace(/[^a-z0-9_]/gi, '_')}.dart`;
    const nextCode = showDiff ? autoFixPreview.code : sourceCode;
    if (onSaveToWorkspace) {
      onSaveToWorkspace(targetPath, nextCode, navigateToIde);
    } else if (onApplyCodeToWorkspace) {
      onApplyCodeToWorkspace(targetPath, nextCode, 'Dart 3 AST Analyzer');
    }
    if (!navigateToIde) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    }
  };

  const handleFocusLine = (line: number) => {
    setShowDiff(false);
    setFocusedLine(line);
    const lines = sourceCode.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    setTimeout(() => {
      const editorEl = document.getElementById('dart-ast-buffer') as HTMLTextAreaElement | null;
      if (editorEl) {
        editorEl.focus();
        editorEl.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));
      }
    }, 20);
  };

  const handleApplyAllFixes = () => {
    if (autoFixPreview.appliedCount > 0) {
      setSourceCode(autoFixPreview.code);
      setShowDiff(false);
    }
  };

  const handleApplySingleRule = (ruleId: string) => {
    const res = applyAstLintFixes(sourceCode, ruleId);
    if (res.appliedCount > 0) {
      setSourceCode(res.code);
    }
  };

  const toggleRuleEnabled = (ruleId: string) => {
    setDisabledRules((prev) =>
      prev.includes(ruleId) ? prev.filter((r) => r !== ruleId) : [...prev, ruleId]
    );
  };

  const handleRunDeepAiAudit = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dartCode: sourceCode,
          mode: 'refactor',
          targetStateManagement: 'riverpod',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Gemini deep AST audit unavailable.');
      } else {
        setAiReport(data.aiReport ?? '');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Network error calling deep AST audit');
    } finally {
      setAiLoading(false);
    }
  };

  const renderSeverity = (sev: AstLintFinding['severity']) => {
    if (sev === 'error') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Error</span>
        </span>
      );
    }
    if (sev === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Warning</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-medium text-sky-700">
        <Info className="h-3.5 w-3.5 shrink-0" />
        <span>Hint</span>
      </span>
    );
  };

  const formatKindLabel = (kind: AstFindingKind) => {
    if (kind === 'null_safety') return 'Null Safety';
    if (kind === 'code_smell') return 'Code Smell';
    if (kind === 'dart3_idiom') return 'Dart 3 Idiom';
    if (kind === 'lifecycle') return 'Lifecycle';
    return 'Performance';
  };

  const renderAstNodeRow = (node: DartAstNode, depth = 0) => (
    <div key={node.id}>
      <button
        type="button"
        onClick={() => handleFocusLine(node.line)}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start text-xs transition-colors hover:bg-sky-50/70"
        style={{ paddingInlineStart: `${16 + depth * 18}px` }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Braces
            className={`h-3.5 w-3.5 shrink-0 ${
              node.type === 'sealed_class'
                ? 'text-sky-700'
                : node.type === 'method'
                  ? 'text-emerald-700'
                  : node.hasLate
                    ? 'text-amber-700'
                    : 'text-slate-500'
            }`}
          />
          <span className="truncate font-mono font-semibold text-slate-900">{node.name}</span>
          <span className="truncate text-slate-500">{node.detail}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
          {node.hasLate && <span className="text-amber-700">late</span>}
          {node.nullableCount > 0 && <span className="text-sky-800">{node.nullableCount}?</span>}
          <span>
            L{node.line}
            {node.endLine > node.line ? `–${node.endLine}` : ''}
          </span>
        </div>
      </button>
      {node.children.map((child) => renderAstNodeRow(child, depth + 1))}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            {t.astTitle}
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            {bufferMode === 'workspace' && activeWorkspaceNode
              ? `${t.astWorkspaceFileLabel} ${activeWorkspaceNode.path}`
              : activePreset.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dartWorkspaceFiles.length > 0 && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="dart-ast-workspace-file" className="text-xs font-medium text-slate-600">
                {t.astWorkspaceFileLabel}
              </label>
              <select
                id="dart-ast-workspace-file"
                value={bufferMode === 'workspace' ? activeWorkspaceNode?.path ?? '' : ''}
                onChange={(e) => {
                  if (e.target.value) handleSelectWorkspaceFile(e.target.value);
                }}
                className="max-w-[220px] rounded-lg border border-sky-300 bg-sky-50/50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="">Load from Workspace...</option>
                {dartWorkspaceFiles.map((wf) => (
                  <option key={wf.path} value={wf.path}>
                    {wf.path}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label htmlFor="dart-ast-preset" className="sr-only">
            Select Dart 3 analysis preset
          </label>
          <select
            id="dart-ast-preset"
            value={bufferMode === 'preset' ? selectedPresetId : ''}
            onChange={(e) => {
              if (e.target.value) handleSelectPreset(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="">Presets...</option>
            {DART3_AST_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Analyzer strictness profile"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                { id: 'standard', label: t.astStrictStandard },
                { id: 'strict_null_safety', label: t.astStrictNull },
                { id: 'very_good', label: t.astStrictVeryGood },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStrictness(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  strictness === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Real Parsed AST & Smell Counts (Tabular Numerals) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t.astMetricNull}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {analysis.metrics.nullSafetyCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {analysis.metrics.bangOperators} ! assertions · {analysis.metrics.lateDeclarations} late
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t.astMetricSmells}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {analysis.metrics.codeSmellCount + analysis.metrics.dart3IdiomCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {analysis.metrics.errorCount} errors · {analysis.metrics.warningCount} warnings
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t.astMetricNodes}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {analysis.metrics.astNodeCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {analysis.metrics.sealedTypes} sealed · {analysis.metrics.nullableTypes} nullable types
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t.astMetricComplexity}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            Depth {analysis.metrics.maxNestingDepth}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Cyclomatic branches: {analysis.metrics.cyclomaticComplexity}
          </div>
        </div>
      </div>

      {/* Main 12-Col Split: Interactive Dart 3 Editor + AST Linter Inspector */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Live Dart 3 Buffer */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-950 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-slate-200">
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="truncate">{activeBufferPath}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {autoFixPreview.appliedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDiff((prev) => !prev)}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      showDiff
                        ? 'border-sky-500 bg-sky-950 text-sky-200'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    <span>{showDiff ? t.astEditSource : t.astPreviewFixes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyAllFixes}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span className="tabular-nums">
                      {t.astAutoFixAll} ({autoFixPreview.appliedCount})
                    </span>
                  </button>
                </>
              )}
              {(onSaveToWorkspace || onApplyCodeToWorkspace) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCommitToWorkspace(false)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-600 bg-emerald-950/60 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-900/70"
                  >
                    {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <FileCode2 className="h-3.5 w-3.5" />}
                    <span>{savedNotice ? t.copiedBtn : t.astSaveToWorkspaceFile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCommitToWorkspace(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-700 bg-sky-900/40 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-900/70"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>{t.astSendWorkspace}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(sourceCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1500);
                  } catch {
                    // Ignore clipboard error
                  }
                }}
                aria-label="Copy Dart buffer"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectPreset(selectedPresetId)}
                aria-label="Reset AST editor to preset"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/50 px-4 py-2 font-mono text-xs text-slate-400 tabular-nums">
            <span>
              {sourceLines.length} lines · {analysis.findings.length} diagnostics
              {focusedLine ? ` · L${focusedLine}` : ''}
            </span>
            <span>Dart SDK 3.5+ Sound Null Safety</span>
          </div>

          {showDiff ? (
            <div className="flex max-h-[500px] min-h-[440px] flex-1 flex-col overflow-hidden bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/70 px-4 py-2 font-mono text-[11px] tabular-nums">
                <span className="text-slate-300">
                  Side-by-Side AST Auto-Fix Preview ({autoFixPreview.appliedCount} transforms)
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-red-400">
                    -{diffHunks.filter((d) => d.type === 'removed').length} removed
                  </span>
                  <span className="text-emerald-400">
                    +{diffHunks.filter((d) => d.type === 'added').length} added
                  </span>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-1 divide-y divide-slate-800 overflow-auto md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="min-w-0 overflow-auto p-3 font-mono text-xs leading-6">
                  <div className="mb-2 border-b border-slate-800 pb-1 text-[10px] font-semibold uppercase tracking-wide text-red-400">
                    Original Source
                  </div>
                  {sourceCode.split('\n').map((lineText, idx) => {
                    const lineNo = idx + 1;
                    const isRemoved = diffHunks.some(
                      (d) => d.type === 'removed' && d.lineNumber === lineNo
                    );
                    return (
                      <button
                        key={`orig-${lineNo}`}
                        type="button"
                        onClick={() => handleFocusLine(lineNo)}
                        className={`flex w-full gap-2.5 px-1.5 text-left hover:bg-slate-900 ${
                          isRemoved ? 'bg-red-950/60 text-red-200' : 'text-slate-400'
                        }`}
                      >
                        <span className="w-6 shrink-0 select-none text-right text-slate-600 tabular-nums">
                          {lineNo}
                        </span>
                        <span className="whitespace-pre-wrap break-all">{lineText || ' '}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="min-w-0 overflow-auto p-3 font-mono text-xs leading-6">
                  <div className="mb-2 border-b border-slate-800 pb-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                    Auto-Fixed Dart 3
                  </div>
                  {autoFixPreview.code.split('\n').map((lineText, idx) => {
                    const lineNo = idx + 1;
                    const isAdded = diffHunks.some(
                      (d) => d.type === 'added' && d.lineNumber === lineNo
                    );
                    return (
                      <div
                        key={`fix-${lineNo}`}
                        className={`flex gap-2.5 px-1.5 ${
                          isAdded ? 'bg-emerald-950/60 text-emerald-200' : 'text-slate-300'
                        }`}
                      >
                        <span className="w-6 shrink-0 select-none text-right text-slate-600 tabular-nums">
                          {lineNo}
                        </span>
                        <span className="whitespace-pre-wrap break-all">{lineText || ' '}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="relative flex min-h-[440px] max-h-[500px] flex-1 overflow-auto bg-slate-950">
              <div
                aria-hidden="true"
                className="select-none border-r border-slate-800/80 bg-slate-950 px-2.5 py-4 text-right font-mono text-xs leading-6 text-slate-600 tabular-nums"
              >
                {sourceLines.map((_, idx) => {
                  const lineNo = idx + 1;
                  const sev = lineSeverityMap.get(lineNo);
                  const isFocused = focusedLine === lineNo;
                  return (
                    <div
                      key={lineNo}
                      className={`px-1 ${
                        isFocused
                          ? 'rounded bg-sky-900/70 font-semibold text-sky-200'
                          : sev === 'error'
                            ? 'font-semibold text-red-400'
                            : sev === 'warning'
                              ? 'font-semibold text-amber-400'
                              : sev === 'info'
                                ? 'text-sky-400'
                                : ''
                      }`}
                    >
                      {lineNo}
                    </div>
                  );
                })}
              </div>
              <label htmlFor="dart-ast-buffer" className="sr-only">
                Dart 3 AST analyzer source code buffer
              </label>
              <textarea
                id="dart-ast-buffer"
                spellCheck={false}
                value={sourceCode}
                onChange={(e) => {
                  setFocusedLine(null);
                  setSourceCode(e.target.value);
                }}
                className="min-h-[440px] w-full flex-1 resize-none bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3">
            <span className="text-xs text-slate-400">
              Need architectural reasoning beyond static rules?
            </span>
            <button
              type="button"
              disabled={aiLoading}
              onClick={handleRunDeepAiAudit}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
              <span>{aiLoading ? 'Auditing...' : t.astDeepAuditBtn}</span>
            </button>
          </div>
        </div>

        {/* Right: Tabbed AST Inspector */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-6">
          {/* Inspector Sub-Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setInspectorTab('diagnostics')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  inspectorTab === 'diagnostics'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span className="tabular-nums">{t.astTabDiagnostics} ({analysis.findings.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('ast_outline')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  inspectorTab === 'ast_outline'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListTree className="h-3.5 w-3.5" />
                <span className="tabular-nums">{t.astTabOutline} ({analysis.metrics.astNodeCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('rules')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  inspectorTab === 'rules'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  {t.astTabRules} ({DART3_AST_RULE_CATALOG.length - disabledRules.length}/
                  {DART3_AST_RULE_CATALOG.length})
                </span>
              </button>
            </div>
          </div>

          {inspectorTab === 'diagnostics' && (
            <>
              <div className="space-y-2.5 border-b border-slate-200 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <label htmlFor="ast-diag-search" className="sr-only">
                    Filter diagnostics and code smells
                  </label>
                  <input
                    id="ast-diag-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter diagnostics by rule, scope, or smell..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pe-3 ps-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'null_safety', label: 'Null Safety' },
                        { id: 'code_smell', label: 'Code Smells' },
                        { id: 'dart3_idiom', label: 'Dart 3' },
                        { id: 'lifecycle', label: 'Lifecycle' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setKindFilter(tab.id)}
                        className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          kindFilter === tab.id
                            ? 'bg-sky-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'error', label: 'Err' },
                        { id: 'warning', label: 'Warn' },
                        { id: 'info', label: 'Hint' },
                      ] as const
                    ).map((sev) => (
                      <button
                        key={sev.id}
                        type="button"
                        onClick={() => setSeverityFilter(sev.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          severityFilter === sev.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sev.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="max-h-[480px] divide-y divide-slate-200 overflow-y-auto">
                {filteredFindings.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-10 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                    <h2 className="mt-3 text-sm font-semibold text-slate-900">
                      {analysis.findings.length === 0
                        ? 'Zero Null-Safety Hazards or Code Smells'
                        : 'No Findings Match Active Filter'}
                    </h2>
                    <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                      {analysis.findings.length === 0
                        ? 'Code passes Dart 3 sound null safety, sealed exhaustiveness, and control-flow smell checks.'
                        : 'Clear your search query or reset kind/severity filters to inspect all findings.'}
                    </p>
                  </div>
                ) : (
                  filteredFindings.map((item) => (
                    <div key={item.id} className="space-y-2 p-4 transition-colors hover:bg-slate-50/70">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        {renderSeverity(item.severity)}
                        <div className="flex flex-wrap items-center gap-2 font-mono text-slate-500 tabular-nums">
                          <span>{formatKindLabel(item.kind)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.astScope}</span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => handleFocusLine(item.line)}
                            className="font-semibold text-sky-800 hover:underline"
                          >
                            L{item.line}:{item.column}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleFocusLine(item.line)}
                          className="min-w-0 flex-1 text-start text-sm font-semibold text-slate-900 hover:text-sky-800"
                        >
                          {item.title}
                        </button>
                        {item.fixable && (
                          <button
                            type="button"
                            onClick={() => handleApplySingleRule(item.ruleId)}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <Wand2 className="h-3 w-3" />
                            <span>Fix Rule</span>
                          </button>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">{item.explanation}</p>

                      {item.beforeSnippet && item.afterSnippet ? (
                        <div className="space-y-1 rounded-md bg-slate-950 p-2.5 font-mono text-[11px]">
                          <div className="truncate text-red-300">- {item.beforeSnippet}</div>
                          <div className="truncate text-emerald-300">+ {item.afterSnippet}</div>
                        </div>
                      ) : (
                        <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-800">
                          <span className="font-semibold text-sky-800">Suggestion: </span>
                          {item.suggestion}
                        </div>
                      )}

                      <div className="font-mono text-[11px] text-slate-400">rule: {item.ruleId}</div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {inspectorTab === 'ast_outline' && (
            <div className="max-h-[540px] divide-y divide-slate-200 overflow-y-auto">
              {analysis.nodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-10 text-center">
                  <Code2 className="h-8 w-8 text-slate-400" />
                  <h2 className="mt-3 text-sm font-semibold text-slate-900">No AST Declarations</h2>
                  <p className="mt-1 max-w-xs text-xs text-slate-500">
                    Add a class, sealed type, enum, or top-level function in the Dart 3 buffer to
                    inspect its outline.
                  </p>
                </div>
              ) : (
                analysis.nodes.map((node) => renderAstNodeRow(node, 0))
              )}
            </div>
          )}

          {inspectorTab === 'rules' && (
            <div className="max-h-[540px] divide-y divide-slate-200 overflow-y-auto">
              {DART3_AST_RULE_CATALOG.map((rule) => {
                const enabled = !disabledRules.includes(rule.ruleId);
                return (
                  <div
                    key={rule.ruleId}
                    className="flex items-start justify-between gap-3 p-4 hover:bg-slate-50/70"
                  >
                    <button
                      type="button"
                      onClick={() => toggleRuleEnabled(rule.ruleId)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-start"
                    >
                      {enabled ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {rule.ruleId}
                          </span>
                          <span className="text-slate-500">
                            {formatKindLabel(rule.kind)} · {rule.defaultSeverity}
                            {rule.fixable ? ' · auto-fixable' : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-slate-800">{rule.title}</div>
                        <p className="mt-0.5 text-xs text-slate-500">{rule.summary}</p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Optional AI Deep AST Audit Panel */}
      {(aiReport || aiError) && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Deep AI Dart 3 AST &amp; Architecture Review
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiReport(null);
                setAiError(null);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Dismiss
            </button>
          </div>
          {aiError ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              {aiError}
            </div>
          ) : (
            <div className="prose prose-sm max-w-none text-slate-800 prose-pre:bg-slate-950 prose-pre:text-slate-100">
              <Markdown>{aiReport ?? ''}</Markdown>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
