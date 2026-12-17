'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Search, Package } from 'lucide-react';
import { CURATED_PUB_PACKAGES, PubPackageInsight } from '@/lib/flutter-knowledge';

const CATEGORIES = [
  'All',
  'State Management',
  'Networking',
  'Routing',
  'Code Gen & Models',
  'Local Storage',
  'Testing',
  'Observability',
] as const;

interface LiveLookupResult {
  source: string;
  package: Record<string, unknown>;
}

export default function PubDevExplorer() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [selectedPkg, setSelectedPkg] = useState<PubPackageInsight>(CURATED_PUB_PACKAGES[0]);
  const [liveResult, setLiveResult] = useState<LiveLookupResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [copiedPkg, setCopiedPkg] = useState<string | null>(null);

  const filteredCurated = CURATED_PUB_PACKAGES.filter((pkg) => {
    const matchesCategory = category === 'All' || pkg.category === category;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      pkg.name.toLowerCase().includes(q) ||
      pkg.summary.toLowerCase().includes(q) ||
      pkg.architectureRole.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  const effectivePkg =
    filteredCurated.find((p) => p.name === selectedPkg.name) ??
    filteredCurated[0] ??
    selectedPkg;

  const handleLiveLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toLowerCase();
    if (!clean) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/pubdev?name=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data?.error || 'Package lookup failed.');
        setLiveResult(null);
      } else {
        setLiveResult(data);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Network error querying pub.dev');
    } finally {
      setSearching(false);
    }
  };

  const handleCopySnippet = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPkg(id);
      setTimeout(() => setCopiedPkg(null), 1500);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            pub.dev Package Intelligence &amp; Advisor
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Live pub.dev registry resolution paired with architectural usage rules and Dart 3
            integration snippets
          </p>
        </div>

        <form onSubmit={handleLiveLookup} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="pubdev-search" className="sr-only">
              Search or query any pub.dev package slug
            </label>
            <input
              id="pubdev-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or query pub.dev slug (e.g. cached_network_image)"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-700 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="shrink-0 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
          >
            {searching ? 'Querying...' : 'Query pub.dev'}
          </button>
        </form>
      </div>

      {searchError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {searchError}
        </div>
      )}

      {liveResult && (
        <div className="rounded-xl border border-sky-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-sky-700" />
              <span className="font-mono text-sm font-bold text-slate-900">
                {String(liveResult.package.name ?? query)}
              </span>
              <span className="text-xs text-slate-500">· Source: {liveResult.source}</span>
            </div>
            {typeof liveResult.package.name === 'string' && (
              <a
                href={`https://pub.dev/packages/${encodeURIComponent(liveResult.package.name)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
              >
                <span>Open on pub.dev</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <pre className="mt-3 max-h-60 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-sky-200">
            {JSON.stringify(liveResult.package, null, 2)}
          </pre>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              category === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Curated Ecosystem Matrix + Detail Inspector */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          {filteredCurated.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No curated ecosystem entries match &ldquo;{query}&rdquo;. Click{' '}
              <strong>Query pub.dev</strong> above to fetch directly from pub.dev API.
            </div>
          ) : (
            filteredCurated.map((pkg) => (
              <button
                key={pkg.name}
                type="button"
                onClick={() => setSelectedPkg(pkg)}
                className={`w-full p-5 text-left transition-colors ${
                  effectivePkg.name === pkg.name ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">{pkg.name}</span>
                  <div className="flex items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                    <span>v{pkg.latestVersion}</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.pubPoints}/160 pts</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.likes} likes</span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{pkg.summary}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{pkg.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pkg.nullSafety ? 'Sound Null Safety' : 'Legacy'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pkg.platforms.join(', ')}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="font-mono text-xs text-sky-700">
                {effectivePkg.category} · v{effectivePkg.latestVersion}
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                {effectivePkg.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                handleCopySnippet(
                  `${effectivePkg.name}: ^${effectivePkg.latestVersion}`,
                  `yaml-${effectivePkg.name}`
                )
              }
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedPkg === `yaml-${effectivePkg.name}` ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied YAML</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Dependency</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 space-y-4 text-xs leading-relaxed">
            <div>
              <div className="font-semibold text-slate-900">Architectural Role</div>
              <p className="mt-1 text-slate-600">{effectivePkg.architectureRole}</p>
            </div>
            <div>
              <div className="font-semibold text-emerald-800">Recommended When</div>
              <p className="mt-1 text-slate-600">{effectivePkg.recommendedWhen}</p>
            </div>
            <div>
              <div className="font-semibold text-amber-800">Avoid When</div>
              <p className="mt-1 text-slate-600">{effectivePkg.avoidWhen}</p>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-slate-900">Best-Practice Dart 3 Pattern</span>
                <button
                  type="button"
                  onClick={() => handleCopySnippet(effectivePkg.snippet, `code-${effectivePkg.name}`)}
                  className="text-xs font-medium text-sky-700 hover:underline"
                >
                  {copiedPkg === `code-${effectivePkg.name}` ? 'Copied' : 'Copy Snippet'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-sky-200">
                {effectivePkg.snippet}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
