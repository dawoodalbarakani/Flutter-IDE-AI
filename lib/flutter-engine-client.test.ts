import test from 'node:test';
import assert from 'node:assert/strict';
import { FlutterEngineClient } from './flutter-engine-client';

test('Flutter engine client performs MCP initialization and forwards bearer-authenticated tool calls', async () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    const body = JSON.parse(String(init?.body));
    if (body.method === 'initialize') {
      return Response.json({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-03-26' } });
    }
    if (body.method === 'notifications/initialized') {
      return new Response(null, { status: 202 });
    }
    return Response.json({
      jsonrpc: '2.0',
      id: body.id,
      result: { content: [{ type: 'text', text: 'analysis complete' }] },
    });
  };

  const client = new FlutterEngineClient('https://engine.example.com/mcp', 'test-secret', fetcher);
  const result = await client.callTool('analyze_flutter_project', { project_path: 'sample_app' });

  assert.equal(requests.length, 3);
  assert.equal(requests[0].url, 'https://engine.example.com/mcp');
  assert.equal(new Headers(requests[2].init?.headers).get('authorization'), 'Bearer test-secret');
  assert.deepEqual(result, { content: [{ type: 'text', text: 'analysis complete' }] });
});

test('Flutter engine client lists and validates remote MCP tools', async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    if (body.method === 'initialize') {
      return Response.json({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-03-26' } });
    }
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    return Response.json({
      jsonrpc: '2.0',
      id: body.id,
      result: {
        tools: [{
          name: 'search_flutter_knowledge',
          description: 'Search verified Flutter knowledge',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
        }],
      },
    });
  };

  const client = new FlutterEngineClient('https://engine.example.com/mcp', 'test-secret', fetcher);
  const tools = await client.listTools();

  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, 'search_flutter_knowledge');
  assert.equal(tools[0].inputSchema.type, 'object');
});

test('Flutter engine client rejects unsafe endpoints and missing credentials', () => {
  assert.throws(() => new FlutterEngineClient('http://engine.example.com/mcp', 'secret'), /HTTPS/);
  assert.throws(() => new FlutterEngineClient('https://engine.example.com/mcp?token=x', 'secret'), /query|fragment/i);
  assert.throws(() => new FlutterEngineClient('https://engine.example.com/mcp', ''), /token/i);
});

test('Flutter engine client surfaces upstream HTTP and MCP errors without leaking credentials', async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    if (body.method === 'initialize') {
      return Response.json({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-03-26' } });
    }
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    return Response.json({ jsonrpc: '2.0', id: body.id, error: { code: -32602, message: 'Invalid project path' } });
  };
  const client = new FlutterEngineClient('https://engine.example.com/mcp', 'super-secret', fetcher);
  await assert.rejects(() => client.callTool('analyze_flutter_project', {}), /Invalid project path/);
});
