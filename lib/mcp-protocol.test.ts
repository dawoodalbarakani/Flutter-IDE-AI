import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleMcpJsonRpc,
  MCP_TOOLS,
  validateDartPackageSlug,
} from './mcp-protocol';
import { clearIdeChannel, getIdeChannelHistory } from './ide-realtime-bus';

test('MCP initialize returns protocol version and IDE realtime stream capabilities', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {},
  });

  assert.equal(res.id, 1);
  assert.equal(res.error, undefined);
  const result = res.result as {
    protocolVersion: string;
    serverInfo: { name: string };
    capabilities: { experimental?: { ideRealtimeStream?: { endpoint: string } } };
  };
  assert.equal(result.protocolVersion, '2024-11-05');
  assert.equal(result.serverInfo.name, 'momken-flutter-intelligence-engine');
  assert.equal(result.capabilities.experimental?.ideRealtimeStream?.endpoint, '/api/mcp/ide-stream');
});

test('MCP tools/list returns all 18 specialized Flutter engineering & IDE tools', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
  });

  const result = res.result as { tools: Array<{ name: string }> };
  assert.equal(result.tools.length, MCP_TOOLS.length);
  assert.equal(result.tools.length, 18);
  assert.equal(result.tools.some((t) => t.name === 'push_ide_code_suggestion'), true);
  assert.equal(result.tools.some((t) => t.name === 'highlight_null_safety_issues'), true);
  assert.equal(result.tools.some((t) => t.name === 'stream_performance_tips'), true);
  assert.equal(result.tools.some((t) => t.name === 'analyze_flutter_project'), true);
  assert.equal(result.tools.some((t) => t.name === 'check_architecture_compliance'), true);
  assert.equal(result.tools.some((t) => t.name === 'run_remote_flutter_tests'), true);
  assert.equal(result.tools.some((t) => t.name === 'list_workspace_files'), true);
  assert.equal(result.tools.some((t) => t.name === 'read_workspace_file'), true);
  assert.equal(result.tools.some((t) => t.name === 'write_workspace_file'), true);
  assert.equal(result.tools.some((t) => t.name === 'delete_workspace_file'), true);
});

test('MCP tools/call audit_flutter_code detects issues and applies autoFix', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'audit_flutter_code',
      arguments: {
        dartCode: 'final c = Colors.amber.withOpacity(0.2);',
        autoFix: true,
      },
    },
  });

  const result = res.result as { content: Array<{ text: string }> };
  const parsed = JSON.parse(result.content[0].text);
  assert.equal(parsed.totalIssues >= 1, true);
  assert.equal(parsed.quickFixesApplied, 1);
  assert.equal(parsed.suggestedCode.includes('.withValues(alpha: 0.2)'), true);
});

test('MCP real-time IDE tools push code suggestions, null safety highlights, and performance tips onto channel', async () => {
  const channel = 'test-mcp-ide-channel';
  clearIdeChannel(channel);

  const pushRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: {
      name: 'push_ide_code_suggestion',
      arguments: {
        channel,
        filePath: 'lib/features/checkout/checkout_page.dart',
        startLine: 45,
        endLine: 45,
        title: 'Use wide-gamut withValues',
        rationale: 'Deprecated withOpacity loses alpha precision',
        replacementCode: 'color: Colors.skyBlue.withValues(alpha: 0.15),',
      },
    },
  });
  assert.equal(pushRes.error, undefined);

  const nsRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: {
      name: 'highlight_null_safety_issues',
      arguments: {
        channel,
        filePath: 'lib/features/checkout/checkout_page.dart',
        dartCode: 'final x = couponCode!;\ndynamic payload = {};',
      },
    },
  });
  assert.equal(nsRes.error, undefined);

  const perfRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: {
      name: 'stream_performance_tips',
      arguments: {
        channel,
        filePath: 'lib/features/checkout/checkout_page.dart',
        widgetCode: 'ListView.builder(shrinkWrap: true, itemBuilder: (_, __) => const SizedBox())',
      },
    },
  });
  assert.equal(perfRes.error, undefined);

  const history = getIdeChannelHistory(channel);
  assert.equal(history.length >= 3, true);
  assert.equal(history.some((e) => e.type === 'code_suggestion'), true);
  assert.equal(history.some((e) => e.type === 'null_safety_highlight'), true);
  assert.equal(history.some((e) => e.type === 'performance_tip'), true);
});

test('MCP analyze_flutter_project inspects lib/ files, outdated pubspec packages, and BLoC/Riverpod compliance', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 15,
    method: 'tools/call',
    params: {
      name: 'analyze_flutter_project',
      arguments: {
        files: {
          'lib/features/orders/domain/order.dart': "import 'package:flutter/material.dart';\nclass Order {}",
          'lib/features/orders/presentation/orders_controller.dart':
            "import 'package:riverpod_annotation/riverpod_annotation.dart';\n@riverpod\nclass OrdersController extends _$OrdersController {}",
        },
        pubspecYaml: `
name: shop_app
environment:
  sdk: ">=3.5.0 <4.0.0"
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.2.0
  flutter_bloc: ^8.1.0
`,
      },
    },
  });

  assert.equal(res.error, undefined);
  const result = res.result as { content: Array<{ text: string }> };
  const parsed = JSON.parse(result.content[0].text);
  assert.equal(parsed.libScan.features.includes('orders'), true);
  assert.equal(parsed.pubspecAudit.outdatedPackages.length >= 2, true);
  assert.equal(parsed.pubspecAudit.conflictingPackages.length >= 1, true);
});

test('MCP resources/read returns clean architecture blueprint markdown', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 4,
    method: 'resources/read',
    params: { uri: 'flutter://patterns/riverpod-clean-arch' },
  });

  const result = res.result as { contents: Array<{ text: string }> };
  assert.equal(result.contents[0].text.includes('Riverpod'), true);
});

test('validates pub.dev package slugs to prevent unsafe URLs', () => {
  assert.equal(validateDartPackageSlug('flutter_riverpod'), true);
  assert.equal(validateDartPackageSlug('dio'), true);
  assert.equal(validateDartPackageSlug('../etc/passwd'), false);
  assert.equal(validateDartPackageSlug('https://evil.com'), false);
});


test('design_flutter_architecture scopes every generated path and code symbol to the requested feature', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 30,
    method: 'tools/call',
    params: {
      name: 'design_flutter_architecture',
      arguments: { featureName: 'authentication', stateManagement: 'riverpod' },
    },
  });

  assert.equal(res.error, undefined);
  const result = res.result as { content: Array<{ text: string }> };
  const blueprint = JSON.parse(result.content[0].text) as {
    feature: string;
    folderStructure: string;
    starterCode: string;
  };
  assert.equal(blueprint.feature, 'authentication');
  assert.match(blueprint.folderStructure, /authentication_dto\.dart/);
  assert.doesNotMatch(blueprint.folderStructure, /orders|checkout/);
  assert.match(blueprint.starterCode, /Authentication/);
  assert.doesNotMatch(blueprint.starterCode, /Order|Checkout/);
});

test('generate_state_management_module emits a self-contained Riverpod contract with consistent cancellation', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 31,
    method: 'tools/call',
    params: {
      name: 'generate_state_management_module',
      arguments: { pattern: 'riverpod', entityName: 'Invoice' },
    },
  });

  assert.equal(res.error, undefined);
  const result = res.result as { content: Array<{ text: string }> };
  const code = result.content[0].text;
  assert.match(code, /import 'package:dio\/dio\.dart';/);
  assert.match(code, /class Invoice\b/);
  assert.match(code, /abstract interface class InvoiceRepository/);
  assert.match(code, /InvoiceRepository invoiceRepository\(Ref ref\)/);
  assert.match(code, /fetchAll\(\{CancelToken\? cancelToken\}\)/);
  assert.match(code, /return repository\.fetchAll\(cancelToken: token\)/);
  assert.match(code, /_load\(ref\.watch\(invoiceRepositoryProvider\)\)/);
  assert.match(code, /_load\(ref\.read\(invoiceRepositoryProvider\)\)/);
  assert.match(code, /ref\.onDispose\(\(\) => _activeCancelToken\?\.cancel\(\)\)/);
});

test('MCP tools/list exposes namespaced tools from the connected Flutter Engine', async () => {
  const res = await handleMcpJsonRpc(
    { jsonrpc: '2.0', id: 40, method: 'tools/list' },
    undefined,
    {
      listTools: async () => [{
        name: 'search_flutter_knowledge',
        description: 'Search indexed Flutter engineering knowledge',
        inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      }],
      callTool: async () => null,
    },
  );

  assert.equal(res.error, undefined);
  const result = res.result as { tools: Array<{ name: string }> };
  assert.equal(result.tools.some((tool) => tool.name === 'search_flutter_knowledge'), false);
  assert.equal(result.tools.some((tool) => tool.name === 'engine__search_flutter_knowledge'), true);
});

test('MCP tools/call forwards namespaced Flutter Engine tool calls and preserves upstream results', async () => {
  let calledName = '';
  let calledArgs: Record<string, unknown> = {};
  const expected = { content: [{ type: 'text', text: 'knowledge results' }] };
  const res = await handleMcpJsonRpc(
    {
      jsonrpc: '2.0',
      id: 41,
      method: 'tools/call',
      params: { name: 'engine__search_flutter_knowledge', arguments: { query: 'Riverpod cancellation' } },
    },
    undefined,
    {
      listTools: async () => [],
      callTool: async (name, args) => {
        calledName = name;
        calledArgs = args;
        return expected;
      },
    },
  );

  assert.equal(res.error, undefined);
  assert.equal(calledName, 'search_flutter_knowledge');
  assert.deepEqual(calledArgs, { query: 'Riverpod cancellation' });
  assert.deepEqual(res.result, expected);
});

test('MCP rejects remote engine tool calls when the integration is not configured', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 42,
    method: 'tools/call',
    params: { name: 'engine__analyze_flutter_project', arguments: { project_path: 'app' } },
  });
  assert.equal(res.error?.code, -32601);
});

test('MCP tools/call run_remote_flutter_tests executes sandbox tests remotely', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 43,
    method: 'tools/call',
    params: {
      name: 'run_remote_flutter_tests',
      arguments: {
        dartCode: '@riverpod class Items extends _$Items { FutureOr<List<String>> build() async { final cancelToken = CancelToken(); ref.onDispose(cancelToken.cancel); return AsyncValue.guard(() async => []); } }',
        suitePreset: 'riverpod_notifier',
        targetPlatform: 'ios',
      },
    },
  });
  assert.equal(res.error, undefined);
  const result = res.result as { content: Array<{ text: string }> };
  const parsed = JSON.parse(result.content[0].text);
  assert.equal(parsed.success, true);
  assert.equal(parsed.environment.isolatedExecution, true);
  assert.ok(parsed.summary.passed >= 3);
});

test('MCP workspace tools read, write, list, reject traversal, publish SSE patch, and protect pubspec.yaml', async () => {
  const channel = 'test-workspace-mcp-channel';
  clearIdeChannel(channel);

  const listBefore = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 50,
    method: 'tools/call',
    params: { name: 'list_workspace_files', arguments: { channel } },
  });
  assert.equal(listBefore.error, undefined);

  const writeRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 51,
    method: 'tools/call',
    params: {
      name: 'write_workspace_file',
      arguments: {
        channel,
        path: 'lib/features/profile/profile_card.dart',
        content: "import 'package:flutter/material.dart';\nclass ProfileCard extends StatelessWidget { const ProfileCard({super.key}); @override Widget build(BuildContext context) => const Text('OK'); }\n",
        summary: 'Add ProfileCard component from mobile chat',
      },
    },
  });
  assert.equal(writeRes.error, undefined);

  const readRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 52,
    method: 'tools/call',
    params: {
      name: 'read_workspace_file',
      arguments: { channel, path: 'lib/features/profile/profile_card.dart' },
    },
  });
  const readPayload = JSON.parse(
    (readRes.result as { content: Array<{ text: string }> }).content[0].text
  );
  assert.match(readPayload.content, /class ProfileCard/);

  const history = getIdeChannelHistory(channel);
  assert.equal(history.some((e) => e.type === 'code_suggestion'), true);

  const traversalRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 53,
    method: 'tools/call',
    params: {
      name: 'write_workspace_file',
      arguments: { channel, path: '../secrets.env', content: 'oops' },
    },
  });
  assert.equal(traversalRes.error?.code, -32602);

  const deletePubspec = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 54,
    method: 'tools/call',
    params: {
      name: 'delete_workspace_file',
      arguments: { channel, path: 'pubspec.yaml' },
    },
  });
  assert.equal(deletePubspec.error?.code, -32602);

  const deleteCreated = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 55,
    method: 'tools/call',
    params: {
      name: 'delete_workspace_file',
      arguments: { channel, path: 'lib/features/profile/profile_card.dart' },
    },
  });
  assert.equal(deleteCreated.error, undefined);
});
