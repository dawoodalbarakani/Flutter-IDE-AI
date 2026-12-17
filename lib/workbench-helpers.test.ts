import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_PUB_PACKAGES, PRODUCTION_CHECKLIST } from './flutter-knowledge';
import { MCP_TOOLS } from './mcp-protocol';
import {
  buildLineDiffPreview,
  buildPubspecDependenciesYaml,
  computeChecklistSummary,
  filterMcpTools,
  formatProductionChecklistMarkdown,
} from './workbench-helpers';

test('computeChecklistSummary aggregates totals and category breakdown cleanly', () => {
  const summary = computeChecklistSummary(PRODUCTION_CHECKLIST, {
    obfuscate: true,
    'const-widgets': true,
    'strict-lints': true,
  });

  assert.equal(summary.completed, 3);
  assert.equal(summary.total, PRODUCTION_CHECKLIST.length);
  assert.equal(summary.byCategory.find((c) => c.category === 'Security')?.completed, 1);
  assert.equal(summary.byCategory.find((c) => c.category === 'Store & CI/CD')?.completed, 0);

  const md = formatProductionChecklistMarkdown(PRODUCTION_CHECKLIST, { obfuscate: true });
  assert.ok(md.includes('MOMKEN Flutter Production Release Checklist'));
  assert.ok(md.includes('- [x] **Dart symbol obfuscation'));
});

test('buildPubspecDependenciesYaml separates dependencies vs devDependencies and warns on competing state engines', () => {
  const riverpod = CURATED_PUB_PACKAGES.find((p) => p.name === 'flutter_riverpod')!;
  const bloc = CURATED_PUB_PACKAGES.find((p) => p.name === 'flutter_bloc')!;
  const mocktail = CURATED_PUB_PACKAGES.find((p) => p.name === 'mocktail')!;

  const result = buildPubspecDependenciesYaml([riverpod, bloc, mocktail]);
  assert.equal(result.dependencyCount, 2);
  assert.equal(result.devDependencyCount, 1);
  assert.ok(result.yamlBlock.includes('flutter_riverpod: ^'));
  assert.ok(result.yamlBlock.includes('mocktail: ^'));
  assert.ok(result.warnings.some((w) => w.includes('Competing state engines')));
});

test('filterMcpTools filters by category and search query', () => {
  const ideTools = filterMcpTools(MCP_TOOLS, '', 'IDE Real-Time');
  assert.ok(ideTools.length >= 3);
  assert.ok(ideTools.every((t) => t.category === 'IDE Real-Time'));

  const matching = filterMcpTools(MCP_TOOLS, 'pubspec', 'All');
  assert.ok(matching.some((t) => t.name === 'analyze_flutter_project'));
});

test('buildLineDiffPreview captures changed lines deterministically', () => {
  const diff = buildLineDiffPreview(
    'color: Colors.blue.withOpacity(0.5),',
    'color: Colors.blue.withValues(alpha: 0.5),'
  );
  assert.equal(diff.some((d) => d.type === 'removed' && d.text.includes('withOpacity')), true);
  assert.equal(diff.some((d) => d.type === 'added' && d.text.includes('withValues')), true);
});
