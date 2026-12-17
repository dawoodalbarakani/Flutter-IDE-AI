'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FolderTree,
  PlugZap,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { MCP_TOOLS } from '@/lib/mcp-protocol';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import type { WorkbenchTab } from './WorkbenchShell';
import type { IdeWorkspaceViewMode } from './IdeLiveBridge';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: WorkbenchTab, mode?: IdeWorkspaceViewMode, presetId?: string) => void;
  onSelectMcpTool: (toolName: string) => void;
  onOpenConnectModal: () => void;
}

interface PaletteEntry {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: 'tab' | 'sim' | 'project' | 'tool' | 'connect';
  run: () => void;
}

export default function CommandPaletteModal({
  open,
  onClose,
  onNavigateTab,
  onSelectMcpTool,
  onOpenConnectModal,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(t);
  }, [open]);

  const entries: PaletteEntry[] = useMemo(() => {
    const base: PaletteEntry[] = [
      {
        id: 'nav-overview',
        group: 'Workspace Sections',
        title: 'Overview & Architectural Blueprints',
        subtitle: 'Riverpod vs BLoC matrix and MCP resource patterns',
        icon: 'tab',
        run: () => onNavigateTab('overview'),
      },
      {
        id: 'nav-ide-split',
        group: 'Workspace Sections',
        title: 'IDE Editor + Device Preview (Split)',
        subtitle: 'Edit Dart 3 code with instant diagnostics and iOS/Android preview',
        icon: 'sim',
        run: () => onNavigateTab('ide', 'split'),
      },
      {
        id: 'nav-ide-sim',
        group: 'Workspace Sections',
        title: 'Full Flutter UI & State Simulator',
        subtitle: 'Test iPhone 16 Pro, Pixel 9 Pro, iPad mini, and 120Hz frame budget',
        icon: 'sim',
        run: () => onNavigateTab('ide', 'simulator'),
      },
      {
        id: 'nav-ide-project',
        group: 'Workspace Sections',
        title: 'Multi-File Project & pubspec.yaml Analyzer',
        subtitle: 'Scan lib/ layers, detect conflicts, and inspect compliance score',
        icon: 'project',
        run: () => onNavigateTab('ide', 'project'),
      },
      {
        id: 'nav-analyzer',
        group: 'Workspace Sections',
        title: 'Dart 3 AST & Sound Null-Safety Linter',
        subtitle: 'Real-time AST outline, sealed switch exhaustiveness, and code smell fixes',
        icon: 'tab',
        run: () => onNavigateTab('analyzer'),
      },
      {
        id: 'nav-agents',
        group: 'Workspace Sections',
        title: 'AI Agents & Flutter Engineering Skills',
        subtitle: 'Compose Flutter personas, toggle skill rulepacks, run Gemini agent tasks, and export AGENTS.md',
        icon: 'tab',
        run: () => onNavigateTab('agents'),
      },
      {
        id: 'nav-mcp',
        group: 'Workspace Sections',
        title: 'MCP Protocol Console & OAuth 2.1 Validator',
        subtitle: 'Run 13 tools, browse Dart 3 core, or validate PKCE E2E flow',
        icon: 'tool',
        run: () => onNavigateTab('mcp'),
      },
      {
        id: 'nav-pubdev',
        group: 'Workspace Sections',
        title: 'pub.dev Intelligence & Dependency Builder',
        subtitle: 'Query live pub.dev packages and assemble conflict-free pubspec.yaml',
        icon: 'tab',
        run: () => onNavigateTab('pubdev'),
      },
      {
        id: 'nav-production',
        group: 'Workspace Sections',
        title: 'Production Release & Hardening Gates',
        subtitle: 'Interactive App Store & Play Store checklist and Markdown export',
        icon: 'tab',
        run: () => onNavigateTab('production'),
      },
      {
        id: 'action-connect',
        group: 'Actions',
        title: 'Connect ChatGPT, Cursor, VS Code, or Claude',
        subtitle: 'Open OAuth 2.1 connector snippets and download stdio bridge',
        icon: 'connect',
        run: () => onOpenConnectModal(),
      },
      ...SAMPLE_WORKSPACES.map((preset) => ({
        id: `preset-${preset.id}`,
        group: 'Workspace Presets',
        title: `Load Preset: ${preset.label}`,
        subtitle: `${preset.filePath} · ${preset.description}`,
        icon: 'project' as const,
        run: () => onNavigateTab('ide', 'split', preset.id),
      })),
      ...MCP_TOOLS.map((tool) => ({
        id: `tool-${tool.name}`,
        group: 'MCP Tools (13)',
        title: tool.name,
        subtitle: `${tool.category} · ${tool.description}`,
        icon: 'tool' as const,
        run: () => onSelectMcpTool(tool.name),
      })),
    ];
    return base;
  }, [onNavigateTab, onOpenConnectModal, onSelectMcpTool]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 12);
    return entries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        e.group.toLowerCase().includes(q)
    );
  }, [entries, query]);

  if (!open) return null;

  const renderIcon = (kind: PaletteEntry['icon']) => {
    if (kind === 'sim') return <Smartphone className="h-4 w-4 text-sky-700" />;
    if (kind === 'project') return <FolderTree className="h-4 w-4 text-amber-600" />;
    if (kind === 'tool') return <Terminal className="h-4 w-4 text-slate-700" />;
    if (kind === 'connect') return <PlugZap className="h-4 w-4 text-emerald-700" />;
    return <ShieldCheck className="h-4 w-4 text-sky-700" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-20 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick navigation command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <label htmlFor="cmd-palette-input" className="sr-only">
            Jump to section, Flutter preset, or MCP tool
          </label>
          <input
            ref={inputRef}
            id="cmd-palette-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Jump to view, Flutter preset, or MCP tool (e.g. Riverpod, audit_flutter_code)..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching sections, presets, or MCP tools for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                    {renderIcon(item.icon)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400">
                        · {item.group}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
