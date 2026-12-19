'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FilePlus2,
  FlaskConical,
  FolderTree,
  GitBranch,
  GitCompare,
  History,
  Info,
  Layers,
  Link2,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SplitSquareHorizontal,
  Stethoscope,
  Trash2,
  Upload,
  Wand2,
  X,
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
  analyzePubspecUpgrades,
  applyPubspecUpgrades,
  FullProjectAnalysisReport,
} from '@/lib/project-analyzer';
import { buildLineDiffPreview } from '@/lib/workbench-helpers';
import type { OAuthSessionCredentials } from '@/lib/browser-pkce';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import {
  buildMultiFileTreeFromPreset,
  exportWorkspaceAsZipBytes,
  formatProjectCiQualityReportMarkdown,
  generateGithubActionsWorkflowYaml,
  importWorkspaceFromZipBytes,
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  normalizeFlutterFilePath,
  pathToFileDocId,
  toProjectFilesMap,
  type LocalWorkspaceRevision,
  type WorkspaceFileNode,
} from '@/lib/workspace-files';
import {
  createCloudWorkspaceBatch,
  createSharedProjectSnapshot,
  deleteCloudWorkspaceRevision,
  saveCloudIdeEvent,
  saveCloudQualityReport,
  saveCloudWorkspaceRevision,
  saveCloudWorkspaceSnapshot,
  subscribeCloudIdeEvents,
  subscribeUserWorkspaces,
  subscribeWorkspaceFiles,
  subscribeWorkspaceRevisions,
  updateCloudIdeEventStatus,
  type CloudWorkspace,
  type CloudWorkspaceRevision,
} from '@/lib/cloud-workspaces';
import type { IdeWorkspaceViewMode } from '@/lib/workbench-types';
import { useI18n } from '@/lib/i18n';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import FlutterDeviceSimulator from './FlutterDeviceSimulator';
import McpOAuthBanner from './McpOAuthBanner';
import RemoteFlutterTestPanel from './RemoteFlutterTestPanel';

export type { IdeWorkspaceViewMode };

interface IdeLiveBridgeProps {
  viewMode?: IdeWorkspaceViewMode;
  onChangeViewMode?: (mode: IdeWorkspaceViewMode) => void;
  requestedPresetId?: string | null;
  accessToken?: string | null;
  oauthScopes?: string[];
  onAuthorized?: (creds: OAuthSessionCredentials) => void;
  onRevokeOAuth?: () => Promise<void> | void;
  workspaceName?: string;
  onWorkspaceNameChange?: React.Dispatch<React.SetStateAction<string>>;
  workspaceFiles?: WorkspaceFileNode[];
  onWorkspaceFilesChange?: React.Dispatch<React.SetStateAction<WorkspaceFileNode[]>>;
  activeFilePath?: string;
  onActiveFilePathChange?: React.Dispatch<React.SetStateAction<string>>;
  targetStateManagement?: 'riverpod' | 'bloc';
  onTargetStateManagementChange?: React.Dispatch<React.SetStateAction<'riverpod' | 'bloc'>>;
  initialPubspecYaml?: string;
  onPubspecYamlChange?: React.Dispatch<React.SetStateAction<string>>;
  externalNotice?: string | null;
  onClearExternalNotice?: () => void;
}

function computeWorkspaceFingerprint(
  workspaceName: string,
  pubspecYaml: string,
  files: WorkspaceFileNode[]
): string {
  return `${workspaceName}::${pubspecYaml.length}::${pubspecYaml}::${files
    .map((f) => `${f.path}:${f.content.length}:${f.content}`)
    .join('|')}`;
}

export default function IdeLiveBridge({
  viewMode: controlledViewMode,
  onChangeViewMode,
  requestedPresetId = null,
  accessToken = null,
  oauthScopes = [],
  onAuthorized = () => {},
  onRevokeOAuth = () => {},
  workspaceName: controlledWorkspaceName,
  onWorkspaceNameChange,
  workspaceFiles: controlledWorkspaceFiles,
  onWorkspaceFilesChange,
  activeFilePath: controlledActiveFilePath,
  onActiveFilePathChange,
  targetStateManagement: controlledTargetStateManagement,
  onTargetStateManagementChange,
  initialPubspecYaml,
  onPubspecYamlChange,
  externalNotice = null,
  onClearExternalNotice,
}: IdeLiveBridgeProps = {}) {
  const { user, signInWithGoogle } = useFirebaseAuth();
  const { t } = useI18n();
  const [internalViewMode, setInternalViewMode] = useState<IdeWorkspaceViewMode>('split');
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onChangeViewMode ?? setInternalViewMode;

  const [selectedPresetId, setSelectedPresetId] = useState(SAMPLE_WORKSPACES[0].id);
  const [internalWorkspaceName, setInternalWorkspaceName] = useState(SAMPLE_WORKSPACES[0].label);
  const workspaceName = controlledWorkspaceName ?? internalWorkspaceName;
  const setWorkspaceName = onWorkspaceNameChange ?? setInternalWorkspaceName;

  const [activeFileTab, setActiveFileTab] = useState<'dart' | 'pubspec'>('dart');
  const [internalWorkspaceFiles, setInternalWorkspaceFiles] = useState<WorkspaceFileNode[]>(() =>
    buildMultiFileTreeFromPreset(SAMPLE_WORKSPACES[0])
  );
  const workspaceFiles = controlledWorkspaceFiles ?? internalWorkspaceFiles;
  const setWorkspaceFiles = onWorkspaceFilesChange ?? setInternalWorkspaceFiles;

  const [internalActiveFilePath, setInternalActiveFilePath] = useState(SAMPLE_WORKSPACES[0].filePath);
  const activeFilePath = controlledActiveFilePath ?? internalActiveFilePath;
  const setActiveFilePath = onActiveFilePathChange ?? setInternalActiveFilePath;

  const [internalPubspecYaml, setInternalPubspecYaml] = useState(
    () => initialPubspecYaml ?? SAMPLE_WORKSPACES[0].pubspecYaml
  );
  const pubspecYaml = initialPubspecYaml ?? internalPubspecYaml;
  const setPubspecYaml = onPubspecYamlChange ?? setInternalPubspecYaml;

  const [internalTargetStateManagement, setInternalTargetStateManagement] = useState<'riverpod' | 'bloc'>('riverpod');
  const targetStateManagement = controlledTargetStateManagement ?? internalTargetStateManagement;
  const setTargetStateManagement = onTargetStateManagementChange ?? setInternalTargetStateManagement;

  const [showDiffPreview, setShowDiffPreview] = useState(false);
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const [diagSeverityFilter, setDiagSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [copiedBuffer, setCopiedBuffer] = useState(false);

  // Multi-file tree inline create/rename state
  const [newTreeFilePath, setNewTreeFilePath] = useState('lib/features/profile/domain/user.dart');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [fileTreeError, setFileTreeError] = useState<string | null>(null);

  // Cloud Firestore workspace sync state
  const [cloudWorkspaces, setCloudWorkspaces] = useState<CloudWorkspace[]>([]);
  const [activeCloudWorkspaceId, setActiveCloudWorkspaceId] = useState<string | null>(null);
  const [knownCloudFileIds, setKnownCloudFileIds] = useState<string[]>([]);
  const [cloudDirty, setCloudDirty] = useState(false);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [sharingSnapshot, setSharingSnapshot] = useState(false);
  const [mcpSyncing, setMcpSyncing] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [mcpMirrorVersion, setMcpMirrorVersion] = useState<number | null>(null);

  // GitHub Public Repo Importer state
  const [showGithubImporter, setShowGithubImporter] = useState(false);
  const [githubRepoUrl, setGithubRepoUrl] = useState('flutter/samples');
  const [githubBranch, setGithubBranch] = useState('');
  const [githubImporting, setGithubImporting] = useState(false);

  // Snapshot Version History & Rollback state
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [checkpointNote, setCheckpointNote] = useState('');
  const [localRevisions, setLocalRevisions] = useState<LocalWorkspaceRevision[]>([]);
  const [cloudRevisions, setCloudRevisions] = useState<CloudWorkspaceRevision[]>([]);
  const [savingRevision, setSavingRevision] = useState(false);

  // GitHub Actions CI/CD generator state
  const [ciIncludeGolden, setCiIncludeGolden] = useState(true);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const syncedCloudEventsRef = useRef<Set<string>>(new Set());
  const userIdRef = useRef<string | null>(user?.uid ?? null);
  const activeCloudWsIdRef = useRef<string | null>(activeCloudWorkspaceId);
  const lastSyncedFingerprintRef = useRef<string>('');
  const autoSyncEnabledRef = useRef<boolean>(autoSyncEnabled);
  const pullFromMcpRef = useRef<((silent?: boolean) => Promise<void>) | null>(null);

  // Real-time SSE stream from connected MCP server / LLMs (Bearer-authenticated)
  const [streamReady, setStreamReady] = useState(false);
  const [ideEvents, setIdeEvents] = useState<IdeRealtimeEvent[]>([]);
  const [pushTestRunning, setPushTestRunning] = useState(false);

  // Project tree compliance mode state
  const [compliancePattern, setCompliancePattern] = useState<'auto' | 'riverpod' | 'bloc'>('auto');

  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const activePreset =
    SAMPLE_WORKSPACES.find((w) => w.id === selectedPresetId) ?? SAMPLE_WORKSPACES[0];

  const activeFileNode =
    workspaceFiles.find((f) => f.path === activeFilePath) ?? workspaceFiles[0];
  const dartCode = activeFileNode?.content ?? '';

  const setDartCode = useCallback(
    (nextCode: string) => {
      setWorkspaceFiles((prev) =>
        prev.map((f) => (f.path === activeFileNode?.path ? { ...f, content: nextCode } : f))
      );
      setCloudDirty(true);
    },
    [activeFileNode?.path, setWorkspaceFiles]
  );

  // Subscribe to Cloud Firestore workspaces when signed in
  useEffect(() => {
    if (!user) return;
    const unsub = subscribeUserWorkspaces(
      user.uid,
      (list) => setCloudWorkspaces(list),
      () => {}
    );
    return () => unsub();
  }, [user]);

  // Subscribe to active cloud workspace file tree changes (sync across phone & desktop)
  useEffect(() => {
    if (!user || !activeCloudWorkspaceId) return;
    const unsub = subscribeWorkspaceFiles(
      activeCloudWorkspaceId,
      (files) => {
        if (files.length === 0) return;
        setKnownCloudFileIds(files.map((f) => f.id));
        setWorkspaceFiles(files);
        setActiveFilePath((curr) =>
          files.some((f) => f.path === curr) ? curr : files[0].path
        );
        setCloudDirty(false);
      },
      () => {}
    );
    return () => unsub();
  }, [user, activeCloudWorkspaceId, setWorkspaceFiles, setActiveFilePath]);

  // Keep refs & parent pubspec observer synchronized
  useEffect(() => {
    userIdRef.current = user?.uid ?? null;
    activeCloudWsIdRef.current = activeCloudWorkspaceId;
  }, [user?.uid, activeCloudWorkspaceId]);

  useEffect(() => {
    autoSyncEnabledRef.current = autoSyncEnabled;
  }, [autoSyncEnabled]);

  // Load local snapshot revisions when workspace scope changes
  const localRevisionStorageKey = `momken.workspace.revisions.v1.${activeCloudWorkspaceId || selectedPresetId}`;
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(localRevisionStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalWorkspaceRevision[];
          if (Array.isArray(parsed)) {
            setLocalRevisions(parsed.slice(0, 15));
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }
      setLocalRevisions([]);
    }, 0);
    return () => clearTimeout(timer);
  }, [localRevisionStorageKey]);

  // Subscribe to Cloud Firestore workspace revisions when signed in to a cloud workspace
  useEffect(() => {
    if (!user || !activeCloudWorkspaceId) {
      const t = setTimeout(() => setCloudRevisions([]), 0);
      return () => clearTimeout(t);
    }
    const unsub = subscribeWorkspaceRevisions(
      activeCloudWorkspaceId,
      (revs) => setCloudRevisions(revs),
      () => {}
    );
    return () => unsub();
  }, [user, activeCloudWorkspaceId]);

  // Subscribe to Firestore-synced ideEvents for the active cloud workspace
  useEffect(() => {
    if (!user || !activeCloudWorkspaceId) return;
    syncedCloudEventsRef.current.clear();
    const unsub = subscribeCloudIdeEvents(
      activeCloudWorkspaceId,
      (cloudEvents) => {
        for (const ev of cloudEvents) {
          syncedCloudEventsRef.current.add(ev.eventId);
        }
        setIdeEvents((prev) => {
          const map = new Map<string, IdeRealtimeEvent>();
          for (const ev of cloudEvents) map.set(ev.eventId, ev);
          for (const ev of prev) {
            if (!map.has(ev.eventId)) map.set(ev.eventId, ev);
          }
          return Array.from(map.values())
            .sort((a, b) => b.seq - a.seq)
            .slice(0, 40);
        });
      },
      () => {}
    );
    return () => unsub();
  }, [user, activeCloudWorkspaceId]);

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
          const uid = userIdRef.current;
          const wsId = activeCloudWsIdRef.current;
          if (uid && wsId && !syncedCloudEventsRef.current.has(parsed.eventId)) {
            syncedCloudEventsRef.current.add(parsed.eventId);
            void saveCloudIdeEvent(uid, wsId, parsed).catch(() => {});
          }
          if (
            autoSyncEnabledRef.current &&
            parsed.type === 'code_suggestion' &&
            (parsed.payload as { sourceClient?: string })?.sourceClient === 'mcp-workspace-tool'
          ) {
            void pullFromMcpRef.current?.(true);
          }
          return [parsed, ...prev].slice(0, 40);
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
    const filesMap = toProjectFilesMap(workspaceFiles);
    if (activeFileNode?.language === 'dart') {
      filesMap[activeFileNode.path] = dartCode;
    }
    return analyzeFlutterProject(filesMap, pubspecYaml, compliancePattern);
  }, [activeFileNode, compliancePattern, dartCode, pubspecYaml, workspaceFiles]);

  const pubspecUpgradeReport = useMemo(() => analyzePubspecUpgrades(pubspecYaml), [pubspecYaml]);

  const generatedCiWorkflow = useMemo(
    () =>
      generateGithubActionsWorkflowYaml({
        workspaceName,
        pubspecYaml,
        files: workspaceFiles,
        includeGoldenTests: ciIncludeGolden,
      }),
    [ciIncludeGolden, pubspecYaml, workspaceFiles, workspaceName]
  );

  const persistLocalRevision = useCallback(
    (
      label: string,
      source: LocalWorkspaceRevision['source'],
      overrideState?: {
        workspaceName: string;
        activeFilePath: string;
        pubspecYaml: string;
        files: WorkspaceFileNode[];
      }
    ) => {
      const targetName = overrideState?.workspaceName ?? workspaceName;
      const targetPath = overrideState?.activeFilePath ?? activeFilePath;
      const targetPubspec = overrideState?.pubspecYaml ?? pubspecYaml;
      const targetFiles = overrideState?.files ?? workspaceFiles;

      const rev: LocalWorkspaceRevision = {
        id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        label: label.trim() || 'Workspace Checkpoint',
        source,
        workspaceName: targetName,
        activeFilePath: targetPath,
        pubspecYaml: targetPubspec,
        files: targetFiles.map((f) => ({ ...f })),
        fileCount: targetFiles.length,
        overallScore: projectReport.overallScore,
        createdAtMs: Date.now(),
      };

      setLocalRevisions((prev) => {
        const next = [rev, ...prev].slice(0, 15);
        try {
          window.localStorage.setItem(localRevisionStorageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [activeFilePath, localRevisionStorageKey, projectReport.overallScore, pubspecYaml, workspaceFiles, workspaceName]
  );

  const handleSaveCheckpoint = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const label = checkpointNote.trim() || `Checkpoint (${workspaceFiles.length} files · ${projectReport.overallScore}%)`;
    setSavingRevision(true);
    try {
      persistLocalRevision(label, 'manual');
      if (user && activeCloudWorkspaceId) {
        await saveCloudWorkspaceRevision(user.uid, activeCloudWorkspaceId, {
          label,
          source: 'manual',
          activeFilePath,
          pubspecYaml,
          files: workspaceFiles,
          overallScore: projectReport.overallScore,
        });
      }
      setCheckpointNote('');
      setCloudNotice(`Saved checkpoint "${label}".`);
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Failed to save cloud revision.');
    } finally {
      setSavingRevision(false);
    }
  };

  const handleRollbackRevision = async (rev: {
    label: string;
    workspaceName?: string;
    activeFilePath: string;
    pubspecYaml: string;
    files: WorkspaceFileNode[];
  }) => {
    persistLocalRevision(`Before rollback to "${rev.label}"`, 'rollback');
    const safeFiles = rev.files.filter((f) => isSafeFlutterFilePath(f.path));
    if (safeFiles.length > 0) {
      setWorkspaceFiles(safeFiles);
      const nextActive = safeFiles.some((f) => f.path === rev.activeFilePath)
        ? rev.activeFilePath
        : safeFiles[0].path;
      setActiveFilePath(nextActive);
    }
    if (rev.pubspecYaml.trim()) {
      setPubspecYaml(rev.pubspecYaml);
    }
    if (rev.workspaceName?.trim()) {
      setWorkspaceName(rev.workspaceName);
    }
    setActiveFileTab('dart');
    setShowDiffPreview(false);
    setCloudDirty(true);
    setCloudNotice(`Rolled back workspace to "${rev.label}".`);
  };

  const handleDeleteLocalRevision = (revId: string) => {
    setLocalRevisions((prev) => {
      const next = prev.filter((r) => r.id !== revId);
      try {
        window.localStorage.setItem(localRevisionStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleSelectPreset = useCallback((id: string) => {
    const preset = SAMPLE_WORKSPACES.find((w) => w.id === id);
    if (!preset) return;
    setSelectedPresetId(id);
    setWorkspaceName(preset.label);
    setActiveCloudWorkspaceId(null);
    setKnownCloudFileIds([]);
    setWorkspaceFiles(buildMultiFileTreeFromPreset(preset));
    setActiveFilePath(preset.filePath);
    setPubspecYaml(preset.pubspecYaml);
    setShowDiffPreview(false);
    setFocusedLine(null);
    setAiReport(null);
    setAiError(null);
    setCloudDirty(false);
    setCloudNotice(null);
  }, [setWorkspaceName, setWorkspaceFiles, setActiveFilePath, setPubspecYaml]);

  useEffect(() => {
    if (!requestedPresetId) return;
    const t = setTimeout(() => {
      handleSelectPreset(requestedPresetId);
    }, 0);
    return () => clearTimeout(t);
  }, [requestedPresetId, handleSelectPreset]);

  const handleImportGithubRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubRepoUrl.trim()) return;
    setGithubImporting(true);
    setCloudNotice(null);
    onClearExternalNotice?.();
    try {
      const res = await fetch('/api/github-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: githubRepoUrl.trim(),
          branch: githubBranch.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        repoFullName?: string;
        branch?: string;
        workspaceName?: string;
        pubspecYaml?: string;
        targetStateManagement?: 'riverpod' | 'bloc';
        files?: WorkspaceFileNode[];
        skippedCount?: number;
      };
      if (!res.ok || !Array.isArray(data.files) || data.files.length === 0) {
        setCloudNotice(data.error || 'GitHub repository import returned no Flutter files.');
        return;
      }

      persistLocalRevision(`Before GitHub import (${data.repoFullName ?? 'repo'})`, 'manual');
      setWorkspaceName(data.workspaceName || data.repoFullName || 'GitHub Flutter App');
      if (data.pubspecYaml) {
        setPubspecYaml(data.pubspecYaml);
      }
      if (data.targetStateManagement) {
        setTargetStateManagement(data.targetStateManagement);
      }
      setWorkspaceFiles(data.files);
      const firstDart = data.files.find((f) => f.language === 'dart') ?? data.files[0];
      if (firstDart) {
        setActiveFilePath(firstDart.path);
      }
      setActiveFileTab('dart');
      setShowGithubImporter(false);
      setCloudDirty(true);
      setCloudNotice(
        `Imported ${data.files.length} files from ${data.repoFullName} (${data.branch})${
          data.skippedCount ? ` · ${data.skippedCount} extra files omitted` : ''
        }.`
      );
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Network error importing GitHub repository.');
    } finally {
      setGithubImporting(false);
    }
  };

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

  const handleCreateTreeFile = (e: React.FormEvent) => {
    e.preventDefault();
    setFileTreeError(null);
    const cleaned = normalizeFlutterFilePath(newTreeFilePath);
    if (!isSafeFlutterFilePath(cleaned)) {
      setFileTreeError('Path must be relative (e.g. lib/features/cart/cart_page.dart or test/cart_test.dart).');
      return;
    }
    if (workspaceFiles.some((f) => f.path === cleaned)) {
      setActiveFilePath(cleaned);
      setActiveFileTab('dart');
      return;
    }
    const stubContent = cleaned.endsWith('.dart')
      ? `import 'package:flutter/material.dart';\n\nclass NewFeatureWidget extends StatelessWidget {\n  const NewFeatureWidget({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return const Scaffold(\n      body: Center(child: Text('${cleaned.split('/').pop()}')),\n    );\n  }\n}\n`
      : `# ${cleaned}\n`;
    const newNode: WorkspaceFileNode = {
      id: pathToFileDocId(cleaned),
      path: cleaned,
      content: stubContent,
      language: inferLanguageFromPath(cleaned),
    };
    setWorkspaceFiles((prev) => [...prev, newNode].sort((a, b) => a.path.localeCompare(b.path)));
    setActiveFilePath(cleaned);
    setActiveFileTab('dart');
    setCloudDirty(true);
    setNewTreeFilePath('');
  };

  const handleConfirmRenameFile = (oldPath: string) => {
    setFileTreeError(null);
    const nextPath = normalizeFlutterFilePath(renameDraft);
    if (!isSafeFlutterFilePath(nextPath)) {
      setFileTreeError('Invalid Flutter file path.');
      return;
    }
    if (nextPath !== oldPath && workspaceFiles.some((f) => f.path === nextPath)) {
      setFileTreeError('A file already exists at that path.');
      return;
    }
    setWorkspaceFiles((prev) =>
      prev
        .map((f) =>
          f.path === oldPath
            ? {
                ...f,
                id: pathToFileDocId(nextPath),
                path: nextPath,
                language: inferLanguageFromPath(nextPath),
              }
            : f
        )
        .sort((a, b) => a.path.localeCompare(b.path))
    );
    if (activeFilePath === oldPath) {
      setActiveFilePath(nextPath);
    }
    setRenamingPath(null);
    setCloudDirty(true);
  };

  const handleDeleteTreeFile = (targetPath: string) => {
    if (workspaceFiles.length <= 1) {
      setFileTreeError('Workspace must keep at least one source file.');
      return;
    }
    const next = workspaceFiles.filter((f) => f.path !== targetPath);
    setWorkspaceFiles(next);
    if (activeFilePath === targetPath && next[0]) {
      setActiveFilePath(next[0].path);
    }
    setCloudDirty(true);
  };

  const handleExportZip = async () => {
    const bytes = await exportWorkspaceAsZipBytes({
      workspaceName,
      files: workspaceFiles,
      pubspecYaml,
    });
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = workspaceName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'momken_flutter';
    link.download = `${slug}.zip`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportZipFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileTreeError(null);
    if (file.size > 10 * 1024 * 1024) {
      setCloudNotice('Zip import skipped: file exceeds 10MB upload limit.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const result = await importWorkspaceFromZipBytes(buffer);
      if (result.files.length === 0 && !result.pubspecYaml) {
        setCloudNotice('No supported Flutter files (.dart, .yaml, .md) found in archive.');
        return;
      }
      if (result.workspaceName) {
        setWorkspaceName(result.workspaceName);
      }
      if (result.pubspecYaml) {
        setPubspecYaml(result.pubspecYaml);
      }
      if (result.files.length > 0) {
        setWorkspaceFiles((prev) => {
          const map = new Map<string, WorkspaceFileNode>();
          for (const existing of prev) map.set(existing.path, existing);
          for (const incoming of result.files) map.set(incoming.path, incoming);
          return Array.from(map.values())
            .sort((a, b) => a.path.localeCompare(b.path))
            .slice(0, 60);
        });
        setActiveFilePath(result.files[0].path);
        setActiveFileTab('dart');
      }
      setCloudDirty(true);
      const warnSuffix =
        result.warnings.length > 0 ? ` (${result.warnings[0]})` : '';
      setCloudNotice(
        `Imported ${result.files.length} file${result.files.length === 1 ? '' : 's'}${result.pubspecYaml ? ' + pubspec.yaml' : ''} from ${file.name}${warnSuffix}`
      );
    } catch (err) {
      setCloudNotice(err instanceof Error ? `Zip import failed: ${err.message}` : 'Failed to read zip archive.');
    }
  };

  const pushWorkspaceToMcpMirror = useCallback(async () => {
    if (!accessToken) return;
    const fp = computeWorkspaceFingerprint(workspaceName, pubspecYaml, workspaceFiles);
    const res = await fetch('/api/workspaces/sync?channel=default', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        workspaceName,
        pubspecYaml,
        files: workspaceFiles.map((f) => ({ path: f.path, content: f.content })),
      }),
    });
    if (res.ok) {
      lastSyncedFingerprintRef.current = fp;
      const body = (await res.json()) as { workspace?: { version?: number } };
      if (typeof body?.workspace?.version === 'number') {
        setMcpMirrorVersion(body.workspace.version);
      }
    }
  }, [accessToken, workspaceName, pubspecYaml, workspaceFiles]);

  const handlePullFromMcpWorkspace = useCallback(
    async (silent = false) => {
      if (!accessToken) return;
      if (!silent) setMcpSyncing(true);
      try {
        const res = await fetch('/api/workspaces/sync?channel=default', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) {
          if (!silent) {
            setCloudNotice('Could not reach MCP workspace mirror (verify OAuth scope mcp:ide).');
          }
          return;
        }
        const raw = (await res.json()) as {
          workspace?: {
            name?: string;
            workspaceName?: string;
            pubspecYaml?: string;
            files?: Array<{ path: string; content: string }>;
            version?: number;
          };
          name?: string;
          workspaceName?: string;
          pubspecYaml?: string;
          files?: Array<{ path: string; content: string }>;
          version?: number;
        };
        const ws = raw.workspace ?? raw;
        let nextFiles = workspaceFiles;
        let nextPubspec = pubspecYaml;
        let nextName = workspaceName;

        if (Array.isArray(ws.files) && ws.files.length > 0) {
          const safeFiles: WorkspaceFileNode[] = ws.files
            .filter((f) => isSafeFlutterFilePath(f.path))
            .map((f) => ({
              id: pathToFileDocId(f.path),
              path: f.path,
              content: f.content,
              language: inferLanguageFromPath(f.path),
            }))
            .sort((a, b) => a.path.localeCompare(b.path));
          if (safeFiles.length > 0) {
            nextFiles = safeFiles;
            setWorkspaceFiles(safeFiles);
            setActiveFilePath((curr) =>
              safeFiles.some((f) => f.path === curr) ? curr : safeFiles[0].path
            );
          }
        }
        if (typeof ws.pubspecYaml === 'string' && ws.pubspecYaml.trim()) {
          nextPubspec = ws.pubspecYaml;
          setPubspecYaml(ws.pubspecYaml);
        }
        const resolvedName = ws.name || ws.workspaceName;
        if (typeof resolvedName === 'string' && resolvedName.trim()) {
          nextName = resolvedName;
          setWorkspaceName(resolvedName);
        }
        if (typeof ws.version === 'number') {
          setMcpMirrorVersion(ws.version);
        }

        lastSyncedFingerprintRef.current = computeWorkspaceFingerprint(
          nextName,
          nextPubspec,
          nextFiles
        );
        if (silent) {
          persistLocalRevision(`MCP Auto-Sync (v${ws.version ?? 'live'})`, 'mcp_patch', {
            workspaceName: nextName,
            activeFilePath: nextFiles[0]?.path ?? activeFilePath,
            pubspecYaml: nextPubspec,
            files: nextFiles,
          });
        }
        setCloudDirty(true);
        setCloudNotice(
          `${silent ? 'Auto-synced' : 'Pulled'} ${nextFiles.length} workspace files from MCP mirror${
            typeof ws.version === 'number' ? ` (v${ws.version})` : ''
          }.`
        );
      } catch {
        if (!silent) {
          setCloudNotice('Failed to pull MCP workspace mirror.');
        }
      } finally {
        if (!silent) setMcpSyncing(false);
      }
    },
    [
      accessToken,
      activeFilePath,
      persistLocalRevision,
      pubspecYaml,
      setActiveFilePath,
      setPubspecYaml,
      setWorkspaceFiles,
      setWorkspaceName,
      workspaceFiles,
      workspaceName,
    ]
  );

  useEffect(() => {
    pullFromMcpRef.current = handlePullFromMcpWorkspace;
  }, [handlePullFromMcpWorkspace]);

  // Debounced bidirectional auto-sync: pushes local workspace edits to MCP mirror when changed
  useEffect(() => {
    if (!autoSyncEnabled || !accessToken) return;
    const fp = computeWorkspaceFingerprint(workspaceName, pubspecYaml, workspaceFiles);
    if (fp === lastSyncedFingerprintRef.current) return;

    const timer = setTimeout(() => {
      void pushWorkspaceToMcpMirror().catch(() => {});
    }, 1400);
    return () => clearTimeout(timer);
  }, [accessToken, autoSyncEnabled, pubspecYaml, pushWorkspaceToMcpMirror, workspaceFiles, workspaceName]);

  const handleShareSnapshot = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSharingSnapshot(true);
    setShareCopied(false);
    try {
      const md = formatProjectCiQualityReportMarkdown({
        workspaceName,
        report: projectReport,
        dartErrors: audit.errors,
        dartWarnings: audit.warnings,
        fileCount: workspaceFiles.length,
      });
      const snapshotId = await createSharedProjectSnapshot(user.uid, {
        workspaceName,
        targetStateManagement,
        overallScore: projectReport.overallScore,
        dartErrors: audit.errors,
        dartWarnings: audit.warnings,
        pubspecYaml,
        summaryMarkdown: md,
        files: workspaceFiles,
      });
      const url = `${window.location.origin}/share/${snapshotId}`;
      setShareUrl(url);
      try {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
      } catch {
        // Clipboard permission optional
      }
      setCloudNotice('Created read-only team review snapshot link.');
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Failed to create share snapshot.');
    } finally {
      setSharingSnapshot(false);
    }
  };

  const handleSelectCloudWorkspace = (ws: CloudWorkspace) => {
    setActiveCloudWorkspaceId(ws.id);
    setWorkspaceName(ws.name);
    setSelectedPresetId(ws.presetId || SAMPLE_WORKSPACES[0].id);
    setTargetStateManagement(ws.targetStateManagement);
    setPubspecYaml(ws.pubspecYaml);
    setActiveFilePath(ws.activeFilePath);
    setCloudDirty(false);
    setCloudNotice(`Loaded cloud workspace "${ws.name}"`);
  };

  const handleSaveToCloud = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setCloudSaving(true);
    setCloudNotice(null);
    try {
      if (!activeCloudWorkspaceId) {
        const createdId = await createCloudWorkspaceBatch({
          uid: user.uid,
          name: workspaceName,
          presetId: selectedPresetId,
          targetStateManagement,
          activeFilePath,
          pubspecYaml,
          files: workspaceFiles,
          lastAuditScore: projectReport.overallScore,
        });
        setActiveCloudWorkspaceId(createdId);
        setKnownCloudFileIds(workspaceFiles.map((f) => f.id || pathToFileDocId(f.path)));
        setCloudDirty(false);
        setCloudNotice('Created cloud workspace and synced all files.');
      } else {
        await saveCloudWorkspaceSnapshot({
          uid: user.uid,
          workspaceId: activeCloudWorkspaceId,
          name: workspaceName,
          presetId: selectedPresetId,
          targetStateManagement,
          activeFilePath,
          pubspecYaml,
          files: workspaceFiles,
          knownCloudFileIds,
          lastAuditScore: projectReport.overallScore,
        });
        setKnownCloudFileIds(workspaceFiles.map((f) => f.id || pathToFileDocId(f.path)));
        setCloudDirty(false);
        setCloudNotice('Synced workspace updates across desktop & mobile.');
      }
      if (accessToken) {
        await pushWorkspaceToMcpMirror().catch(() => {});
      }
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Failed to save workspace.');
    } finally {
      setCloudSaving(false);
    }
  };

  const handleDownloadCiMarkdown = () => {
    const md = formatProjectCiQualityReportMarkdown({
      workspaceName,
      report: projectReport,
      dartErrors: audit.errors,
      dartWarnings: audit.warnings,
      fileCount: workspaceFiles.length,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspaceName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'momken'}_ci_report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCiSnapshotFromProject = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setCloudSaving(true);
    try {
      const md = formatProjectCiQualityReportMarkdown({
        workspaceName,
        report: projectReport,
        dartErrors: audit.errors,
        dartWarnings: audit.warnings,
        fileCount: workspaceFiles.length,
      });
      await saveCloudQualityReport(user.uid, {
        workspaceId: activeCloudWorkspaceId ?? 'local_workspace',
        workspaceName,
        overallScore: projectReport.overallScore,
        dartErrors: audit.errors,
        dartWarnings: audit.warnings,
        pubspecHealth: projectReport.pubspecAudit.healthScore,
        complianceScore: projectReport.architectureCompliance.complianceScore,
        summaryMarkdown: md,
      });
      setCloudNotice('Saved CI Quality Report snapshot to Cloud Firestore.');
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Failed to save CI report.');
    } finally {
      setCloudSaving(false);
    }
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
    setIdeEvents((prev) =>
      prev.map((item) => (item.eventId === event.eventId ? { ...item, status: decision } : item))
    );
    if (user && activeCloudWorkspaceId) {
      void updateCloudIdeEventStatus(activeCloudWorkspaceId, event.eventId, decision).catch(() => {});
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
      // Optimistic state already updated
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
            {t.ideHeading}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{t.ideSubLiveAst}</span>
            <span aria-hidden="true">·</span>
            <span>{t.ideSubPreview}</span>
            <span aria-hidden="true">·</span>
            <span className={streamConnected ? 'font-medium text-emerald-700' : 'text-amber-700'}>
              {streamConnected
                ? t.ideStreamConnected
                : accessToken
                  ? t.ideStreamConnecting
                  : t.ideStreamRequired}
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
              <span>{t.ideModeSplit}</span>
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
              <span>{t.ideModeSimulator}</span>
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
              <span className="tabular-nums">{t.ideModeDiagnostics} ({audit.totalIssues})</span>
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
              <span className="tabular-nums">{t.ideModeProject} ({projectReport.overallScore}%)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tests')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                viewMode === 'tests'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>{t.ideModeTests}</span>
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

      {/* Cloud Workspace Sync & Multi-File Project Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:px-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Cloud className={`h-4 w-4 shrink-0 ${user ? 'text-emerald-600' : 'text-sky-700'}`} />
          <label htmlFor="workspace-name-input" className="sr-only">
            Flutter Workspace Name
          </label>
          <input
            id="workspace-name-input"
            type="text"
            value={workspaceName}
            onChange={(e) => {
              setWorkspaceName(e.target.value);
              setCloudDirty(true);
            }}
            className="min-w-0 max-w-[200px] rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
          />
          {user && cloudWorkspaces.length > 0 && (
            <select
              aria-label="Switch Cloud Workspace"
              value={activeCloudWorkspaceId ?? ''}
              onChange={(e) => {
                const chosen = cloudWorkspaces.find((w) => w.id === e.target.value);
                if (chosen) handleSelectCloudWorkspace(chosen);
              }}
              className="max-w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              <option value="">Unsaved Local Draft</option>
              {cloudWorkspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  Cloud: {ws.name} ({ws.fileCount} files)
                </option>
              ))}
            </select>
          )}
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {workspaceFiles.length} files
            {activeCloudWorkspaceId ? (cloudDirty ? ' · Unsaved edits' : ' · Synced') : ' · Local'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => void handleImportZipFile(e)}
            className="hidden"
            aria-label="Import Flutter project zip archive"
          />
          <button
            type="button"
            onClick={() => zipInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.ideImportZip}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGithubImporter((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              showGithubImporter
                ? 'border-sky-700 bg-sky-50 text-sky-900'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.ideImportGithub}</span>
          </button>
          <button
            type="button"
            onClick={handleExportZip}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Archive className="h-3.5 w-3.5 text-sky-700" />
            <span>{t.ideExportZip}</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoSyncEnabled((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              autoSyncEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>
              {autoSyncEnabled ? t.ideAutoSyncOn : t.ideAutoSyncOff}
              {mcpMirrorVersion !== null ? ` v${mcpMirrorVersion}` : ''}
            </span>
          </button>
          {accessToken && (
            <button
              type="button"
              disabled={mcpSyncing}
              onClick={() => void handlePullFromMcpWorkspace(false)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-emerald-700 ${mcpSyncing ? 'animate-spin' : ''}`} />
              <span>{t.idePullMcp}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistoryPanel((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              showHistoryPanel
                ? 'border-sky-700 bg-sky-50 text-sky-900'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5 text-sky-700" />
            <span>
              {t.ideHistoryBtn} ({localRevisions.length + cloudRevisions.length})
            </span>
          </button>
          <button
            type="button"
            disabled={sharingSnapshot}
            onClick={() => void handleShareSnapshot()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5 text-sky-700" />
            <span>{sharingSnapshot ? '...' : t.ideShareLink}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveToCloud}
            disabled={cloudSaving}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {user
                ? cloudSaving
                  ? '...'
                  : activeCloudWorkspaceId
                    ? t.ideSaveCloud
                    : t.ideSaveToCloud
                : t.ideSignInSync}
            </span>
          </button>
        </div>
      </div>

      {/* Snapshot Version History & Rollback Drawer */}
      {showHistoryPanel && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.ideHistoryTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{t.ideHistorySubtitle}</p>
            </div>
            <form onSubmit={(e) => void handleSaveCheckpoint(e)} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={checkpointNote}
                onChange={(e) => setCheckpointNote(e.target.value)}
                placeholder={t.ideCheckpointPlaceholder}
                className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingRevision}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{t.ideSaveCheckpoint}</span>
              </button>
            </form>
          </div>

          {localRevisions.length === 0 && cloudRevisions.length === 0 ? (
            <p className="text-xs text-slate-500">{t.ideNoRevisions}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {cloudRevisions.map((rev) => (
                <div
                  key={`cloud-${rev.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50/40 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Cloud className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                      <span className="truncate font-semibold text-slate-900">{rev.label}</span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      Cloud · {rev.source} · {rev.fileCount} files · {rev.overallScore}%
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRollbackRevision({ ...rev, workspaceName })}
                      className="inline-flex items-center gap-1 rounded border border-sky-700 bg-white px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t.ideRollbackBtn}</span>
                    </button>
                    {activeCloudWorkspaceId && (
                      <button
                        type="button"
                        aria-label={`Delete cloud revision ${rev.label}`}
                        onClick={() => void deleteCloudWorkspaceRevision(activeCloudWorkspaceId, rev.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {localRevisions.map((rev) => (
                <div
                  key={`local-${rev.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">{rev.label}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      Local · {rev.source} · {rev.fileCount} files · {rev.overallScore}% ·{' '}
                      {new Date(rev.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRollbackRevision(rev)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t.ideRollbackBtn}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete local revision ${rev.label}`}
                      onClick={() => handleDeleteLocalRevision(rev.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* GitHub Public Flutter Repository Importer Drawer */}
      {showGithubImporter && (
        <section className="rounded-xl border border-sky-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.ideGithubTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Fetches <code className="font-mono">pubspec.yaml</code> and up to 35 Dart source files from any public GitHub Flutter repository.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGithubImporter(false)}
              aria-label="Close GitHub importer"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form
            onSubmit={(e) => void handleImportGithubRepo(e)}
            className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <label htmlFor="github-repo-url" className="sr-only">
              {t.ideGithubTitle}
            </label>
            <input
              id="github-repo-url"
              type="text"
              value={githubRepoUrl}
              onChange={(e) => setGithubRepoUrl(e.target.value)}
              placeholder={t.ideGithubPlaceholder}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
            <label htmlFor="github-branch-input" className="sr-only">
              Optional branch name
            </label>
            <input
              id="github-branch-input"
              type="text"
              value={githubBranch}
              onChange={(e) => setGithubBranch(e.target.value)}
              placeholder="branch (auto)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none sm:w-36"
            />
            <button
              type="submit"
              disabled={githubImporting || !githubRepoUrl.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
            >
              <GitBranch className={`h-3.5 w-3.5 ${githubImporting ? 'animate-pulse' : ''}`} />
              <span>{githubImporting ? t.ideGithubImporting : t.ideGithubImportBtn}</span>
            </button>
          </form>
        </section>
      )}

      {shareUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-950">
          <div className="flex min-w-0 items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="font-semibold">Read-only snapshot:</span>
            <a
              href={shareUrl}
              className="truncate font-mono text-sky-800 underline hover:text-sky-950"
            >
              {shareUrl}
            </a>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareUrl);
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 1600);
              } catch {
                // Ignore clipboard error
              }
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 font-medium text-emerald-900 hover:bg-emerald-100"
          >
            {shareCopied ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
            <span>{shareCopied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>
      )}

      {(externalNotice || cloudNotice) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-900">
          <span>{externalNotice || cloudNotice}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => {
              setCloudNotice(null);
              onClearExternalNotice?.();
            }}
            className="shrink-0 rounded p-0.5 text-sky-700 hover:bg-sky-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {viewMode === 'simulator' ? (
        <FlutterDeviceSimulator
          dartCode={dartCode}
          pubspecYaml={pubspecYaml}
          quickFixCount={quickFixPreview.appliedCount}
          onApplyQuickFixes={handleApplyQuickFixes}
          layout="expanded"
        />
      ) : viewMode === 'tests' ? (
        <RemoteFlutterTestPanel
          dartCode={dartCode}
          pubspecYaml={pubspecYaml}
          workspaceId={activeCloudWorkspaceId}
          workspaceName={workspaceName}
          quickFixCount={quickFixPreview.appliedCount}
          onApplyQuickFixes={handleApplyQuickFixes}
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
                Scans your live multi-file workspace tree, detects outdated packages, and exports CI quality gate reports.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
              <button
                type="button"
                onClick={handleDownloadCiMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CI Report (.md)</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCiSnapshotFromProject}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{user ? 'Save Snapshot' : 'Sign In & Save'}</span>
              </button>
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
                onSubmit={handleCreateTreeFile}
                className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3"
              >
                <label htmlFor="add-lib-file-input" className="sr-only">
                  Add Dart or Test file path
                </label>
                <input
                  id="add-lib-file-input"
                  type="text"
                  value={newTreeFilePath}
                  onChange={(e) => setNewTreeFilePath(e.target.value)}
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
                  const canDelete = workspaceFiles.length > 1;
                  return (
                    <div
                      key={entry.path}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs hover:bg-slate-50/70"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilePath(entry.path);
                          setActiveFileTab('dart');
                          setViewMode('split');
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
                        {canDelete && (
                          <button
                            type="button"
                            aria-label={`Remove ${entry.path}`}
                            onClick={() => handleDeleteTreeFile(entry.path)}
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

          {/* Tailored GitHub Actions Flutter CI/CD Generator + Quick Dependency Upgrades */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-sky-700" />
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {t.ideCiWorkflowTitle}
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{t.ideCiWorkflowSubtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={ciIncludeGolden}
                    onChange={(e) => setCiIncludeGolden(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  <span>{t.ideIncludeGolden}</span>
                </label>

                {pubspecUpgradeReport.safeUpgradeCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const safe = pubspecUpgradeReport.candidates
                        .filter((c) => c.isOutdated && !c.isMajorUpgrade)
                        .map((c) => ({ name: c.name, version: c.recommendedConstraint }));
                      const res = applyPubspecUpgrades(pubspecYaml, safe);
                      if (res.upgradedCount > 0) {
                        setPubspecYaml(res.pubspecYaml);
                        setCloudDirty(true);
                        setCloudNotice(`Upgraded ${res.upgradedCount} safe dependencies in pubspec.yaml.`);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>
                      {t.pubdevApplySafeUpgrades} ({pubspecUpgradeReport.safeUpgradeCount})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(generatedCiWorkflow.yaml);
                      setCopiedWorkflow(true);
                      setTimeout(() => setCopiedWorkflow(false), 1600);
                    } catch {
                      // Ignore clipboard error
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  {copiedWorkflow ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedWorkflow ? t.copiedBtn : t.ideCopyWorkflow}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([generatedCiWorkflow.yaml], { type: 'text/yaml;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'flutter_ci.yml';
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.ideDownloadWorkflow}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-600">
              <span>{generatedCiWorkflow.fileName}:</span>
              {generatedCiWorkflow.detectedFeatures.map((feat) => (
                <span key={feat} className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                  {feat}
                </span>
              ))}
            </div>

            <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-sky-100">
              {generatedCiWorkflow.yaml}
            </pre>
          </div>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Multi-File Feature Tree + Code Buffer */}
          <div
            className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-950 ${
              viewMode === 'split' ? 'lg:col-span-6' : 'lg:col-span-7'
            }`}
          >
            {/* Interactive Multi-File Feature Tree Bar */}
            <div className="border-b border-slate-800 bg-slate-900/90 px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {workspaceFiles.map((file) => {
                    const isSelected = activeFileTab === 'dart' && activeFilePath === file.path;
                    const shortName = file.path.split('/').pop() || file.path;
                    if (renamingPath === file.path) {
                      return (
                        <form
                          key={file.path}
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleConfirmRenameFile(file.path);
                          }}
                          className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5"
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            aria-label="Rename file path"
                            className="w-40 rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingPath(null)}
                            className="text-[10px] text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                        </form>
                      );
                    }
                    return (
                      <div
                        key={file.path}
                        className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                          isSelected
                            ? 'border-sky-500/60 bg-slate-800 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFilePath(file.path);
                            setActiveFileTab('dart');
                            setShowDiffPreview(false);
                          }}
                          title={file.path}
                          className="inline-flex items-center gap-1 truncate"
                        >
                          <FileCode2 className="h-3 w-3 shrink-0 text-sky-400" />
                          <span className="max-w-[130px] truncate">{shortName}</span>
                        </button>
                        {isSelected && (
                          <>
                            <button
                              type="button"
                              aria-label={`Rename ${file.path}`}
                              onClick={() => {
                                setRenamingPath(file.path);
                                setRenameDraft(file.path);
                              }}
                              className="rounded p-0.5 text-slate-400 hover:text-sky-300"
                              title="Rename file"
                            >
                              <Edit3 className="h-2.5 w-2.5" />
                            </button>
                            {workspaceFiles.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Delete ${file.path}`}
                                onClick={() => handleDeleteTreeFile(file.path)}
                                className="rounded p-0.5 text-slate-400 hover:text-red-400"
                                title="Delete file"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setActiveFileTab('pubspec')}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                      activeFileTab === 'pubspec'
                        ? 'border-amber-500/60 bg-slate-800 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Code2 className="h-3 w-3 text-amber-400" />
                    <span>pubspec.yaml</span>
                  </button>
                </div>

                {/* Inline New File Creator */}
                <form onSubmit={handleCreateTreeFile} className="flex min-w-0 items-center gap-1">
                  <input
                    type="text"
                    value={newTreeFilePath}
                    onChange={(e) => setNewTreeFilePath(e.target.value)}
                    placeholder="lib/features/..."
                    aria-label="New file path"
                    className="w-36 min-w-0 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none sm:w-44"
                  />
                  <button
                    type="submit"
                    title="Create Flutter File"
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
                  >
                    <FilePlus2 className="h-3 w-3" />
                    <span>New</span>
                  </button>
                </form>
              </div>
              {fileTreeError && (
                <p className="mt-1.5 text-[11px] text-red-400">{fileTreeError}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2">
              <div className="min-w-0 truncate font-mono text-xs text-slate-300">
                {activeFileTab === 'dart' ? activeFileNode?.path : 'pubspec.yaml'}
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
                {activeFileTab === 'dart' ? activeFileNode?.path : 'pubspec.yaml'} ·{' '}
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
                  <span>{t.ideDeepRefactor}</span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleRunDeepAi('tests')}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-sky-400" />
                  <span>{t.ideGenerateTests}</span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleRunDeepAi('production_review')}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{t.ideProductionAudit}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live UI Simulator OR Real-Time Diagnostics Feed */}
          {viewMode === 'split' ? (
            <div className="min-w-0 lg:col-span-6">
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
