'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X } from 'lucide-react';
import McpOverviewPanel from './McpOverviewPanel';
import IdeLiveBridge, { IdeWorkspaceViewMode } from './IdeLiveBridge';
import McpToolsConsole from './McpToolsConsole';
import PubDevExplorer from './PubDevExplorer';
import ProductionChecklistView from './ProductionChecklistView';
import ConnectIdeModal from './ConnectIdeModal';

export type WorkbenchTab = 'overview' | 'ide' | 'mcp' | 'pubdev' | 'production';

const NAV_ITEMS: Array<{ id: WorkbenchTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'ide', label: 'IDE & Preview' },
  { id: 'mcp', label: 'MCP Tools' },
  { id: 'pubdev', label: 'pub.dev' },
  { id: 'production', label: 'Production' },
];

export default function WorkbenchShell() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('overview');
  const [ideViewMode, setIdeViewMode] = useState<IdeWorkspaceViewMode>('split');
  const [connectOpen, setConnectOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleTabSelect = (tab: WorkbenchTab, mode?: IdeWorkspaceViewMode) => {
    if (mode) {
      setIdeViewMode(mode);
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleTabSelect('overview')}
            className="whitespace-nowrap shrink-0 text-left font-display text-base font-bold tracking-tight text-slate-900"
          >
            MOMKEN Flutter
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-6 md:flex"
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
              />
            )}
            {activeTab === 'ide' && (
              <IdeLiveBridge viewMode={ideViewMode} onChangeViewMode={setIdeViewMode} />
            )}
            {activeTab === 'mcp' && <McpToolsConsole />}
            {activeTab === 'pubdev' && <PubDevExplorer />}
            {activeTab === 'production' && <ProductionChecklistView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>MOMKEN Flutter Intelligence Engine · Model Context Protocol Server</span>
          <div className="flex items-center gap-4">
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

      <ConnectIdeModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
