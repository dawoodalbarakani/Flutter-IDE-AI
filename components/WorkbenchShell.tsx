'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X } from 'lucide-react';
import type { OAuthSessionCredentials } from '@/lib/browser-pkce';
import McpOverviewPanel from './McpOverviewPanel';
import IdeLiveBridge, { IdeWorkspaceViewMode } from './IdeLiveBridge';
import McpToolsConsole from './McpToolsConsole';
import PubDevExplorer from './PubDevExplorer';
import ProductionChecklistView from './ProductionChecklistView';
import DartAstAnalyzerTab from './DartAstAnalyzerTab';
import AgentsSkillsTab from './AgentsSkillsTab';
import ConnectIdeModal from './ConnectIdeModal';
import CommandPaletteModal from './CommandPaletteModal';

export type WorkbenchTab =
  | 'overview'
  | 'ide'
  | 'analyzer'
  | 'agents'
  | 'mcp'
  | 'pubdev'
  | 'production';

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

export default function WorkbenchShell() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('overview');
  const [ideViewMode, setIdeViewMode] = useState<IdeWorkspaceViewMode>('split');
  const [requestedPresetId, setRequestedPresetId] = useState<string | null>(null);
  const [requestedToolName, setRequestedToolName] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [oauthSession, setOauthSession] = useState<OAuthSessionCredentials | null>(null);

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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleTabSelect('overview')}
            className="whitespace-nowrap shrink-0 text-left font-display text-base font-bold tracking-tight text-slate-900"
          >
            MOMKEN Flutter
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
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action + mobile nav trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="whitespace-nowrap shrink-0 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              Connect IDE
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden"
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
                    className={`py-2.5 text-left text-sm font-medium ${
                      isActive ? 'text-sky-800' : 'text-slate-700'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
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
              />
            )}
            {activeTab === 'analyzer' && <DartAstAnalyzerTab />}
            {activeTab === 'agents' && (
              <AgentsSkillsTab onSelectMcpTool={handleSelectMcpTool} />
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
            {activeTab === 'pubdev' && <PubDevExplorer />}
            {activeTab === 'production' && <ProductionChecklistView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>MOMKEN Flutter Intelligence Engine · MCP OAuth 2.1 Server</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              Quick Jump (Ctrl+K)
            </button>
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              IDE Setup Guide
            </button>
            <a
              href="/api/mcp/download"
              download="momken-flutter-mcp.mjs"
              className="font-medium text-slate-700 hover:text-sky-800 hover:underline"
            >
              Download Stdio Bridge
            </a>
          </div>
        </div>
      </footer>

      <ConnectIdeModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        accessToken={oauthSession?.accessToken ?? null}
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
