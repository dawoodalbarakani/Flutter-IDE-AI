import {
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  normalizeFlutterFilePath,
  pathToFileDocId,
  type WorkspaceFileNode,
} from './workspace-files';
import { sanitizeChannelId } from './ide-realtime-bus';
import { SAMPLE_WORKSPACES } from './sample-workspaces';
import { buildMultiFileTreeFromPreset } from './workspace-files';

export interface ServerWorkspaceSnapshot {
  workspaceKey: string;
  name: string;
  pubspecYaml: string;
  targetStateManagement: 'riverpod' | 'bloc';
  files: WorkspaceFileNode[];
  updatedAt: string;
  version: number;
}

const MAX_WORKSPACES = 32;
const MAX_FILES_PER_WORKSPACE = 60;
const MAX_CONTENT_BYTES = 128 * 1024;

const globalForWorkspaceStore = globalThis as typeof globalThis & {
  __momkenServerWorkspaces?: Map<string, ServerWorkspaceSnapshot>;
};

const store: Map<string, ServerWorkspaceSnapshot> =
  globalForWorkspaceStore.__momkenServerWorkspaces ?? new Map<string, ServerWorkspaceSnapshot>();
globalForWorkspaceStore.__momkenServerWorkspaces = store;

function getOrCreateWorkspace(workspaceKey?: string | null): ServerWorkspaceSnapshot {
  const key = sanitizeChannelId(workspaceKey);
  let ws = store.get(key);
  if (!ws) {
    if (store.size >= MAX_WORKSPACES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey && oldestKey !== 'default') {
        store.delete(oldestKey);
      }
    }
    const starter = SAMPLE_WORKSPACES[0];
    ws = {
      workspaceKey: key,
      name: starter.label,
      pubspecYaml: starter.pubspecYaml,
      targetStateManagement: 'riverpod',
      files: buildMultiFileTreeFromPreset(starter),
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    store.set(key, ws);
  }
  return ws;
}

export function getServerWorkspaceSnapshot(workspaceKey?: string | null): ServerWorkspaceSnapshot {
  const ws = getOrCreateWorkspace(workspaceKey);
  return {
    ...ws,
    files: ws.files.map((f) => ({ ...f })),
  };
}

export function replaceServerWorkspaceSnapshot(input: {
  workspaceKey?: string | null;
  name?: string;
  pubspecYaml?: string;
  targetStateManagement?: 'riverpod' | 'bloc';
  files: Array<{ path: string; content: string }>;
}): ServerWorkspaceSnapshot {
  const key = sanitizeChannelId(input.workspaceKey);
  const current = getOrCreateWorkspace(key);

  const sanitizedFiles: WorkspaceFileNode[] = [];
  const seen = new Set<string>();
  for (const raw of input.files.slice(0, MAX_FILES_PER_WORKSPACE)) {
    const path = normalizeFlutterFilePath(String(raw.path ?? ''));
    if (!isSafeFlutterFilePath(path) || seen.has(path)) continue;
    const content = String(raw.content ?? '');
    if (new TextEncoder().encode(content).byteLength > MAX_CONTENT_BYTES) continue;
    seen.add(path);
    sanitizedFiles.push({
      id: pathToFileDocId(path),
      path,
      content,
      language: inferLanguageFromPath(path),
    });
  }

  const next: ServerWorkspaceSnapshot = {
    workspaceKey: key,
    name: (input.name ?? current.name).trim().slice(0, 120) || 'Flutter Workspace',
    pubspecYaml:
      typeof input.pubspecYaml === 'string'
        ? input.pubspecYaml.slice(0, 65536)
        : current.pubspecYaml,
    targetStateManagement:
      input.targetStateManagement === 'bloc' ? 'bloc' : current.targetStateManagement,
    files: sanitizedFiles,
    updatedAt: new Date().toISOString(),
    version: current.version + 1,
  };
  store.set(key, next);
  return getServerWorkspaceSnapshot(key);
}

export function listServerWorkspaceFiles(workspaceKey?: string | null): {
  workspaceKey: string;
  name: string;
  version: number;
  files: Array<{ path: string; language: string; lines: number; bytes: number }>;
} {
  const ws = getOrCreateWorkspace(workspaceKey);
  const list = ws.files.map((f) => ({
    path: f.path,
    language: f.language,
    lines: f.content.split('\n').length,
    bytes: new TextEncoder().encode(f.content).byteLength,
  }));
  list.push({
    path: 'pubspec.yaml',
    language: 'yaml',
    lines: ws.pubspecYaml.split('\n').length,
    bytes: new TextEncoder().encode(ws.pubspecYaml).byteLength,
  });
  return {
    workspaceKey: ws.workspaceKey,
    name: ws.name,
    version: ws.version,
    files: list.sort((a, b) => a.path.localeCompare(b.path)),
  };
}

export function readServerWorkspaceFile(
  rawPath: string,
  workspaceKey?: string | null
): { ok: true; path: string; language: string; content: string; version: number } | { ok: false; error: string } {
  const path = normalizeFlutterFilePath(rawPath);
  if (!isSafeFlutterFilePath(path)) {
    return { ok: false, error: 'Invalid or unsafe workspace file path.' };
  }
  const ws = getOrCreateWorkspace(workspaceKey);
  if (path.toLowerCase() === 'pubspec.yaml') {
    return {
      ok: true,
      path: 'pubspec.yaml',
      language: 'yaml',
      content: ws.pubspecYaml,
      version: ws.version,
    };
  }
  const found = ws.files.find((f) => f.path === path);
  if (!found) {
    return { ok: false, error: `File "${path}" not found in workspace "${ws.workspaceKey}".` };
  }
  return {
    ok: true,
    path: found.path,
    language: found.language,
    content: found.content,
    version: ws.version,
  };
}

export function writeServerWorkspaceFile(
  rawPath: string,
  content: string,
  workspaceKey?: string | null
): { ok: true; path: string; action: 'created' | 'updated'; version: number } | { ok: false; error: string } {
  const path = normalizeFlutterFilePath(rawPath);
  if (!isSafeFlutterFilePath(path)) {
    return {
      ok: false,
      error: 'Path rejected. Use a safe relative .dart, .yaml, .yml, or .md path without "..".',
    };
  }
  if (new TextEncoder().encode(content).byteLength > MAX_CONTENT_BYTES) {
    return { ok: false, error: 'File content exceeds 128KB safety limit.' };
  }

  const ws = getOrCreateWorkspace(workspaceKey);
  if (path.toLowerCase() === 'pubspec.yaml') {
    ws.pubspecYaml = content;
    ws.version += 1;
    ws.updatedAt = new Date().toISOString();
    return { ok: true, path: 'pubspec.yaml', action: 'updated', version: ws.version };
  }

  const idx = ws.files.findIndex((f) => f.path === path);
  if (idx >= 0) {
    ws.files[idx] = { ...ws.files[idx], content };
    ws.version += 1;
    ws.updatedAt = new Date().toISOString();
    return { ok: true, path, action: 'updated', version: ws.version };
  }

  if (ws.files.length >= MAX_FILES_PER_WORKSPACE) {
    return { ok: false, error: `Workspace file limit (${MAX_FILES_PER_WORKSPACE}) reached.` };
  }

  ws.files.push({
    id: pathToFileDocId(path),
    path,
    content,
    language: inferLanguageFromPath(path),
  });
  ws.version += 1;
  ws.updatedAt = new Date().toISOString();
  return { ok: true, path, action: 'created', version: ws.version };
}

export function deleteServerWorkspaceFile(
  rawPath: string,
  workspaceKey?: string | null
): { ok: true; path: string; version: number } | { ok: false; error: string } {
  const path = normalizeFlutterFilePath(rawPath);
  if (!isSafeFlutterFilePath(path)) {
    return { ok: false, error: 'Invalid or unsafe workspace file path.' };
  }
  if (path.toLowerCase() === 'pubspec.yaml') {
    return { ok: false, error: 'pubspec.yaml cannot be deleted.' };
  }
  const ws = getOrCreateWorkspace(workspaceKey);
  const idx = ws.files.findIndex((f) => f.path === path);
  if (idx < 0) {
    return { ok: false, error: `File "${path}" not found.` };
  }
  ws.files.splice(idx, 1);
  ws.version += 1;
  ws.updatedAt = new Date().toISOString();
  return { ok: true, path, version: ws.version };
}
