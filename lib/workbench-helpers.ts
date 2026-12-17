import type { ProductionChecklistItem, PubPackageInsight } from './flutter-knowledge';
import type { McpToolDefinition } from './mcp-protocol';

export interface ChecklistCategorySummary {
  category: ProductionChecklistItem['category'];
  completed: number;
  total: number;
  percent: number;
}

export interface PubspecSelectionResult {
  yamlBlock: string;
  warnings: string[];
  dependencyCount: number;
  devDependencyCount: number;
}

export interface SimpleLineDiffEntry {
  lineNumber: number;
  type: 'same' | 'removed' | 'added';
  text: string;
}

export function computeChecklistSummary(
  items: ProductionChecklistItem[],
  checkedIds: Record<string, boolean>
): {
  completed: number;
  total: number;
  percent: number;
  byCategory: ChecklistCategorySummary[];
} {
  const categories: ProductionChecklistItem['category'][] = [
    'Security',
    'Performance',
    'Architecture',
    'Store & CI/CD',
  ];

  const byCategory = categories.map((category) => {
    const group = items.filter((item) => item.category === category);
    const completed = group.filter((item) => Boolean(checkedIds[item.id])).length;
    const total = group.length;
    return {
      category,
      completed,
      total,
      percent: total === 0 ? 100 : Math.round((completed / total) * 100),
    };
  });

  const completed = items.filter((item) => Boolean(checkedIds[item.id])).length;
  const total = items.length;
  return {
    completed,
    total,
    percent: total === 0 ? 100 : Math.round((completed / total) * 100),
    byCategory,
  };
}

export function formatProductionChecklistMarkdown(
  items: ProductionChecklistItem[],
  checkedIds: Record<string, boolean>
): string {
  const summary = computeChecklistSummary(items, checkedIds);
  const lines: string[] = [
    '# MOMKEN Flutter Production Release Checklist',
    '',
    `Readiness: **${summary.completed}/${summary.total} gates verified (${summary.percent}%)**`,
    '',
  ];

  for (const cat of summary.byCategory) {
    lines.push(`## ${cat.category} (${cat.completed}/${cat.total})`);
    for (const item of items.filter((i) => i.category === cat.category)) {
      const mark = checkedIds[item.id] ? 'x' : ' ';
      lines.push(`- [${mark}] **${item.title}** (${item.impact} Impact)`);
      lines.push(`  - Rule: \`${item.commandOrRule}\``);
    }
    lines.push('');
  }

  return lines.join('\n');
}

const DEV_ONLY_CATEGORIES = new Set<PubPackageInsight['category']>(['Testing', 'Observability']);
const DEV_PACKAGE_NAMES = new Set<string>([
  'bloc_test',
  'mocktail',
  'patrol',
  'very_good_analysis',
]);

export function buildPubspecDependenciesYaml(selectedPackages: PubPackageInsight[]): PubspecSelectionResult {
  const deps: PubPackageInsight[] = [];
  const devDeps: PubPackageInsight[] = [];
  const names = new Set(selectedPackages.map((p) => p.name));

  for (const pkg of [...selectedPackages].sort((a, b) => a.name.localeCompare(b.name))) {
    if (DEV_PACKAGE_NAMES.has(pkg.name) || DEV_ONLY_CATEGORIES.has(pkg.category)) {
      if (pkg.name === 'talker_flutter') {
        deps.push(pkg);
      } else {
        devDeps.push(pkg);
      }
    } else {
      deps.push(pkg);
    }
  }

  const warnings: string[] = [];
  if (names.has('flutter_riverpod') && names.has('flutter_bloc')) {
    warnings.push(
      'Competing state engines selected (flutter_riverpod + flutter_bloc). Standardize on a single primary state layer.'
    );
  }
  if (names.has('riverpod_annotation') && !names.has('flutter_riverpod')) {
    warnings.push('riverpod_annotation requires flutter_riverpod in dependencies.');
  }
  if (names.has('bloc_concurrency') && !names.has('flutter_bloc')) {
    warnings.push('bloc_concurrency is designed to pair with flutter_bloc.');
  }
  if (names.has('bloc_test') && !names.has('flutter_bloc') && names.has('flutter_riverpod')) {
    warnings.push('bloc_test is intended for BLoC/Cubit suites rather than Riverpod-only projects.');
  }

  const lines: string[] = ['dependencies:', '  flutter:', '    sdk: flutter'];
  for (const pkg of deps) {
    lines.push(`  ${pkg.name}: ^${pkg.latestVersion}`);
  }
  if (devDeps.length > 0) {
    lines.push('', 'dev_dependencies:', '  flutter_test:', '    sdk: flutter');
    for (const pkg of devDeps) {
      lines.push(`  ${pkg.name}: ^${pkg.latestVersion}`);
    }
  }

  return {
    yamlBlock: lines.join('\n'),
    warnings,
    dependencyCount: deps.length,
    devDependencyCount: devDeps.length,
  };
}

export function filterMcpTools(
  tools: McpToolDefinition[],
  query: string,
  category: string
): McpToolDefinition[] {
  const q = query.trim().toLowerCase();
  return tools.filter((tool) => {
    const matchesCategory = category === 'All' || tool.category === category;
    const matchesQuery =
      !q ||
      tool.name.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q) ||
      tool.category.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });
}

export function buildLineDiffPreview(originalCode: string, fixedCode: string): SimpleLineDiffEntry[] {
  const origLines = originalCode.split('\n');
  const nextLines = fixedCode.split('\n');
  const entries: SimpleLineDiffEntry[] = [];
  const maxLen = Math.max(origLines.length, nextLines.length);

  for (let i = 0; i < maxLen; i++) {
    const before = origLines[i];
    const after = nextLines[i];
    if (before === after && before !== undefined) {
      entries.push({ lineNumber: i + 1, type: 'same', text: before });
    } else {
      if (before !== undefined) {
        entries.push({ lineNumber: i + 1, type: 'removed', text: before });
      }
      if (after !== undefined) {
        entries.push({ lineNumber: i + 1, type: 'added', text: after });
      }
    }
  }
  return entries;
}
