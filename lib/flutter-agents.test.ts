import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_FLUTTER_AGENTS,
  FLUTTER_SKILLS,
  buildAgentSkillExecutionInput,
  composeAgentSystemInstruction,
  exportAgentMarkdown,
  filterAgentSkills,
  getActiveSkillsForAgent,
  getBoundMcpTools,
  normalizeCustomAgentInput,
  parseAgentMultiFilePatches,
  runSkillPreflightAudit,
} from './flutter-agents';

test('getActiveSkillsForAgent resolves default skills and custom toggled subsets', () => {
  const architect = BUILTIN_FLUTTER_AGENTS[0];
  const defaults = getActiveSkillsForAgent(architect);
  assert.equal(defaults.length, architect.defaultSkillIds.length);

  const subset = getActiveSkillsForAgent(architect, ['dart3-null-safety-auditor', 'patrol-widget-test-gen']);
  assert.deepEqual(
    subset.map((s) => s.id),
    ['dart3-null-safety-auditor', 'patrol-widget-test-gen']
  );
});

test('getBoundMcpTools deduplicates MCP tool names across attached skills', () => {
  const skills = FLUTTER_SKILLS.filter((s) =>
    ['clean-architecture-planner', 'dart3-null-safety-auditor', 'widget-120hz-perf-tuner'].includes(s.id)
  );
  const tools = getBoundMcpTools(skills);
  assert.equal(new Set(tools).size, tools.length);
  assert.equal(tools.includes('push_ide_code_suggestion'), true);
  assert.equal(tools.includes('design_flutter_architecture'), true);
});

test('composeAgentSystemInstruction embeds agent role, skills, and bound MCP tools', () => {
  const auditor = BUILTIN_FLUTTER_AGENTS[1];
  const active = getActiveSkillsForAgent(auditor);
  const instruction = composeAgentSystemInstruction(auditor, active);

  assert.equal(instruction.includes(auditor.name), true);
  assert.equal(instruction.includes('Dart 3 Null-Safety & AST Auditor'), true);
  assert.equal(instruction.includes('highlight_null_safety_issues'), true);
});

test('runSkillPreflightAudit detects bang operators, shrinkWrap traps, and insecure SharedPreferences token storage', () => {
  const sample = `
import 'package:shared_preferences/shared_preferences.dart';
Future<void> save(String? coupon) async {
  final prefs = await SharedPreferences.getInstance();
  await prefs.setString('auth_token', coupon!);
}
Widget list() => ListView.builder(shrinkWrap: true, itemBuilder: (_, __) => const SizedBox());
`;
  const preflight = runSkillPreflightAudit(sample, FLUTTER_SKILLS.slice(0, 2));
  assert.equal(preflight.findingCount > 0, true);
  assert.equal(preflight.recommendedSkillIds.includes('dart3-null-safety-auditor'), true);
  assert.equal(preflight.recommendedSkillIds.includes('widget-120hz-perf-tuner'), true);
  assert.equal(preflight.recommendedSkillIds.includes('store-release-hardener'), true);
});

test('filterAgentSkills filters accurately by category and search query', () => {
  const stateSkills = filterAgentSkills(FLUTTER_SKILLS, '', 'State');
  assert.equal(stateSkills.every((s) => s.category === 'State'), true);
  assert.equal(stateSkills.length, 2);

  const blocMatch = filterAgentSkills(FLUTTER_SKILLS, 'bloc_concurrency', 'All');
  assert.equal(blocMatch.length, 1);
  assert.equal(blocMatch[0].id, 'bloc-concurrency-guard');
});

test('buildAgentSkillExecutionInput injects live workspaceContext files and pubspec.yaml', () => {
  const agent = BUILTIN_FLUTTER_AGENTS[0];
  const skills = getActiveSkillsForAgent(agent);
  const preflight = runSkillPreflightAudit(agent.starterCode, skills);
  const input = buildAgentSkillExecutionInput(agent, skills, 'Refactor checkout', agent.starterCode, preflight, {
    workspaceName: 'Fintech App',
    pubspecYaml: 'name: fintech_app\nversion: 1.0.0',
    files: [{ path: 'lib/main.dart', content: 'void main() {}' }],
  });
  const md = exportAgentMarkdown(agent, skills);

  assert.equal(input.includes('Refactor checkout'), true);
  assert.equal(input.includes('Preflight Diagnostics:'), true);
  assert.equal(input.includes('Workspace Name: Fintech App'), true);
  assert.equal(input.includes('lib/main.dart'), true);
  assert.equal(md.includes(`# ${agent.name}`), true);
  assert.equal(md.includes('## Attached Engineering Skills'), true);
});

test('parseAgentMultiFilePatches extracts safe relative file patches and ignores unsafe paths', () => {
  const md = `
### \`lib/features/orders/orders_page.dart\`
\`\`\`dart
import 'package:flutter/material.dart';
class OrdersPage extends StatelessWidget {
  const OrdersPage({super.key});
  @override
  Widget build(BuildContext context) => const SizedBox();
}
\`\`\`

### \`../../etc/passwd\`
\`\`\`yaml
evil: true
\`\`\`

\`\`\`dart
// file: test/orders_page_test.dart
import 'package:flutter_test/flutter_test.dart';
void main() {}
\`\`\`
`;
  const patches = parseAgentMultiFilePatches(md);
  assert.equal(patches.length, 2);
  assert.equal(patches[0].path, 'lib/features/orders/orders_page.dart');
  assert.equal(patches[0].language, 'dart');
  assert.equal(patches[1].path, 'test/orders_page_test.dart');
});

test('normalizeCustomAgentInput sanitizes skill IDs and applies safe defaults', () => {
  const custom = normalizeCustomAgentInput({
    name: '  Fintech Security Reviewer  ',
    roleTitle: 'Security Lead',
    skillIds: ['store-release-hardener', 'non-existent-skill'],
    statePreference: 'bloc',
  });

  assert.equal(custom.name, 'Fintech Security Reviewer');
  assert.equal(custom.isCustom, true);
  assert.deepEqual(custom.defaultSkillIds, ['store-release-hardener']);
  assert.equal(custom.statePreference, 'bloc');
});
