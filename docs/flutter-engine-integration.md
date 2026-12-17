# MOMKEN Flutter Intelligence Engine integration

Flutter IDE AI can optionally proxy tools from the standalone MOMKEN Flutter Intelligence Engine through its existing authenticated MCP endpoint.

## Configuration

Set these variables on the Flutter IDE AI server runtime:

- `MOMKEN_FLUTTER_ENGINE_URL`: absolute URL ending in `/mcp`. Production must use HTTPS.
- `MOMKEN_FLUTTER_ENGINE_TOKEN`: server-side bearer token configured as `MOMKEN_MCP_TOKEN` on the engine.

Both values are required to enable the bridge. They are read only by the server route; the token is never returned to MCP clients or browser code. Local HTTP is accepted only for `localhost`, `127.0.0.1`, or `::1` development endpoints.

The engine must also allow the Flutter IDE AI service host in `MOMKEN_MCP_ALLOWED_HOSTS`. Keep the engine endpoint private behind TLS/reverse-proxy controls and do not place the bearer token in client-side environment variables.

## MCP tool discovery and calls

Local Flutter IDE AI tools keep their existing names. Remote tools are exposed with the `engine__` prefix to avoid collisions. For example:

- `engine__discover_flutter_environment`
- `engine__analyze_flutter_project`
- `engine__search_flutter_knowledge`

The prefix is removed before forwarding `tools/call` to the engine. The upstream tool result is returned unchanged. Remote tool discovery is fetched from the engine on `tools/list`; the integration does not maintain a stale hard-coded copy of the engine tool catalog.

The engine client uses MCP initialization for each stateless request, sends the `notifications/initialized` notification, and then issues the requested MCP method. Every upstream request uses the configured bearer token and disables HTTP caching.

## Project analysis boundaries

The engine's `analyze_flutter_project` tool accepts `project_path` relative to the engine's configured `MOMKEN_WORKSPACE_ROOT`. This is not the IDE browser's local filesystem path. The project must already be present inside the engine's trusted workspace. The engine analyzer reads project metadata and source-tree information only; it does not execute project code.

## Failure behavior

- If neither variable is configured, the existing local MCP server works unchanged and no remote tools are advertised.
- If only one variable is configured or the endpoint is invalid, the MCP route returns a generic configuration error without exposing secret values.
- Upstream HTTP, initialization, and MCP errors are returned as MCP errors. Credentials and upstream response headers are not forwarded to the MCP client.
