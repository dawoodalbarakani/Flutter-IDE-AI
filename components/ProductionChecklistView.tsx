'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  RotateCcw,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { PRODUCTION_CHECKLIST, ProductionChecklistItem } from '@/lib/flutter-knowledge';
import { auditPubspecOutdatedAndConflicts } from '@/lib/project-analyzer';
import {
  computeChecklistSummary,
  formatProductionChecklistMarkdown,
} from '@/lib/workbench-helpers';

const STORAGE_KEY = 'momken_prod_gates_v1';
const DEFAULT_CHECKED: Record<string, boolean> = {
  'const-widgets': true,
  'strict-lints': true,
};

const SAMPLE_RELEASE_PUBSPEC = `name: momken_release_candidate
version: 2.4.0+42
environment:
  sdk: ">=3.5.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.6.1
  dio: ^5.8.0+1
  flutter_secure_storage: ^9.2.4
dev_dependencies:
  very_good_analysis: ^7.0.0`;

export default function ProductionChecklistView() {
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductionChecklistItem['category']>(
    'All'
  );
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(DEFAULT_CHECKED);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pubspecTester, setPubspecTester] = useState(SAMPLE_RELEASE_PUBSPEC);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, boolean>;
          if (parsed && typeof parsed === 'object') {
            setCheckedIds(parsed);
          }
        }
      } catch {
        // Ignore storage read failure
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const persistChecked = (next: Record<string, boolean>) => {
    setCheckedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota failure
    }
  };

  const summary = useMemo(
    () => computeChecklistSummary(PRODUCTION_CHECKLIST, checkedIds),
    [checkedIds]
  );

  const pubspecAudit = useMemo(
    () => auditPubspecOutdatedAndConflicts(pubspecTester),
    [pubspecTester]
  );

  const filtered =
    categoryFilter === 'All'
      ? PRODUCTION_CHECKLIST
      : PRODUCTION_CHECKLIST.filter((item) => item.category === categoryFilter);

  const toggleItem = (id: string) => {
    persistChecked({ ...checkedIds, [id]: !checkedIds[id] });
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportMarkdown = () => {
    const md = formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, checkedIds);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'flutter-production-checklist.md';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Production Release &amp; Hardening Gates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pre-flight verification gates enforced by{' '}
            <code className="font-mono text-xs text-sky-800">audit_production_readiness</code> before
            App Store &amp; Play Store submission.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 lg:border-t-0 lg:pt-0">
          <div className="mr-2 text-right tabular-nums">
            <div className="font-mono text-xl font-bold text-slate-900">
              {summary.completed} / {summary.total} ({summary.percent}%)
            </div>
            <div className="text-xs text-slate-500">Gates Verified</div>
          </div>
          <button
            type="button"
            onClick={() =>
              handleCopy(
                formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, checkedIds),
                'export-md'
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {copiedId === 'export-md' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === 'export-md' ? 'Copied Report' : 'Copy Markdown'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download .md</span>
          </button>
          <button
            type="button"
            onClick={() => persistChecked(DEFAULT_CHECKED)}
            aria-label="Reset checklist gates"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Category Readiness Progress Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summary.byCategory.map((cat) => (
          <button
            key={cat.category}
            type="button"
            onClick={() => setCategoryFilter(cat.category)}
            className={`rounded-xl border bg-white p-4 text-left transition-colors ${
              categoryFilter === cat.category
                ? 'border-sky-700 bg-sky-50/40'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">{cat.category}</span>
              <span className="font-mono text-slate-600 tabular-nums">
                {cat.completed}/{cat.total}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-700 transition-all"
                style={{ width: `${cat.percent}%` }}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Category segmented filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
        {(['All', 'Security', 'Performance', 'Architecture', 'Store & CI/CD'] as const).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          )
        )}
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {filtered.map((item) => {
          const isChecked = Boolean(checkedIds[item.id]);
          return (
            <div
              key={item.id}
              className="flex min-w-0 flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-label={`Toggle gate: ${item.title}`}
                  className="mt-0.5 shrink-0 text-slate-700 hover:text-sky-700"
                >
                  {isChecked ? (
                    <CheckSquare className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Square className="h-5 w-5 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        item.impact === 'Critical'
                          ? 'text-red-700'
                          : item.impact === 'High'
                            ? 'text-amber-700'
                            : 'text-sky-700'
                      }`}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      {item.impact} Impact
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{isChecked ? 'Verified' : 'Pending'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className={`mt-1 block text-left text-sm font-semibold ${
                      isChecked ? 'text-slate-500 line-through' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </button>
                  <pre className="mt-2 max-w-full overflow-x-auto rounded-md bg-slate-950 px-3 py-2 font-mono text-xs text-sky-200">
                    {item.commandOrRule}
                  </pre>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(item.commandOrRule, item.id)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiedId === item.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Rule</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Release Candidate pubspec.yaml Verifier */}
      <section className="grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Live Release Candidate <code className="font-mono text-sm">pubspec.yaml</code> Preflight
          </h2>
          <p className="text-xs text-slate-600">
            Paste your release manifest to inspect SDK constraints, unpinned dependencies, and
            competing state libraries instantaneously.
          </p>
          <label htmlFor="prod-pubspec-tester" className="sr-only">
            Paste pubspec.yaml to verify release readiness
          </label>
          <textarea
            id="prod-pubspec-tester"
            spellCheck={false}
            value={pubspecTester}
            onChange={(e) => setPubspecTester(e.target.value)}
            className="h-52 w-full resize-y rounded-lg bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
          />
        </div>

        <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <div className="text-xs text-slate-500">Manifest Health Score</div>
              <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {pubspecAudit.healthScore}%
              </div>
            </div>
            <div className="text-right font-mono text-xs text-slate-600 tabular-nums">
              <div>SDK: {pubspecAudit.sdkConstraint}</div>
              <div>
                {pubspecAudit.outdatedPackages.length} outdated ·{' '}
                {pubspecAudit.conflictingPackages.length} conflicts
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto">
            {pubspecAudit.conflictingPackages.length === 0 &&
            pubspecAudit.outdatedPackages.length === 0 &&
            pubspecAudit.findings.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Release manifest passes MOMKEN SDK constraint, lint, and dependency baselines.
                </span>
              </div>
            ) : (
              <>
                {pubspecAudit.conflictingPackages.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div>
                      <div className="font-semibold">{c.title}</div>
                      <p className="mt-0.5 text-red-800">{c.recommendation}</p>
                    </div>
                  </div>
                ))}
                {pubspecAudit.findings.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950"
                  >
                    <div className="font-semibold">{f.title}</div>
                    <p className="mt-0.5 text-amber-900">{f.suggestion}</p>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
