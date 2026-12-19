'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  FolderTree,
  Layers,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Terminal,
} from 'lucide-react';
import { ARCHITECTURAL_BLUEPRINTS } from '@/lib/flutter-knowledge';
import { useI18n } from '@/lib/i18n';
import type { IdeWorkspaceViewMode, WorkbenchTab } from '@/lib/workbench-types';

interface McpOverviewPanelProps {
  onNavigateTab: (
    tab: WorkbenchTab,
    mode?: IdeWorkspaceViewMode,
    presetId?: string
  ) => void;
  onOpenConnectModal: () => void;
  onOpenCommandPalette?: () => void;
}

export default function McpOverviewPanel({
  onNavigateTab,
  onOpenConnectModal,
  onOpenCommandPalette,
}: McpOverviewPanelProps) {
  const { t, locale } = useI18n();
  const [selectedBlueprintId, setSelectedBlueprintId] = useState(ARCHITECTURAL_BLUEPRINTS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeBlueprint =
    ARCHITECTURAL_BLUEPRINTS.find((bp) => bp.id === selectedBlueprintId) ??
    ARCHITECTURAL_BLUEPRINTS[0];

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-10">
      {/* Hero Split */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7 lg:col-span-7 lg:p-9">
          <div>
            <p className="text-xs font-medium tracking-wide text-sky-800">
              {t.heroEyebrow}
            </p>
            <h1 className="mt-3 max-w-2xl text-balance font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {t.heroTitle}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              {t.heroSubtitle}
            </p>
            {locale === 'en' && (
              <p
                dir="rtl"
                className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-500"
              >
                محرك MCP متخصص يجعل نموذج الذكاء الاصطناعي يعمل كمهندس Flutter متكامل: تحليل المشاريع،
                تعديل ملفات المشروع مباشرة عبر ChatGPT Mobile، اكتشاف الأخطاء في الوقت الفعلي، وتجهيز التطبيق
                للإنتاج.
              </p>
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigateTab('ide', 'split')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <span>{t.heroCtaSim}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('agents')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Bot className="h-3.5 w-3.5 text-sky-700" />
              <span>{t.heroCtaAgents}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('mcp')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Terminal className="h-3.5 w-3.5 text-slate-600" />
              <span>{t.heroCtaMcp}</span>
            </button>
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Search className="h-3.5 w-3.5 text-slate-500" />
                <span>{t.heroCtaJump}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Interactive Architectural Schematic */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-950 p-6 text-slate-100 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
            <span className="font-mono text-xs font-medium text-slate-300">
              MCP Runtime Topology
            </span>
            <span className="font-mono text-xs text-sky-400">OAuth 2.1 PKCE · JSON-RPC 2.0</span>
          </div>

          <div className="my-5 space-y-3">
            <button
              type="button"
              onClick={onOpenConnectModal}
              className="w-full rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 text-left transition-colors hover:border-sky-700 hover:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                <span>01. Connected AI Clients</span>
                <span className="text-sky-400">Configure →</span>
              </div>
              <div className="mt-1 font-mono text-xs text-slate-100">
                ChatGPT OAuth 2.1 · Cursor · VS Code · Claude Desktop
              </div>
            </button>

            <div className="flex items-center justify-center text-xs font-mono text-slate-500">
              ↓ Bearer JWT / stdio bridge (momken-flutter-mcp.mjs)
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('mcp')}
              className="w-full rounded-lg border border-sky-800/70 bg-sky-950/40 p-3.5 text-left transition-colors hover:border-sky-500 hover:bg-sky-950/70"
            >
              <div className="flex items-center justify-between text-xs font-medium text-sky-300">
                <span>02. MOMKEN Flutter Intelligence Core</span>
                <span>18 Tools →</span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-2 font-mono text-xs text-slate-200">
                <span>· Dart 3 AST Rules</span>
                <span>· Riverpod / BLoC Gen</span>
                <span>· Live pub.dev Index</span>
                <span>· Production Gates</span>
              </div>
            </button>

            <div className="flex items-center justify-center text-xs font-mono text-slate-500">
              ↓ Real-time SSE patches &amp; architecture scans
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('ide', 'project')}
              className="w-full rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 text-left transition-colors hover:border-emerald-700 hover:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                <span>03. Local Flutter Workspace</span>
                <span className="text-emerald-400">Inspect Tree →</span>
              </div>
              <div className="mt-1 font-mono text-xs text-emerald-400">
                pubspec.yaml · lib/features/** · test/** · android/ios
              </div>
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
            <span>Zero telemetry bloat · Workspace boundary isolation</span>
            <button
              type="button"
              onClick={onOpenConnectModal}
              className="font-medium text-sky-400 hover:underline"
            >
              Setup Bridge
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-Column Capability Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-5">
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">18</div>
          <div className="mt-1 text-sm font-semibold text-slate-800">{t.statsToolsLabel}</div>
          <p className="mt-1 text-xs text-slate-500">
            Workspace file read/write, project scans, IDE live push, static auditing, and pub.dev lookups.
          </p>
        </div>
        <div className="p-5">
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">12+</div>
          <div className="mt-1 text-sm font-semibold text-slate-800">{t.statsRulesLabel}</div>
          <p className="mt-1 text-xs text-slate-500">
            Detects dispose leaks, async BuildContext gaps, shrinkWrap traps, and bang operators.
          </p>
        </div>
        <div className="p-5">
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">100%</div>
          <div className="mt-1 text-sm font-semibold text-slate-800">{t.statsNullLabel}</div>
          <p className="mt-1 text-xs text-slate-500">
            Enforces sealed classes, exhaustive switches, records, and strict type inference.
          </p>
        </div>
        <div className="p-5">
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">2</div>
          <div className="mt-1 text-sm font-semibold text-slate-800">{t.statsStateLabel}</div>
          <p className="mt-1 text-xs text-slate-500">
            First-class Riverpod 2.6+ (@riverpod) and flutter_bloc 9.x architectural governance.
          </p>
        </div>
      </section>

      {/* Interactive Engineering Workflows */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateTab('ide', 'diagnostics', 'leaky-checkout')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/30"
        >
          <div>
            <Stethoscope className="h-5 w-5 text-sky-700" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              Live Dart 3 Linter &amp; Diff Fix
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Inspect line-by-line diagnostics on Leaky Checkout and preview instant auto-fixes.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
            <span>Audit Buffer</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('ide', 'simulator', 'riverpod-clean')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/30"
        >
          <div>
            <Smartphone className="h-5 w-5 text-sky-700" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              120Hz Interactive Simulator
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Preview iOS, Android, and iPad frames across loading, sealed error, and null states.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
            <span>Launch Preview</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('pubdev')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/30"
        >
          <div>
            <Package className="h-5 w-5 text-sky-700" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              pub.dev &amp; pubspec Builder
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Query live package metadata, assemble dependencies, and catch conflicting packages.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
            <span>Explore Packages</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('production')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/30"
        >
          <div>
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              Store Release Readiness
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Verify obfuscation, privacy manifests, isolate parsing, and export Markdown sign-off.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-800">
            <span>Open Release Gates</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>

      {/* State Management Matrix: Riverpod vs BLoC */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            01. State Management Governance: Riverpod vs BLoC
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Opinionated decision criteria exposed to connected AI agents via MCP prompts and tools
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-6 py-3">Architectural Dimension</th>
                <th className="px-6 py-3">Riverpod 2.6+ (@riverpod)</th>
                <th className="px-6 py-3">BLoC 9.x (flutter_bloc)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
              <tr className="hover:bg-slate-50/70">
                <td className="px-6 py-3.5 font-semibold text-slate-900">Core Abstraction</td>
                <td className="px-6 py-3.5">
                  Compile-safe reactive providers &amp; <code className="font-mono">AsyncNotifier</code>
                </td>
                <td className="px-6 py-3.5">
                  Unidirectional <code className="font-mono">Event -&gt; Bloc -&gt; Immutable State</code>
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="px-6 py-3.5 font-semibold text-slate-900">Concurrency Control</td>
                <td className="px-6 py-3.5">
                  <code className="font-mono">ref.onDispose(cancelToken.cancel)</code> +{' '}
                  <code className="font-mono">AsyncValue.guard</code>
                </td>
                <td className="px-6 py-3.5">
                  <code className="font-mono">bloc_concurrency</code> (droppable, restartable, sequential)
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="px-6 py-3.5 font-semibold text-slate-900">Best Team Fit</td>
                <td className="px-6 py-3.5">
                  Product squads prioritizing fast DI composition, caching, and minimal boilerplate
                </td>
                <td className="px-6 py-3.5">
                  Large enterprise squads needing strict event audit logs &amp; BlocObserver telemetry
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70">
                <td className="px-6 py-3.5 font-semibold text-slate-900">Testing Strategy</td>
                <td className="px-6 py-3.5">
                  <code className="font-mono">ProviderContainer(overrides: [...])</code>
                </td>
                <td className="px-6 py-3.5">
                  <code className="font-mono">blocTest&lt;B, S&gt;()</code> + <code className="font-mono">mocktail</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Architectural Blueprints Browser (MCP Resources) */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              02. MCP Architectural Blueprints (Resources)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Standardized directory trees and engineering invariants exposed over{' '}
              <code className="font-mono">resources/read</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {ARCHITECTURAL_BLUEPRINTS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => setSelectedBlueprintId(bp.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedBlueprintId === bp.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {bp.pattern}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="space-y-5 p-6 lg:col-span-5">
            <div>
              <div className="font-mono text-xs text-sky-700">{activeBlueprint.uri}</div>
              <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                {activeBlueprint.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {activeBlueprint.subtitle}
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-700" />
                <span>Non-Negotiable Invariants</span>
              </div>
              <ul className="space-y-2">
                {activeBlueprint.principles.map((p, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                    <span className="mt-0.5 font-mono text-slate-400 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-800 bg-slate-950 text-slate-100 lg:col-span-7">
            <div className="p-5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <FolderTree className="h-3.5 w-3.5 text-sky-400" />
                  <span>Feature-First Directory Layout</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(activeBlueprint.folderTree, 'tree')}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {copiedId === 'tree' ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedId === 'tree' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-slate-200">
                {activeBlueprint.folderTree}
              </pre>
            </div>

            <div className="p-5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Layers className="h-3.5 w-3.5 text-sky-400" />
                  <span>Reference Dart 3 Implementation</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(activeBlueprint.codeExample, 'code')}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {copiedId === 'code' ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedId === 'code' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-sky-200">
                {activeBlueprint.codeExample}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Bilingual EN / AR Architecture Reference */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {t.arabicDocsTitle}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {t.arabicDocsSummary}
          </p>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.arabicDocsItems.map((item) => (
            <div key={item.title} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-sm font-semibold text-slate-900">{item.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
