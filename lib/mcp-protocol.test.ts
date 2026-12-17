import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleMcpJsonRpc,
  MCP_TOOLS,
  validateDartPackageSlug,
} from './mcp-protocol';

test('MCP initialize returns protocol version and capabilities', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {},
  });

  assert.equal(res.id, 1);
  assert.equal(res.error, undefined);
  const result = res.result as { protocolVersion: string; serverInfo: { name: string } };
  assert.equal(result.protocolVersion, '2024-11-05');
  assert.equal(result.serverInfo.name, 'momken-flutter-intelligence-engine');
});

test('MCP tools/list returns all 8 specialized Flutter engineering tools', async () => {
  const res = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
  });

  const result = res.result as { tools: Array<{ name: string }> };
  assert.equal(result.tools.length, MCP_TOOLS.length);
  assert.equal(result.tools.some((t) => t.name === 'audit_flutter_code'), true);
  assert.equal(result.tools.some((t) => t.name === 'query_pub_dev_package'), true);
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
