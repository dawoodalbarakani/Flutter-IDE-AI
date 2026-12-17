'use client';

import { useState } from 'react';
import { Check, Copy, CheckSquare, Square, ShieldAlert } from 'lucide-react';
import { PRODUCTION_CHECKLIST, ProductionChecklistItem } from '@/lib/flutter-knowledge';

export default function ProductionChecklistView() {
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductionChecklistItem['category']>('All');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({
    'const-widgets': true,
    'strict-lints': true,
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered =
    categoryFilter === 'All'
      ? PRODUCTION_CHECKLIST
      : PRODUCTION_CHECKLIST.filter((item) => item.category === categoryFilter);

  const completedCount = PRODUCTION_CHECKLIST.filter((item) => checkedIds[item.id]).length;

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Production Release &amp; Hardening Gates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pre-flight verification gates enforced by the{' '}
            <code className="font-mono text-xs text-sky-800">audit_production_readiness</code> MCP
            tool before App Store &amp; Play Store submission.
          </p>
        </div>
        <div className="flex items-center gap-3 border-t border-slate-200 pt-3 sm:border-t-0 sm:pt-0">
          <div className="text-right">
            <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
              {completedCount} / {PRODUCTION_CHECKLIST.length}
            </div>
            <div className="text-xs text-slate-500">Gates Verified</div>
          </div>
        </div>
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
              className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3.5">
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
                <div>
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
                  <h3
                    className={`mt-1 text-sm font-semibold ${
                      isChecked ? 'text-slate-500 line-through' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </h3>
                  <pre className="mt-2 overflow-x-auto rounded-md bg-slate-950 px-3 py-2 font-mono text-xs text-sky-200">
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
    </div>
  );
}
