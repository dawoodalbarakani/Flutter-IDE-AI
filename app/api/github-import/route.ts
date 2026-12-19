import { NextRequest, NextResponse } from 'next/server';
import {
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  normalizeFlutterFilePath,
  pathToFileDocId,
  type WorkspaceFileNode,
} from '@/lib/workspace-files';

const MAX_IMPORT_FILES = 35;
const MAX_BLOB_BYTES = 128 * 1024;
const GITHUB_SLUG_RE = /^[A-Za-z0-9_.-]+$/;

interface GithubTreeEntry {
  path: string;
  type: string;
  size?: number;
}

function parseGithubRepoSpec(rawInput: string, overrideBranch?: string): {
  owner: string;
  repo: string;
  branch?: string;
} | null {
  const trimmed = rawInput.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!trimmed) return null;

  let owner = '';
  let repo = '';
  let branch = overrideBranch?.trim() || undefined;

  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return null;
    }
    if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') {
      return null;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    owner = parts[0];
    repo = parts[1];
    if (!branch && parts[2] === 'tree' && parts[3]) {
      branch = parts[3];
    }
  } else {
    const clean = trimmed.replace(/^github\.com\//i, '');
    const [repoPart, atBranch] = clean.split('@');
    const parts = repoPart.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    owner = parts[0];
    repo = parts[1];
    if (!branch && atBranch) branch = atBranch;
  }

  if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(repo)) {
    return null;
  }
  if (branch && !/^[A-Za-z0-9_./\-]+$/.test(branch)) {
    return null;
  }
  return { owner, repo, branch };
}

export async function POST(req: NextRequest) {
  let body: { repoUrl?: string; branch?: string };
  try {
    body = (await req.json()) as { repoUrl?: string; branch?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = parseGithubRepoSpec(String(body.repoUrl ?? ''), body.branch);
  if (!parsed) {
    return NextResponse.json(
      {
        error:
          'Enter a valid public GitHub repository URL or owner/repo slug (e.g., https://github.com/flutter/samples or owner/my_flutter_app).',
      },
      { status: 400 }
    );
  }

  const { owner, repo } = parsed;
  const ghHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'MOMKEN-Flutter-Intelligence-Engine',
  };

  try {
    let targetBranch = parsed.branch;
    let repoName = repo;

    if (!targetBranch) {
      const repoRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        { headers: ghHeaders }
      );
      if (!repoRes.ok) {
        const msg =
          repoRes.status === 404
            ? `Repository "${owner}/${repo}" was not found or is private.`
            : `GitHub API returned HTTP ${repoRes.status}.`;
        return NextResponse.json({ error: msg }, { status: repoRes.status === 404 ? 404 : 502 });
      }
      const repoJson = (await repoRes.json()) as { default_branch?: string; name?: string };
      targetBranch = repoJson.default_branch || 'main';
      if (repoJson.name) repoName = repoJson.name;
    }

    const treeRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
      { headers: ghHeaders }
    );
    if (!treeRes.ok) {
      return NextResponse.json(
        { error: `Failed to fetch repository file tree for branch "${targetBranch}" (HTTP ${treeRes.status}).` },
        { status: 502 }
      );
    }

    const treeJson = (await treeRes.json()) as { tree?: GithubTreeEntry[] };
    const entries = Array.isArray(treeJson.tree) ? treeJson.tree : [];

    // Prefer root pubspec.yaml or shallowest Flutter package root if mono-repo
    const pubspecEntries = entries
      .filter((e) => e.type === 'blob' && /(^|\/)pubspec\.yaml$/i.test(e.path))
      .sort((a, b) => a.path.split('/').length - b.path.split('/').length);

    let packagePrefix = '';
    if (pubspecEntries.length > 0 && pubspecEntries[0].path !== 'pubspec.yaml') {
      packagePrefix = pubspecEntries[0].path.replace(/pubspec\.yaml$/i, '');
    }

    const candidateBlobs = entries.filter((e) => {
      if (e.type !== 'blob') return false;
      if (packagePrefix && !e.path.startsWith(packagePrefix)) return false;
      const rel = normalizeFlutterFilePath(
        packagePrefix ? e.path.slice(packagePrefix.length) : e.path
      );
      if (!isSafeFlutterFilePath(rel)) return false;
      if (/\.(g|freezed|gr|mocks)\.dart$/i.test(rel)) return false;
      if (typeof e.size === 'number' && e.size > MAX_BLOB_BYTES) return false;
      return (
        rel === 'pubspec.yaml' ||
        rel === 'analysis_options.yaml' ||
        rel === 'README.md' ||
        rel.startsWith('lib/') ||
        rel.startsWith('test/')
      );
    });

    // Prioritize pubspec.yaml + main.dart + lib/ files + test/ files
    const sortedBlobs = candidateBlobs
      .sort((a, b) => {
        const ra = a.path.endsWith('pubspec.yaml')
          ? 0
          : a.path.includes('/main.dart')
            ? 1
            : a.path.includes('lib/')
              ? 2
              : 3;
        const rb = b.path.endsWith('pubspec.yaml')
          ? 0
          : b.path.includes('/main.dart')
            ? 1
            : b.path.includes('lib/')
              ? 2
              : 3;
        return ra - rb || a.path.localeCompare(b.path);
      })
      .slice(0, MAX_IMPORT_FILES);

    if (sortedBlobs.length === 0) {
      return NextResponse.json(
        { error: `No Flutter source files (.dart or pubspec.yaml) found in "${owner}/${repo}".` },
        { status: 404 }
      );
    }

    let pubspecYaml = '';
    const files: WorkspaceFileNode[] = [];
    let skippedCount = Math.max(0, candidateBlobs.length - sortedBlobs.length);

    // Fetch raw files safely from raw.githubusercontent.com in small concurrent chunks
    for (let idx = 0; idx < sortedBlobs.length; idx += 6) {
      const batch = sortedBlobs.slice(idx, idx + 6);
      const fetched = await Promise.all(
        batch.map(async (blob) => {
          const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(targetBranch)}/${blob.path
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`;
          try {
            const res = await fetch(rawUrl, { headers: { 'User-Agent': 'MOMKEN-Flutter-Intelligence-Engine' } });
            if (!res.ok) return null;
            const content = await res.text();
            if (new TextEncoder().encode(content).byteLength > MAX_BLOB_BYTES) return null;
            const rel = normalizeFlutterFilePath(
              packagePrefix ? blob.path.slice(packagePrefix.length) : blob.path
            );
            return { rel, content };
          } catch {
            return null;
          }
        })
      );

      for (const item of fetched) {
        if (!item) {
          skippedCount += 1;
          continue;
        }
        if (item.rel.toLowerCase() === 'pubspec.yaml') {
          pubspecYaml = item.content;
        } else {
          files.push({
            id: pathToFileDocId(item.rel),
            path: item.rel,
            content: item.content,
            language: inferLanguageFromPath(item.rel),
          });
        }
      }
    }

    files.sort((a, b) => a.path.localeCompare(b.path));
    const targetStateManagement: 'riverpod' | 'bloc' =
      /flutter_bloc/.test(pubspecYaml) && !/flutter_riverpod/.test(pubspecYaml)
        ? 'bloc'
        : 'riverpod';

    return NextResponse.json({
      repoFullName: `${owner}/${repo}`,
      branch: targetBranch,
      workspaceName: packagePrefix
        ? `${repoName}/${packagePrefix.replace(/\/$/, '')}`
        : `${owner}/${repoName}`,
      pubspecYaml: pubspecYaml || undefined,
      targetStateManagement,
      files,
      skippedCount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Network error importing GitHub repository.' },
      { status: 502 }
    );
  }
}
