'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCode2,
  FilePlus2,
  FlaskConical,
  FolderTree,
  GitCompare,
  Info,
  Layers,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SplitSquareHorizontal,
  Stethoscope,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  applyDartQuickFixes,
  FlutterDiagnostic,
  runFullStaticAudit,
} from '@/lib/flutter-analyzer';
import {
  CodeSuggestionPayload,
  IdeRealtimeEvent,
  NullSafetyHighlightPayload,
  PerformanceTipPayload,
} from '@/lib/ide-realtime-bus';
import {
  analyzeFlutterProject,
  FullProjectAnalysisReport,
} from '@/lib/project-analyzer';
import { buildLineDiffPreview } from '@/lib/workbench-helpers';
import type { OAuthSessionCredentials } from '@/lib/browser-pkce';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import FlutterDeviceSimulator from './FlutterDeviceSimulator';
import McpOAuthBanner from './McpOAuthBanner';

export type IdeWorkspaceViewMode = 'split' | 'diagnostics' | 'simulator' | 'project';

interface IdeLiveBridgeProps {
  viewMode?: IdeWorkspaceViewMode;
  onChangeViewMode?: (mode: IdeWorkspaceViewMode) => void;
  requestedPresetId?: string | null;
  accessToken?: string | null;
  oauthScopes?: string[];
  onAuthorized?: (creds: OAuthSessionCredentials) => void;
  onRevokeOAuth?: () => Promise<void> | void;
}

const SAMPLE_MULTI_FILE_PROJECT: Record<string, string> = {
  'lib/main.dart': `import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

void main() {
  runApp(const ProviderScope(child: MaterialApp(home: Scaffold())));
}`,
  'lib/features/checkout/domain/checkout_entity.dart': `import 'package:flutter/material.dart';

class CheckoutEntity {
  const CheckoutEntity({required this.id, required this.accent});
  final String id;
  final Color accent;
}`,
  'lib/features/auth/bloc/auth_bloc.dart': `import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class AuthState {}
class AuthBloc extends Bloc<Object, AuthState> {
  AuthBloc() : super(AuthState());
}`,
};

export default function IdeLiveBridge({
  viewMode: controlledViewMode,
  onChangeViewMode,
  requestedPresetId = null,
  accessToken = null,
  oauthScopes = [],
  onAuthorized = () => {},
  onRevokeOAuth = () => {},
}: IdeLiveBridgeProps = {}) {
  const [internalViewMode, setInternalViewMode] = useState<IdeWorkspaceViewMode>('split');
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onChangeViewMode ?? setInternalViewMode;

  const [selectedPresetId, setSelectedPresetId] = useState(SAMPLE_WORKSPACES[0].id);
  const [activeFileTab, setActiveFileTab] = useState<'dart' | 'pubspec'>('dart');
  const [dartCode, setDartCode] = useState(SAMPLE_WORKSPACES[0].dartCode);
  const [pubspecYaml, setPubspecYaml] = useState(SAMPLE_WORKSPACES[0].pubspecYaml);
  const [targetStateManagement, setTargetStateManagement] = useState<'riverpod' | 'bloc'>('riverpod');
  const [showDiffPreview, setShowDiffPreview] = useState(false);
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const [diagSeverityFilter, setDiagSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [copiedBuffer, setCopiedBuffer] = useState(false);

  // Real-time SSE stream from connected MCP server / LLMs (Bearer-authenticated)
  const [streamReady, setStreamReady] = useState(false);
  const [ideEvents, setIdeEvents] = useState<IdeRealtimeEvent[]>([]);
  const [pushTestRunning, setPushTestRunning] = useState(false);

  // Project tree compliance mode state
  const [includeSampleProjectTree, setIncludeSampleProjectTree] = useState(true);
  const [extraProjectFiles, setExtraProjectFiles] = useState<Record<string, string>>(
    SAMPLE_MULTI_FILE_PROJECT
  );
  const [newFilePath, setNewFilePath] = useState('lib/features/profile/domain/user.dart');
  const [compliancePattern, setCompliancePattern] = useState<'auto' | 'riverpod' | 'bloc'>('auto');

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const activePreset =
    SAMPLE_WORKSPACES.find((w) => w.id === selectedPresetId) ?? SAMPLE_WORKSPACES[0];

  const streamConnected = Boolean(accessToken) && streamReady;

  // Subscribe to OAuth-protected IDE SSE stream using Bearer fetch ReadableStream
  useEffect(() => {
    if (!accessToken) return;
    const abortCtrl = new AbortController();

    const applySsePayload = (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as IdeRealtimeEvent;
        setIdeEvents((prev) => {
          if (parsed.type === 'ide_ack') {
            const ackPayload = parsed.payload as {
              targetEventId: string;
              action: 'applied' | 'dismissed';
            };
            return prev.map((item) =>
              item.eventId === ackPayload.targetEventId
                ? { ...item, status: ackPayload.action }
                : item
            );
          }
          if (prev.some((item) => item.eventId === parsed.eventId)) {
            return prev;
          }
          return [parsed, ...prev].slice(0, 30);
        });
      } catch {
        // Ignore malformed SSE JSON frame
      }
    };

    const connectStream = async () => {
      try {
        const res = await fetch('/api/mcp/ide-stream?channel=default', {
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${accessToken}`,
          },
          signal: abortCtrl.signal,
        });
        if (!res.ok || !res.body) {
          setStreamReady(false);
          return;
        }
        setStreamReady(true);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(':')) continue;
            let eventName = 'message';
            let dataLine = '';
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (eventName === 'connected') {
              setStreamReady(true);
            } else if (dataLine) {
              applySsePayload(dataLine);
            }
          }
        }
      } catch {
        if (!abortCtrl.signal.aborted) {
          setStreamReady(false);
        }
      }
    };

    void connectStream();

    return () => {
      abortCtrl.abort();
    };
  }, [accessToken]);

  // Real-time synchronous diagnostic computation as the developer edits
  const audit = useMemo(() => runFullStaticAudit(dartCode, pubspecYaml), [dartCode, pubspecYaml]);
  const quickFixPreview = useMemo(() => applyDartQuickFixes(dartCode), [dartCode]);
  const diffLines = useMemo(
    () => (showDiffPreview ? buildLineDiffPreview(dartCode, quickFixPreview.code) : []),
    [dartCode, quickFixPreview.code, showDiffPreview]
  );

  const projectReport: FullProjectAnalysisReport = useMemo(() => {
    const filesMap: Record<string, string> = includeSampleProjectTree
      ? {
          ...extraProjectFiles,
          [activePreset.filePath]: dartCode,
        }
      : {
          [activePreset.filePath]: dartCode,
        };
    return analyzeFlutterProject(filesMap, pubspecYaml, compliancePattern);
  }, [
    activePreset.filePath,
    compliancePattern,
    dartCode,
    extraProjectFiles,
    includeSampleProjectTree,
    pubspecYaml,
  ]);

  const handleSelectPreset = useCallback((id: string) => {
    const preset = SAMPLE_WORKSPACES.find((w) => w.id === id);
    if (!preset) return;
    setSelectedPresetId(id);
    setDartCode(preset.dartCode);
    setPubspecYaml(preset.pubspecYaml);
    setShowDiffPreview(false);
    setFocusedLine(null);
    setAiReport(null);
    setAiError(null);
  }, []);

  useEffect(() => {
    if (!requestedPresetId) return;
    const t = setTimeout(() => {
      handleSelectPreset(requestedPresetId);
    }, 0);
    return () => clearTimeout(t);
  }, [requestedPresetId, handleSelectPreset]);

  const handleApplyQuickFixes = () => {
    if (quickFixPreview.appliedCount > 0) {
      setDartCode(quickFixPreview.code);
      setShowDiffPreview(false);
    }
  };

  const handleFocusDiagnosticLine = (line: number) => {
    setActiveFileTab('dart');
    setShowDiffPreview(false);
    setFocusedLine(line);
    const lines = dartCode.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    setTimeout(() => {
      const editorEl = document.getElementById('ide-code-buffer') as HTMLTextAreaElement | null;
      if (editorEl) {
        editorEl.focus();
        editorEl.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));
      }
    }, 20);
  };

  const handleAddProjectFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned.endsWith('.dart') || !cleaned.startsWith('lib/')) return;
    setExtraProjectFiles((prev) => ({
      ...prev,
      [cleaned]: `// ${cleaned}\nclass PlaceholderModel {\n  const PlaceholderModel(this.id);\n  final String id;\n}\n`,
    }));
    setIncludeSampleProjectTree(true);
    setNewFilePath('');
  };

  const handleTriggerMcpLivePush = async () => {
    if (!accessToken) return;
    setPushTestRunning(true);
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    };
    try {
      await Promise.all([
        fetch('/api/mcp', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 301,
            method: 'tools/call',
            params: {
              name: 'push_ide_code_suggestion',
              arguments: {
                channel: 'default',
                filePath: activePreset.filePath,
                startLine: 1,
                endLine: 3,
                title: 'Replace deprecated Color.withOpacity() & WillPopScope',
                rationale: 'Preserves wide-gamut color precision and Android 14+ predictive back navigation.',
                replacementCode: applyDartQuickFixes(dartCode).code,
                statePattern: targetStateManagement,
              },
            },
          }),
        }),
        fetch('/api/mcp', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 302,
            method: 'tools/call',
            params: {
              name: 'highlight_null_safety_issues',
              arguments: {
                channel: 'default',
                filePath: activePreset.filePath,
                dartCode,
              },
            },
          }),
        }),
        fetch('/api/mcp', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 303,
            method: 'tools/call',
            params: {
              name: 'stream_performance_tips',
              arguments: {
                channel: 'default',
                filePath: activePreset.filePath,
                widgetCode: dartCode,
              },
            },
          }),
        }),
      ]);
    } catch {
      // Errors handled silently via SSE connection status
    } finally {
      setPushTestRunning(false);
    }
  };

  const handleAckSuggestion = async (
    event: IdeRealtimeEvent,
    decision: 'applied' | 'dismissed',
    replacementCode?: string
  ) => {
    if (decision === 'applied' && replacementCode) {
      setDartCode(replacementCode);
    }
    if (!accessToken) return;
    try {
      await fetch('/api/mcp/ide-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          channel: 'default',
          action: 'ack',
          targetEventId: event.eventId,
          decision,
          filePath: activePreset.filePath,
        }),
      });
    } catch {
      setIdeEvents((prev) =>
        prev.map((item) => (item.eventId === event.eventId ? { ...item, status: decision } : item))
      );
    }
  };

  const handleClearStream = async () => {
    setIdeEvents([]);
    if (!accessToken) return;
    try {
      await fetch('/api/mcp/ide-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ channel: 'default', action: 'clear' }),
      });
    } catch {
      // Ignore clear error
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
  const filteredFindings =
    diagSeverityFilter === 'all'
      ? allFindings
      : allFindings.filter((d) => d.severity === diagSeverityFilter);
  const pendingSuggestions = ideEvents.filter(
    (e) => e.type === 'code_suggestion' && e.status === 'pending'
  ).length;
  const activeBufferText = activeFileTab === 'dart' ? dartCode : pubspecYaml;
  const bufferLines = activeBufferText.split('\n');
  const lineSeverityMap = new Map<number, FlutterDiagnostic['severity']>();
  if (activeFileTab === 'dart') {
    for (const d of audit.diagnostics) {
      const current = lineSeverityMap.get(d.line);
      if (!current || d.severity === 'error' || (d.severity === 'warning' && current === 'info')) {
        lineSeverityMap.set(d.line, d.severity);
      }
    }
  }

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
            Real-Time IDE Analyzer, MCP Stream &amp; UI Simulator
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Live AST-pattern diagnostics</span>
            <span aria-hidden="true">·</span>
            <span>Interactive iOS/Android preview</span>
            <span aria-hidden="true">·</span>
            <span className={streamConnected ? 'font-medium text-emerald-700' : 'text-amber-700'}>
              {streamConnected
                ? 'OAuth 2.1 SSE Stream Connected'
                : accessToken
                  ? 'Connecting SSE Stream...'
                  : 'OAuth 2.1 Required for Live Stream'}
            </span>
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
            <button
              type="button"
              onClick={() => setViewMode('project')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                viewMode === 'project'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" />
              <span className="tabular-nums">Project ({projectReport.overallScore}%)</span>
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

      {/* Main Content Area */}
      {viewMode === 'simulator' ? (
        <FlutterDeviceSimulator
          dartCode={dartCode}
          pubspecYaml={pubspecYaml}
          quickFixCount={quickFixPreview.appliedCount}
          onApplyQuickFixes={handleApplyQuickFixes}
          layout="expanded"
        />
      ) : viewMode === 'project' ? (
        <div className="space-y-6">
          {/* Project Analyzer Controls & Score Strip */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Project Architecture, pubspec.yaml &amp; BLoC/Riverpod Compliance
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Scans <code className="font-mono">lib/</code> directory structure, detects outdated or
                conflicting packages, and enforces Clean Architecture invariants.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeSampleProjectTree}
                  onChange={(e) => setIncludeSampleProjectTree(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                />
                <span>Include multi-file lib/ sample tree</span>
              </label>

              <select
                aria-label="Compliance pattern rule set"
                value={compliancePattern}
                onChange={(e) =>
                  setCompliancePattern(e.target.value as 'auto' | 'riverpod' | 'bloc')
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="auto">Compliance: Auto-Detect</option>
                <option value="riverpod">Enforce: Riverpod</option>
                <option value="bloc">Enforce: BLoC / Cubit</option>
              </select>
            </div>
          </div>

          {/* 3-Column Metrics */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>lib/ Architecture Scan</span>
                <FolderTree className="h-4 w-4 text-sky-700" />
              </div>
              <div className="mt-2 font-display text-lg font-bold text-slate-900">
                {projectReport.libScan.architectureStyle}
              </div>
              <div className="mt-1 text-xs text-slate-600 tabular-nums">
                {projectReport.libScan.totalDartFiles} Dart files ·{' '}
                {projectReport.libScan.features.length} features ·{' '}
                {projectReport.libScan.detectedStateManagement}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>pubspec.yaml Health</span>
                <Layers className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {projectReport.pubspecAudit.healthScore}%
              </div>
              <div className="mt-1 text-xs text-slate-600 tabular-nums">
                {projectReport.pubspecAudit.outdatedPackages.length} outdated ·{' '}
                {projectReport.pubspecAudit.conflictingPackages.length} conflicts · SDK{' '}
                {projectReport.pubspecAudit.sdkConstraint}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>
                  {projectReport.architectureCompliance.targetPattern.toUpperCase()} Compliance
                </span>
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {projectReport.architectureCompliance.complianceScore}%
              </div>
              <div className="mt-1 text-xs text-slate-600 tabular-nums">
                {projectReport.architectureCompliance.passedChecks} /{' '}
                {projectReport.architectureCompliance.totalChecks} invariants passed
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left: lib/ Tree Inventory & Layer Violations */}
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Scanned lib/ Directory Inventory
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {projectReport.libScan.inventory.length} files
                </span>
              </div>

              <form
                onSubmit={handleAddProjectFile}
                className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3"
              >
                <label htmlFor="add-lib-file-input" className="sr-only">
                  Add Dart file path under lib/
                </label>
                <input
                  id="add-lib-file-input"
                  type="text"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  placeholder="lib/features/profile/domain/user.dart"
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>Add Dart File</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200">
                {projectReport.libScan.inventory.map((entry) => {
                  const isCustomExtra =
                    entry.path !== activePreset.filePath && Boolean(extraProjectFiles[entry.path]);
                  return (
                    <div
                      key={entry.path}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs hover:bg-slate-50/70"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const content =
                            entry.path === activePreset.filePath
                              ? dartCode
                              : extraProjectFiles[entry.path];
                          if (content) {
                            setDartCode(content);
                            setActiveFileTab('dart');
                            setViewMode('diagnostics');
                          }
                        }}
                        className="min-w-0 text-left"
                      >
                        <div className="break-all font-mono font-medium text-sky-800 hover:underline">
                          {entry.path}
                        </div>
                        <div className="text-slate-500">
                          Layer: {entry.layer}
                          {entry.feature ? ` · Feature: ${entry.feature}` : ''}
                        </div>
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-500 tabular-nums">
                          {entry.lineCount} lines
                        </span>
                        {isCustomExtra && (
                          <button
                            type="button"
                            aria-label={`Remove ${entry.path}`}
                            onClick={() =>
                              setExtraProjectFiles((prev) => {
                                const next = { ...prev };
                                delete next[entry.path];
                                return next;
                              })
                            }
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {projectReport.libScan.findings.length > 0 && (
                <div className="border-t border-slate-200 bg-amber-50/50 p-4 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    Layer Boundary Findings
                  </div>
                  {projectReport.libScan.findings.map((f) => (
                    <div key={f.id} className="text-xs text-slate-700">
                      <span className="font-semibold text-red-700">{f.title}: </span>
                      {f.suggestion}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Outdated/Conflicting Packages & BLoC/Riverpod Compliance */}
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Outdated &amp; Conflicting Dependencies
                  </h3>
                </div>
                <div className="divide-y divide-slate-200 p-5 space-y-3">
                  {projectReport.pubspecAudit.outdatedPackages.length === 0 &&
                  projectReport.pubspecAudit.conflictingPackages.length === 0 &&
                  projectReport.pubspecAudit.findings.length === 0 ? (
                    <p className="text-xs text-emerald-700">
                      All declared packages align with modern Flutter 3.27+ baselines without conflicts.
                    </p>
                  ) : (
                    <>
                      {projectReport.pubspecAudit.conflictingPackages.map((c, idx) => (
                        <div key={idx} className="pt-2 first:pt-0 text-xs">
                          <div className="font-semibold text-red-700">{c.title}</div>
                          <p className="mt-0.5 text-slate-600">{c.recommendation}</p>
                        </div>
                      ))}
                      {projectReport.pubspecAudit.outdatedPackages.map((o) => (
                        <div key={o.name} className="pt-2 text-xs">
                          <div className="font-mono font-semibold text-amber-800">
                            {o.name}: {o.declaredConstraint} → {o.latestBaseline}
                          </div>
                          <p className="mt-0.5 text-slate-600">{o.reason}</p>
                        </div>
                      ))}
                      {projectReport.pubspecAudit.findings
                        .filter((f) => f.ruleId !== 'pubspec_outdated_package')
                        .map((f) => (
                          <div key={f.id} className="pt-2 text-xs">
                            <div className="font-semibold text-slate-900">{f.title}</div>
                            <p className="mt-0.5 text-slate-600">{f.suggestion}</p>
                          </div>
                        ))}
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    BLoC &amp; Riverpod Compliance Violations
                  </h3>
                </div>
                <div className="divide-y divide-slate-200">
                  {projectReport.architectureCompliance.violations.length === 0 ? (
                    <div className="p-5 text-xs text-emerald-700">
                      Zero architectural violations detected for{' '}
                      {projectReport.architectureCompliance.targetPattern.toUpperCase()}.
                    </div>
                  ) : (
                    projectReport.architectureCompliance.violations.map((v) => (
                      <div key={v.id} className="space-y-1 p-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-red-700">{v.title}</span>
                          <span className="font-mono text-slate-500">{v.filePath}</span>
                        </div>
                        <p className="text-slate-600">{v.explanation}</p>
                        <p className="text-sky-800">Fix: {v.suggestion}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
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

              <div className="flex flex-wrap items-center gap-1.5">
                {quickFixPreview.appliedCount > 0 && activeFileTab === 'dart' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowDiffPreview((prev) => !prev)}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        showDiffPreview
                          ? 'border-sky-500 bg-sky-950 text-sky-200'
                          : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <GitCompare className="h-3.5 w-3.5" />
                      <span>{showDiffPreview ? 'Edit Buffer' : 'Preview Diff'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyQuickFixes}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      <span className="tabular-nums">
                        Apply {quickFixPreview.appliedCount} Fix
                        {quickFixPreview.appliedCount > 1 ? 'es' : ''}
                      </span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(activeBufferText);
                      setCopiedBuffer(true);
                      setTimeout(() => setCopiedBuffer(false), 1500);
                    } catch {
                      // Ignore clipboard error
                    }
                  }}
                  aria-label="Copy current editor buffer"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  {copiedBuffer ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedBuffer ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPreset(selectedPresetId)}
                  aria-label="Reset buffer to preset"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/50 px-4 py-2 font-mono text-xs text-slate-400 tabular-nums">
              <span className="truncate">
                {activeFileTab === 'dart' ? activePreset.filePath : 'pubspec.yaml'} ·{' '}
                <span className="text-sky-300">{audit.detectedStateManagement}</span>
              </span>
              <span>
                {bufferLines.length} lines · {activeBufferText.length} chars
                {focusedLine ? ` · L${focusedLine}` : ''}
              </span>
            </div>

            {showDiffPreview && activeFileTab === 'dart' ? (
              <div className="flex max-h-[480px] min-h-[440px] flex-1 flex-col overflow-hidden bg-slate-950">
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/70 px-4 py-2 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-300">
                    Deterministic Quick-Fix Hunks ({quickFixPreview.appliedCount} rules)
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-red-400">
                      -{diffLines.filter((d) => d.type === 'removed').length} lines
                    </span>
                    <span className="text-emerald-400">
                      +{diffLines.filter((d) => d.type === 'added').length} lines
                    </span>
                  </div>
                </div>
                <div className="flex-1 overflow-auto p-3 font-mono text-xs leading-6">
                  {diffLines
                    .filter((entry, idx, arr) => {
                      if (entry.type !== 'same') return true;
                      return arr.slice(Math.max(0, idx - 2), idx + 3).some((n) => n.type !== 'same');
                    })
                    .map((entry, idx) => (
                      <div
                        key={`${entry.lineNumber}-${entry.type}-${idx}`}
                        className={`flex gap-3 px-2 ${
                          entry.type === 'removed'
                            ? 'bg-red-950/60 text-red-300'
                            : entry.type === 'added'
                              ? 'bg-emerald-950/60 text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        <span className="w-8 shrink-0 select-none text-right text-slate-600 tabular-nums">
                          {entry.lineNumber}
                        </span>
                        <span className="w-3 shrink-0 select-none">
                          {entry.type === 'removed' ? '-' : entry.type === 'added' ? '+' : ' '}
                        </span>
                        <span className="whitespace-pre-wrap break-all">{entry.text || ' '}</span>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              <div className="relative flex min-h-[440px] flex-1 overflow-auto bg-slate-950">
                <div
                  aria-hidden="true"
                  className="select-none border-r border-slate-800/80 bg-slate-950 px-2.5 py-4 text-right font-mono text-xs leading-6 text-slate-600 tabular-nums"
                >
                  {bufferLines.map((_, idx) => {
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
                                : ''
                        }`}
                      >
                        {lineNo}
                      </div>
                    );
                  })}
                </div>
                <label htmlFor="ide-code-buffer" className="sr-only">
                  {activeFileTab === 'dart' ? 'Dart source editor' : 'pubspec.yaml editor'}
                </label>
                <textarea
                  id="ide-code-buffer"
                  spellCheck={false}
                  value={activeBufferText}
                  onChange={(e) => {
                    setFocusedLine(null);
                    if (activeFileTab === 'dart') setDartCode(e.target.value);
                    else setPubspecYaml(e.target.value);
                  }}
                  className="min-h-[440px] w-full flex-1 resize-none bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
                />
              </div>
            )}

            {/* AI Engineering Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3">
              <span className="text-xs text-slate-400">
                Escalate buffer to Staff Engineer AI via MOMKEN Engine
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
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
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'error', label: 'Err' },
                      { id: 'warning', label: 'Warn' },
                      { id: 'info', label: 'Tip' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDiagSeverityFilter(f.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        diagSeverityFilter === f.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[500px] flex-1 divide-y divide-slate-200 overflow-y-auto">
                {filteredFindings.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-10 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                    <h3 className="mt-3 text-sm font-semibold text-slate-900">
                      {allFindings.length === 0
                        ? 'Zero Static Violations Detected'
                        : 'No Matches for Severity Filter'}
                    </h3>
                    <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                      {allFindings.length === 0
                        ? 'Dart 3 null safety, lifecycle disposal, and pubspec constraints pass MOMKEN baseline checks.'
                        : 'Switch back to All to inspect remaining findings.'}
                    </p>
                  </div>
                ) : (
                  filteredFindings.map((diag) => (
                    <button
                      key={diag.id}
                      type="button"
                      onClick={() => handleFocusDiagnosticLine(diag.line)}
                      className="w-full space-y-1.5 p-4 text-left transition-colors hover:bg-sky-50/50"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        {renderSeverity(diag.severity)}
                        <div className="flex items-center gap-2 font-mono text-slate-500 tabular-nums">
                          <span>{diag.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-sky-800">Line {diag.line}</span>
                        </div>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{diag.title}</h3>
                      <p className="text-xs leading-relaxed text-slate-600">{diag.explanation}</p>
                      <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-800">
                        <span className="font-semibold text-sky-800">Fix: </span>
                        {diag.suggestion}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">rule: {diag.ruleId}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Real-Time MCP LLM Push Stream Feed (receives live SSE events from /api/mcp/ide-stream) */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Radio className={`h-4 w-4 shrink-0 ${streamConnected ? 'text-emerald-600' : 'text-slate-400'}`} />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Real-Time MCP Editor Push Stream
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                · {ideEvents.length} events · {pendingSuggestions} pending patches
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Connected LLMs stream live code suggestions, null-safety highlights, and performance
              optimization tips via <code className="font-mono">/api/mcp/ide-stream</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pushTestRunning || !accessToken}
              onClick={handleTriggerMcpLivePush}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{pushTestRunning ? 'Streaming via MCP...' : 'Simulate MCP LLM Push'}</span>
            </button>
            {ideEvents.length > 0 && (
              <button
                type="button"
                onClick={handleClearStream}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-slate-200 p-4">
          <McpOAuthBanner
            accessToken={accessToken}
            scopes={oauthScopes}
            onAuthorized={onAuthorized}
            onRevoke={onRevokeOAuth}
          />
        </div>

        <div className="divide-y divide-slate-200">
          {ideEvents.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Waiting for incoming MCP push events (<code className="font-mono">push_ide_code_suggestion</code>,{' '}
              <code className="font-mono">highlight_null_safety_issues</code>,{' '}
              <code className="font-mono">stream_performance_tips</code>). Click{' '}
              <strong>Simulate MCP LLM Push</strong> or invoke an MCP tool externally.
            </div>
          ) : (
            ideEvents.map((evt) => {
              if (evt.type === 'code_suggestion') {
                const payload = evt.payload as CodeSuggestionPayload;
                return (
                  <div key={evt.eventId} className="space-y-2 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                        <Wand2 className="h-4 w-4 shrink-0 text-sky-700" />
                        <span className="font-semibold text-slate-900">{payload.title}</span>
                        <span className="break-all font-mono text-slate-500">
                          {payload.filePath} · L{payload.startLine}–{payload.endLine}
                        </span>
                      </div>

                      {evt.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleAckSuggestion(evt, 'applied', payload.replacementCode)
                            }
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Apply to Editor</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAckSuggestion(evt, 'dismissed')}
                            className="whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-xs font-semibold text-emerald-700">
                          {evt.status === 'applied' ? 'Applied to Buffer' : 'Dismissed'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{payload.rationale}</p>
                    <pre className="max-h-36 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-200">
                      {payload.replacementCode}
                    </pre>
                  </div>
                );
              }

              if (evt.type === 'null_safety_highlight') {
                const payload = evt.payload as NullSafetyHighlightPayload;
                return (
                  <div key={evt.eventId} className="space-y-2 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                        <span className="font-semibold text-slate-900">
                          Null Safety Highlights ({payload.issues.length})
                        </span>
                      </div>
                      <span className="break-all font-mono text-slate-500">{payload.filePath}</span>
                    </div>
                    {payload.issues.length === 0 ? (
                      <p className="text-xs text-emerald-700">No null-safety hazards detected.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {payload.issues.map((issue, i) => (
                          <div key={i} className="rounded-md bg-slate-50 px-3 py-2 text-xs">
                            <span className="font-mono font-semibold text-amber-800">
                              Line {issue.line} · {issue.ruleId}:{' '}
                            </span>
                            <span className="text-slate-800">{issue.title} — </span>
                            <span className="text-sky-800">{issue.fixHint}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              if (evt.type === 'performance_tip') {
                const payload = evt.payload as PerformanceTipPayload;
                return (
                  <div key={evt.eventId} className="flex flex-wrap items-start justify-between gap-3 p-5 text-xs">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Zap className="h-4 w-4 shrink-0 text-sky-700" />
                        <span className="font-semibold text-slate-900">{payload.title}</span>
                        <span className="font-mono text-slate-500">
                          Tip {payload.tipIndex}/{payload.totalTips} · {payload.impact} Impact
                        </span>
                      </div>
                      <p className="text-slate-600">{payload.recommendation}</p>
                    </div>
                    <span className="break-all font-mono text-slate-500">
                      {payload.filePath}
                      {payload.line ? `:L${payload.line}` : ''}
                    </span>
                  </div>
                );
              }

              return null;
            })
          )}
        </div>
      </section>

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
