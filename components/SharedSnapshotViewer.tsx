'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  FileCode2,
  FolderTree,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  getSharedProjectSnapshot,
  type SharedProjectSnapshot,
} from '@/lib/cloud-workspaces';

export default function SharedSnapshotViewer({ snapshotId }: { snapshotId: string }) {
  const [snapshot, setSnapshot] = useState<SharedProjectSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePath, setActivePath] = useState<string>('__report__');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    getSharedProjectSnapshot(snapshotId)
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        if (data && data.files.length > 0) {
          setActivePath(data.files[0].path);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [snapshotId]);

  const activeFile = snapshot?.files.find((f) => f.path === activePath) ?? null;
  const activeContent =
    activePath === 'pubspec.yaml'
      ? snapshot?.pubspecYaml ?? ''
      : activeFile?.content ?? '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        activePath === '__report__' ? snapshot?.summaryMarkdown ?? '' : activeContent
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-sky-700" />
          <span>Loading shared Flutter snapshot...</span>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-600" />
          <h1 className="font-display text-lg font-bold text-slate-900">
            Snapshot Not Found
          </h1>
          <p className="text-xs leading-relaxed text-slate-600">
            This read-only project snapshot link may have expired, been deleted by the owner, or
            contain an invalid ID.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Open MOMKEN Workbench</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Workbench</span>
            </Link>
            <div>
              <h1 className="font-display text-base font-bold text-slate-900">
                {snapshot.workspaceName}
              </h1>
              <p className="text-[11px] text-slate-500">
                Read-only team review snapshot · {snapshot.fileCount} files ·{' '}
                {snapshot.targetStateManagement === 'bloc' ? 'BLoC' : 'Riverpod'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Score {snapshot.overallScore}/100</span>
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-slate-700">
              {snapshot.dartErrors}E · {snapshot.dartWarnings}W
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1200px] gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        <aside className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <FolderTree className="h-3.5 w-3.5 text-sky-700" />
            <span>Snapshot Files</span>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActivePath('__report__')}
              className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                activePath === '__report__'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              CI Quality Report (.md)
            </button>
            <button
              type="button"
              onClick={() => setActivePath('pubspec.yaml')}
              className={`w-full rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                activePath === 'pubspec.yaml'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              pubspec.yaml
            </button>
            {snapshot.files.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => setActivePath(file.path)}
                className={`flex w-full items-center gap-1.5 truncate rounded-lg px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                  activePath === file.path
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
                title={file.path}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{file.path}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-9">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="truncate font-mono text-xs font-semibold text-slate-800">
              {activePath === '__report__' ? 'CI Quality & Architecture Report' : activePath}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          {activePath === '__report__' ? (
            <div className="prose prose-sm max-w-none p-5 text-slate-800">
              <Markdown>{snapshot.summaryMarkdown}</Markdown>
            </div>
          ) : (
            <pre className="max-h-[65vh] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              <code>{activeContent}</code>
            </pre>
          )}
        </section>
      </main>
    </div>
  );
}
