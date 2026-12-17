export interface FlutterEngineTool {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export type FlutterEngineFetch = typeof fetch;

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export class FlutterEngineClient {
  private readonly endpoint: string;

  constructor(
    endpoint: string,
    private readonly token: string,
    private readonly fetcher: FlutterEngineFetch = fetch,
  ) {
    if (!token.trim()) throw new Error('MOMKEN Flutter Engine bearer token is required');

    let parsed: URL;
    try {
      parsed = new URL(endpoint);
    } catch {
      throw new Error('MOMKEN_FLUTTER_ENGINE_URL must be an absolute HTTPS URL');
    }

    const localHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]');
    if (parsed.protocol !== 'https:' && !localHttp) {
      throw new Error('MOMKEN_FLUTTER_ENGINE_URL must use HTTPS (HTTP is allowed only for localhost)');
    }
    if (parsed.username || parsed.password) throw new Error('Engine URL must not contain credentials');
    if (parsed.search || parsed.hash) throw new Error('Engine URL must not contain a query or fragment');
    if (!parsed.pathname.endsWith('/mcp')) {
      throw new Error('MOMKEN_FLUTTER_ENGINE_URL must point to the MCP /mcp endpoint');
    }
    this.endpoint = parsed.toString();
  }

  async listTools(): Promise<FlutterEngineTool[]> {
    const result = await this.request('tools/list');
    if (typeof result !== 'object' || result === null || !Array.isArray((result as { tools?: unknown }).tools)) {
      throw new Error('Flutter Engine returned an invalid tools/list response');
    }

    return (result as { tools: unknown[] }).tools.map((tool) => {
      if (typeof tool !== 'object' || tool === null) {
        throw new Error('Flutter Engine returned an invalid tool definition');
      }
      const candidate = tool as Record<string, unknown>;
      if (
        typeof candidate.name !== 'string' ||
        !/^[a-zA-Z][a-zA-Z0-9_.-]{0,127}$/.test(candidate.name) ||
        typeof candidate.inputSchema !== 'object' ||
        candidate.inputSchema === null
      ) {
        throw new Error('Flutter Engine returned a tool with an invalid name or input schema');
      }
      return {
        name: candidate.name,
        description: typeof candidate.description === 'string' ? candidate.description : '',
        inputSchema: candidate.inputSchema as Record<string, unknown>,
      };
    });
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,127}$/.test(name)) {
      throw new Error('Invalid Flutter Engine tool name');
    }
    return this.request('tools/call', { name, arguments: args });
  }

  private async request(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const initialized = await this.post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'flutter-ide-ai', version: '1.0.0' },
      },
    });
    if (initialized.error) {
      throw new Error(`Flutter Engine initialization failed: ${initialized.error.message}`);
    }

    await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' });

    const response = await this.post({
      jsonrpc: '2.0',
      id: 2,
      method,
      ...(params ? { params } : {}),
    });
    if (response.error) {
      throw new Error(`Flutter Engine MCP error (${response.error.code}): ${response.error.message}`);
    }
    if (!('result' in response)) throw new Error('Flutter Engine returned an empty MCP response');
    return response.result;
  }

  private async post(payload: Record<string, unknown>): Promise<JsonRpcResponse> {
    let response: Response;
    try {
      response = await this.fetcher(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify(payload),
        cache: 'no-store',
      });
    } catch {
      throw new Error('Unable to reach MOMKEN Flutter Intelligence Engine');
    }

    if (payload.method === 'notifications/initialized' && response.status === 202) {
      return { jsonrpc: '2.0', id: 0, result: {} };
    }
    if (!response.ok) {
      throw new Error(`Flutter Engine HTTP request failed with status ${response.status}`);
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new Error('Flutter Engine returned a non-JSON MCP response');
    }
    if (typeof data !== 'object' || data === null || (data as { jsonrpc?: unknown }).jsonrpc !== '2.0') {
      throw new Error('Flutter Engine returned an invalid JSON-RPC response');
    }
    const parsed = data as JsonRpcResponse;
    if (payload.id !== undefined && parsed.id !== payload.id) {
      throw new Error('Flutter Engine returned a mismatched JSON-RPC response id');
    }
    return parsed;
  }
}
