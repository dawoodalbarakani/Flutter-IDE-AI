'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Check,
  Copy,
  ExternalLink,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Search,
  ShieldAlert,
  Wand2,
} from 'lucide-react';
import { CURATED_PUB_PACKAGES, PubPackageInsight } from '@/lib/flutter-knowledge';
import { useI18n } from '@/lib/i18n';
import { analyzePubspecUpgrades, applyPubspecUpgrades } from '@/lib/project-analyzer';
import { SAMPLE_WORKSPACES } from '@/lib/sample-workspaces';
import { buildPubspecDependenciesYaml } from '@/lib/workbench-helpers';

const CATEGORIES = [
  'All',
  'State Management',
  'Networking',
  'Routing',
  'Code Gen & Models',
  'Local Storage',
  'UI & Performance',
  'Testing',
  'Observability',
] as const;

interface LiveLookupResult {
  source: string;
  package: Record<string, unknown>;
}

interface PubDevExplorerProps {
  onAddPackageToWorkspace?: (name: string, version: string, isDev?: boolean) => void;
  currentPubspecYaml?: string;
  onApplyUpgradedPubspec?: (nextYaml: string) => void;
}

export default function PubDevExplorer({
  onAddPackageToWorkspace,
  currentPubspecYaml,
  onApplyUpgradedPubspec,
}: PubDevExplorerProps = {}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [selectedPkg, setSelectedPkg] = useState<PubPackageInsight>(CURATED_PUB_PACKAGES[0]);
  const [stackNames, setStackNames] = useState<string[]>([
    'flutter_riverpod',
    'go_router',
    'dio',
    'very_good_analysis',
  ]);
  const [showRawLiveJson, setShowRawLiveJson] = useState(false);
  const [liveResult, setLiveResult] = useState<LiveLookupResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [copiedPkg, setCopiedPkg] = useState<string | null>(null);
  const [upgradeNotice, setUpgradeNotice] = useState<string | null>(null);

  const effectivePubspecYaml = currentPubspecYaml || SAMPLE_WORKSPACES[0].pubspecYaml;
  const upgradeReport = useMemo(
    () => analyzePubspecUpgrades(effectivePubspecYaml),
    [effectivePubspecYaml]
  );

  const handleApplySafeUpgrades = () => {
    const safeCandidates = upgradeReport.candidates.filter((c) => c.isOutdated && !c.isMajorUpgrade);
    if (safeCandidates.length === 0) return;
    const res = applyPubspecUpgrades(
      effectivePubspecYaml,
      safeCandidates.map((c) => ({ name: c.name, version: c.recommendedConstraint }))
    );
    if (res.upgradedCount > 0) {
      onApplyUpgradedPubspec?.(res.pubspecYaml);
      setUpgradeNotice(`Applied ${res.upgradedCount} non-breaking upgrade(s) to pubspec.yaml.`);
    }
  };

  const handleApplySingleUpgrade = (name: string, version: string) => {
    const res = applyPubspecUpgrades(effectivePubspecYaml, [{ name, version }]);
    if (res.upgradedCount > 0) {
      onApplyUpgradedPubspec?.(res.pubspecYaml);
      setUpgradeNotice(`Upgraded ${name} to ${version} in workspace pubspec.yaml.`);
    }
  };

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

  const selectedStackPackages = useMemo(
    () => CURATED_PUB_PACKAGES.filter((p) => stackNames.includes(p.name)),
    [stackNames]
  );
  const pubspecBundle = useMemo(
    () => buildPubspecDependenciesYaml(selectedStackPackages),
    [selectedStackPackages]
  );

  const toggleStackPackage = (name: string) => {
    setStackNames((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleLiveLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toLowerCase();
    if (!clean) return;
    setSearching(true);
    setSearchError(null);
    setShowRawLiveJson(false);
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

  const livePkg = liveResult?.package ?? null;
  const liveLatest =
    livePkg && typeof livePkg.latest === 'object' && livePkg.latest !== null
      ? (livePkg.latest as Record<string, unknown>)
      : null;
  const livePubspec =
    liveLatest && typeof liveLatest.pubspec === 'object' && liveLatest.pubspec !== null
      ? (liveLatest.pubspec as Record<string, unknown>)
      : null;
  const liveVersion =
    (typeof livePkg?.version === 'string' && livePkg.version) ||
    (typeof liveLatest?.version === 'string' && liveLatest.version) ||
    (typeof livePubspec?.version === 'string' && livePubspec.version) ||
    null;
  const liveDescription =
    (typeof livePkg?.description === 'string' && livePkg.description) ||
    (typeof livePubspec?.description === 'string' && livePubspec.description) ||
    null;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            {t.pubdevTitle}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {t.pubdevSubtitle}
          </p>
        </div>

        <form onSubmit={handleLiveLookup} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="pubdev-search" className="sr-only">
              Search or query any pub.dev package slug
            </label>
            <input
              id="pubdev-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or query pub.dev slug (e.g. cached_network_image)"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pe-3 ps-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-700 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="shrink-0 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
          >
            {searching ? 'Querying...' : t.pubdevSearchBtn}
          </button>
        </form>
      </div>

      {/* In-App pub.dev Dependency Upgrader & Breaking-Change Check */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ArrowUpCircle className="h-4 w-4 shrink-0 text-sky-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.pubdevUpgraderTitle}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{t.pubdevUpgraderSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="font-mono text-xs text-emerald-700 tabular-nums">
              {upgradeReport.upToDateCount} current
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs text-sky-800 tabular-nums">
              {upgradeReport.safeUpgradeCount} safe
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs text-amber-800 tabular-nums">
              {upgradeReport.majorUpgradeCount} major
            </span>
            {upgradeReport.safeUpgradeCount > 0 && onApplyUpgradedPubspec && (
              <button
                type="button"
                onClick={handleApplySafeUpgrades}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{t.pubdevApplySafeUpgrades}</span>
              </button>
            )}
          </div>
        </div>

        {upgradeNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
            {upgradeNotice}
          </div>
        )}

        {upgradeReport.candidates.filter((c) => c.isOutdated).length === 0 ? (
          <div className="text-xs text-emerald-800">{t.pubdevNoUpgrades}</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {upgradeReport.candidates
              .filter((c) => c.isOutdated)
              .map((cand) => (
                <div
                  key={cand.name}
                  className={`min-w-0 flex flex-col justify-between gap-2.5 rounded-lg border p-3.5 text-xs ${
                    cand.isMajorUpgrade
                      ? 'border-amber-200 bg-amber-50/50'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono break-words">
                        <span className="font-bold text-slate-900">{cand.name}</span>
                        <span className="text-slate-500">
                          {cand.declaredConstraint} &rarr;{' '}
                          <strong className="text-sky-800">{cand.recommendedConstraint}</strong>
                        </span>
                      </div>
                      {cand.isMajorUpgrade && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>{t.pubdevBreakingBadge}</span>
                        </span>
                      )}
                    </div>
                    {cand.breakingChanges.length > 0 && (
                      <ul className="space-y-0.5 text-[11px] text-amber-900">
                        {cand.breakingChanges.map((bc, idx) => (
                          <li key={idx}>• {bc}</li>
                        ))}
                      </ul>
                    )}
                    <p className="text-[11px] text-slate-600">{cand.migrationNotes}</p>
                  </div>

                  {onApplyUpgradedPubspec && (
                    <div className="flex items-center justify-end pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleApplySingleUpgrade(cand.name, cand.recommendedConstraint)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <ArrowUpCircle className="h-3 w-3 text-sky-700" />
                        <span>{t.pubdevUpgradeBtn}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        )}
      </section>

      {searchError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {searchError}
        </div>
      )}

      {liveResult && livePkg && (
        <div className="rounded-xl border border-sky-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Package className="h-4 w-4 text-sky-700" />
              <span className="font-mono text-sm font-bold text-slate-900">
                {String(livePkg.name ?? query)}
              </span>
              {liveVersion && (
                <span className="font-mono text-xs text-sky-800">v{liveVersion}</span>
              )}
              <span className="text-xs text-slate-500">· Source: {liveResult.source}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {liveVersion && typeof livePkg.name === 'string' && (
                <>
                  {onAddPackageToWorkspace && (
                    <button
                      type="button"
                      onClick={() =>
                        onAddPackageToWorkspace(String(livePkg.name), liveVersion, false)
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-800"
                    >
                      <PackagePlus className="h-3 w-3" />
                      <span>{t.pubdevAddToPubspec}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopySnippet(
                        `${String(livePkg.name)}: ^${liveVersion}`,
                        `live-yaml-${String(livePkg.name)}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedPkg === `live-yaml-${String(livePkg.name)}` ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>
                      {copiedPkg === `live-yaml-${String(livePkg.name)}` ? 'Copied' : 'Copy YAML'}
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowRawLiveJson((prev) => !prev)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {showRawLiveJson ? 'Hide Raw JSON' : 'Raw JSON'}
              </button>
              {typeof livePkg.name === 'string' && (
                <a
                  href={`https://pub.dev/packages/${encodeURIComponent(livePkg.name)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                >
                  <span>Open on pub.dev</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          {liveDescription && (
            <p className="text-xs leading-relaxed text-slate-700">{liveDescription}</p>
          )}

          {showRawLiveJson && (
            <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-sky-200">
              {JSON.stringify(liveResult.package, null, 2)}
            </pre>
          )}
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
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          {filteredCurated.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No curated ecosystem entries match &ldquo;{query}&rdquo;. Click{' '}
              <strong>Query pub.dev</strong> above to fetch directly from pub.dev API.
            </div>
          ) : (
            filteredCurated.map((pkg) => {
              const inStack = stackNames.includes(pkg.name);
              return (
                <div
                  key={pkg.name}
                  className={`flex flex-col justify-between gap-3 p-5 transition-colors sm:flex-row sm:items-start ${
                    effectivePkg.name === pkg.name ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPkg(pkg)}
                    className="min-w-0 flex-1 text-start"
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

                  <button
                    type="button"
                    onClick={() => toggleStackPackage(pkg.name)}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      inStack
                        ? 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {inStack ? (
                      <>
                        <Minus className="h-3.5 w-3.5" />
                        <span>In Stack</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add YAML</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Right Detail Panel + Live pubspec Stack Builder */}
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="font-mono text-xs text-sky-700">
                  {effectivePkg.category} · v{effectivePkg.latestVersion}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                  {effectivePkg.name}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onAddPackageToWorkspace && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddPackageToWorkspace(
                        effectivePkg.name,
                        effectivePkg.latestVersion,
                        effectivePkg.category === 'Testing' || effectivePkg.name === 'very_good_analysis'
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.pubdevAddToPubspec}</span>
                  </button>
                )}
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
                    onClick={() =>
                      handleCopySnippet(effectivePkg.snippet, `code-${effectivePkg.name}`)
                    }
                    className="text-xs font-medium text-sky-700 hover:underline"
                  >
                    {copiedPkg === `code-${effectivePkg.name}` ? 'Copied' : 'Copy Snippet'}
                  </button>
                </div>
                <pre className="max-w-full overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-sky-200">
                  {effectivePkg.snippet}
                </pre>
              </div>
            </div>
          </div>

          {/* Interactive pubspec.yaml Stack Builder */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  pubspec.yaml Stack Builder
                </h3>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {pubspecBundle.dependencyCount} runtime · {pubspecBundle.devDependencyCount} dev
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopySnippet(pubspecBundle.yamlBlock, 'stack-yaml')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
              >
                {copiedPkg === 'stack-yaml' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied Stack</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy pubspec.yaml</span>
                  </>
                )}
              </button>
            </div>

            {pubspecBundle.warnings.length > 0 && (
              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {pubspecBundle.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <pre className="max-h-60 max-w-full overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {pubspecBundle.yamlBlock}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
