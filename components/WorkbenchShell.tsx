'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  Cloud,
  Code2,
  Globe,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type { OAuthSessionCredentials } from '@/lib/browser-pkce';
import { useI18n } from '@/lib/i18n';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import type { IdeWorkspaceViewMode, WorkbenchTab } from '@/lib/workbench-types';
import {
  addPackageToPubspecYaml,
  buildMultiFileTreeFromPreset,
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  normalizeFlutterFilePath,
  pathToFileDocId,
  type WorkspaceFileNode,
} from '@/lib/workspace-files';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import McpOverviewPanel from './McpOverviewPanel';
import IdeLiveBridge from './IdeLiveBridge';
import McpToolsConsole from './McpToolsConsole';
import PubDevExplorer from './PubDevExplorer';
import ProductionChecklistView from './ProductionChecklistView';
import DartAstAnalyzerTab from './DartAstAnalyzerTab';
import AgentsSkillsTab from './AgentsSkillsTab';
import ConnectIdeModal from './ConnectIdeModal';
import CommandPaletteModal from './CommandPaletteModal';
import PWAInstallButton from './PWAInstallButton';

export type { WorkbenchTab };

const NAV_ITEMS: Array<{ id: WorkbenchTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'ide', label: 'IDE & Preview' },
  { id: 'analyzer', label: 'Dart 3 AST' },
  { id: 'agents', label: 'AI Agents' },
  { id: 'mcp', label: 'MCP Tools' },
  { id: 'pubdev', label: 'pub.dev' },
  { id: 'production', label: 'Production' },
];

const VALID_TABS = new Set<WorkbenchTab>([
  'overview',
  'ide',
  'analyzer',
  'agents',
  'mcp',
  'pubdev',
  'production',
]);

const MOBILE_BOTTOM_NAV: Array<{
  id: WorkbenchTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'ide', label: 'IDE', icon: Code2 },
  { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'mcp', label: 'MCP', icon: Terminal },
  { id: 'production', label: 'Release', icon: ShieldCheck },
];

export default function WorkbenchShell() {
  const { user, signInWithGoogle, signOutUser } = useFirebaseAuth();
  const { t, locale, dir, toggleLocale } = useI18n();
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('overview');
  const [ideViewMode, setIdeViewMode] = useState<IdeWorkspaceViewMode>('split');
  const [requestedPresetId, setRequestedPresetId] = useState<string | null>(null);
  const [requestedToolName, setRequestedToolName] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [oauthSession, setOauthSession] = useState<OAuthSessionCredentials | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string>(SAMPLE_WORKSPACES[0].label);
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileNode[]>(() =>
    buildMultiFileTreeFromPreset(SAMPLE_WORKSPACES[0])
  );
  const [activeFilePath, setActiveFilePath] = useState<string>(SAMPLE_WORKSPACES[0].filePath);
  const [targetStateManagement, setTargetStateManagement] = useState<'riverpod' | 'bloc'>('riverpod');
  const [livePubspecYaml, setLivePubspecYaml] = useState<string>(SAMPLE_WORKSPACES[0].pubspecYaml);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  const navLabelById: Record<WorkbenchTab, string> = {
    overview: t.navOverview,
    ide: t.navIde,
    analyzer: t.navAnalyzer,
    agents: t.navAgents,
    mcp: t.navMcp,
    pubdev: t.navPubdev,
    production: t.navProduction,
  };

  const mobileLabelById: Partial<Record<WorkbenchTab, string>> = {
    overview: t.mobileOverview,
    ide: t.mobileIde,
    agents: t.mobileAgents,
    mcp: t.mobileMcp,
    production: t.mobileRelease,
  };

  // Sync URL hash <-> tab state and global Cmd/Ctrl+K command palette shortcut
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace('#', '') as WorkbenchTab;
      if (VALID_TABS.has(hash)) {
        setActiveTab(hash);
      }
    };
    syncFromHash();

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleTabSelect = (tab: WorkbenchTab, mode?: IdeWorkspaceViewMode, presetId?: string) => {
    if (mode) {
      setIdeViewMode(mode);
    }
    if (presetId) {
      setRequestedPresetId(presetId);
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${tab}`);
    }
  };

  const handleSelectMcpTool = (toolName: string) => {
    setRequestedToolName(toolName);
    handleTabSelect('mcp');
  };

  const handleAddPackageToWorkspace = (name: string, version: string, isDev = false) => {
    setLivePubspecYaml((prev) => {
      const updated = addPackageToPubspecYaml(prev, name, version, isDev);
      const verb =
        updated.action === 'added'
          ? 'Added'
          : updated.action === 'updated'
            ? 'Updated'
            : 'Verified';
      setWorkspaceNotice(
        `${verb} ${name}: ^${version.replace(/^\^/, '')} in pubspec.yaml.`
      );
      return updated.pubspecYaml;
    });
    handleTabSelect('ide', 'split');
  };

  const handleApplyMultiFilePatches = (
    patches: Array<{ path: string; content: string }>,
    sourceLabel: string,
    options?: { navigateToIde?: boolean; simulatorView?: boolean }
  ) => {
    let updatedPubspec = false;
    const validFileNodes: WorkspaceFileNode[] = [];

    for (const patch of patches) {
      const normalized = normalizeFlutterFilePath(patch.path);
      if (!isSafeFlutterFilePath(normalized)) continue;
      if (normalized.toLowerCase() === 'pubspec.yaml') {
        setLivePubspecYaml(patch.content);
        updatedPubspec = true;
      } else {
        validFileNodes.push({
          id: pathToFileDocId(normalized),
          path: normalized,
          content: patch.content,
          language: inferLanguageFromPath(normalized),
        });
      }
    }

    if (validFileNodes.length > 0) {
      setWorkspaceFiles((prev) => {
        const map = new Map<string, WorkspaceFileNode>();
        for (const f of prev) map.set(f.path, f);
        for (const incoming of validFileNodes) map.set(incoming.path, incoming);
        return Array.from(map.values())
          .sort((a, b) => a.path.localeCompare(b.path))
          .slice(0, 60);
      });
      const firstDart = validFileNodes.find((f) => f.language === 'dart') ?? validFileNodes[0];
      if (firstDart) {
        setActiveFilePath(firstDart.path);
      }
    }

    const totalApplied = validFileNodes.length + (updatedPubspec ? 1 : 0);
    if (totalApplied > 0) {
      setWorkspaceNotice(
        `Applied ${totalApplied} file${totalApplied === 1 ? '' : 's'} from ${sourceLabel} to active workspace.`
      );
    }

    if (options?.navigateToIde) {
      handleTabSelect('ide', options.simulatorView ? 'simulator' : 'split');
    }
  };

  const handleApplyCodeToWorkspace = (
    filePath: string,
    content: string,
    sourceLabel: string,
    navigateToIde = true
  ) => {
    handleApplyMultiFilePatches([{ path: filePath, content }], sourceLabel, {
      navigateToIde,
    });
  };

  const handleRevokeOAuth = async () => {
    const current = oauthSession;
    setOauthSession(null);
    if (!current) return;
    try {
      await fetch('/api/mcp/oauth/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: current.accessToken }),
      });
      await fetch('/api/mcp/oauth/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: current.refreshToken }),
      });
    } catch {
      // Best-effort revocation
    }
  };

  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleTabSelect('overview')}
            className="min-w-0 shrink truncate whitespace-nowrap text-start font-display text-sm font-bold tracking-tight text-slate-900 sm:shrink-0 sm:text-base"
          >
            {t.brandTitle}
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-3 md:flex lg:gap-5"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-4 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-sky-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {navLabelById[item.id]}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language + Cloud Account + PWA Install + primary action + mobile nav trigger */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={`Switch language to ${locale === 'en' ? 'Arabic' : 'English'}`}
              title={`Switch to ${locale === 'en' ? 'Arabic (RTL)' : 'English (LTR)'}`}
              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-sky-700" />
              <span>{t.langToggleLabel}</span>
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={`Signed in as ${user.email ?? 'Google User'} (Click to sign out)`}
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 sm:inline-flex"
              >
                <Cloud className="h-3.5 w-3.5 text-emerald-700" />
                <span className="max-w-[96px] truncate">{user.displayName?.split(' ')[0] || 'Synced'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
              >
                <Cloud className="h-3.5 w-3.5 text-sky-700" />
                <span>{t.cloudSync}</span>
              </button>
            )}
            <PWAInstallButton
              variant="header"
              onOpenConnectModal={() => setConnectOpen(true)}
            />
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="whitespace-nowrap shrink-0 rounded-lg bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 sm:px-4 sm:py-2"
            >
              {locale === 'ar' ? t.connectIde : (
                <>
                  Connect<span className="hidden sm:inline"> IDE</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile sections"
            className="border-t border-slate-200 bg-white px-4 py-2 md:hidden"
          >
            <div className="flex flex-col divide-y divide-slate-100">
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabSelect(item.id)}
                    className={`py-2.5 text-start text-sm font-medium ${
                      isActive ? 'text-sky-800' : 'text-slate-700'
                    }`}
                  >
                    {navLabelById[item.id]}
                  </button>
                );
              })}
              <div className="py-2.5">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      void signOutUser();
                      setMobileMenuOpen(false);
                    }}
                    className="inline-flex w-full items-center justify-between text-start text-sm font-medium text-emerald-800"
                  >
                    <span>{t.mobileCloudSyncPrefix}: {user.email}</span>
                    <LogOut className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void signInWithGoogle();
                      setMobileMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-sky-800"
                  >
                    <Cloud className="h-4 w-4" />
                    <span>{t.mobileSignInSync}</span>
                  </button>
                )}
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-20 pt-6 sm:px-6 md:py-8 lg:px-8">
        <div>
            {activeTab === 'overview' && (
              <McpOverviewPanel
                onNavigateTab={handleTabSelect}
                onOpenConnectModal={() => setConnectOpen(true)}
                onOpenCommandPalette={() => setPaletteOpen(true)}
              />
            )}
            {activeTab === 'ide' && (
              <IdeLiveBridge
                viewMode={ideViewMode}
                onChangeViewMode={setIdeViewMode}
                requestedPresetId={requestedPresetId}
                accessToken={oauthSession?.accessToken ?? null}
                oauthScopes={oauthSession?.scopes ?? []}
                onAuthorized={setOauthSession}
                onRevokeOAuth={handleRevokeOAuth}
                workspaceName={workspaceName}
                onWorkspaceNameChange={setWorkspaceName}
                workspaceFiles={workspaceFiles}
                onWorkspaceFilesChange={setWorkspaceFiles}
                activeFilePath={activeFilePath}
                onActiveFilePathChange={setActiveFilePath}
                targetStateManagement={targetStateManagement}
                onTargetStateManagementChange={setTargetStateManagement}
                initialPubspecYaml={livePubspecYaml}
                onPubspecYamlChange={setLivePubspecYaml}
                externalNotice={workspaceNotice}
                onClearExternalNotice={() => setWorkspaceNotice(null)}
              />
            )}
            {activeTab === 'analyzer' && (
              <DartAstAnalyzerTab
                workspaceFiles={workspaceFiles}
                activeWorkspaceFilePath={activeFilePath}
                onSaveToWorkspace={(filePath, content, navigateToIde) =>
                  handleApplyCodeToWorkspace(filePath, content, 'Dart 3 AST Linter', navigateToIde)
                }
              />
            )}
            {activeTab === 'agents' && (
              <AgentsSkillsTab
                workspaceName={workspaceName}
                workspaceFiles={workspaceFiles}
                pubspecYaml={livePubspecYaml}
                activeWorkspaceFilePath={activeFilePath}
                onSelectMcpTool={handleSelectMcpTool}
                onApplyCodeToWorkspace={(filePath, content, sourceLabel) =>
                  handleApplyCodeToWorkspace(filePath, content, sourceLabel, true)
                }
                onApplyMultiFilePatches={handleApplyMultiFilePatches}
              />
            )}
            {activeTab === 'mcp' && (
              <McpToolsConsole
                requestedToolName={requestedToolName}
                accessToken={oauthSession?.accessToken ?? null}
                oauthScopes={oauthSession?.scopes ?? []}
                onAuthorized={setOauthSession}
                onRevokeOAuth={handleRevokeOAuth}
              />
            )}
            {activeTab === 'pubdev' && (
              <PubDevExplorer
                onAddPackageToWorkspace={handleAddPackageToWorkspace}
                currentPubspecYaml={livePubspecYaml}
                onApplyUpgradedPubspec={(nextYaml) => {
                  setLivePubspecYaml(nextYaml);
                  setWorkspaceNotice('Applied upgraded dependency constraints to workspace pubspec.yaml.');
                }}
              />
            )}
            {activeTab === 'production' && (
              <ProductionChecklistView
                workspaceName={workspaceName}
                workspaceFiles={workspaceFiles}
                pubspecYaml={livePubspecYaml}
                onSaveWorkspaceFile={(filePath, content, sourceLabel) =>
                  handleApplyCodeToWorkspace(filePath, content, sourceLabel, false)
                }
              />
            )}
          </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white pb-16 md:pb-0">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>{t.footerBrand}</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              {t.quickJump}
            </button>
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              {t.ideSetupGuide}
            </button>
            <a
              href="/api/mcp/download"
              download="momken-flutter-mcp.mjs"
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              {t.downloadStdio}
            </a>
          </div>
        </div>
      </footer>

      {/* Thumb-friendly Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden"
      >
        {MOBILE_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-sky-700' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{mobileLabelById[item.id] ?? item.label}</span>
            </button>
          );
        })}
      </nav>

      <ConnectIdeModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        accessToken={oauthSession?.accessToken ?? null}
        oauthSession={oauthSession}
        onUpdateOAuthSession={setOauthSession}
        onRevokeOAuth={handleRevokeOAuth}
      />

      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigateTab={handleTabSelect}
        onSelectMcpTool={handleSelectMcpTool}
        onOpenConnectModal={() => setConnectOpen(true)}
      />
    </div>
  );
}
