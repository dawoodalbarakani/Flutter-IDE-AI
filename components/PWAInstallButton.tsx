'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'inline';
  onOpenConnectModal?: () => void;
}

export default function PWAInstallButton({
  variant = 'header',
  onOpenConnectModal,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Suppress install prompt when already running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install MOMKEN App on Device"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:border-sky-300 hover:bg-sky-100 sm:gap-1.5 sm:px-3 sm:py-2"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
        >
          <Smartphone className="h-4 w-4" />
          <span>{isInstallable ? 'Install App on Device' : 'Add to Mobile Home Screen'}</span>
        </button>
      )}

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-white">
                  <Smartphone className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-sm font-bold text-slate-900"
                  >
                    Install MOMKEN on Your Device
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Run as a standalone mobile app alongside ChatGPT
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs text-slate-700">
              {isIOS ? (
                <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                  <div className="font-semibold text-sky-950">iPhone &amp; iPad (Safari):</div>
                  <ol className="space-y-2 text-slate-700">
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[10px] font-bold text-white">
                        1
                      </span>
                      <span>
                        Tap the <Share className="mx-0.5 inline h-3.5 w-3.5 text-sky-700" />{' '}
                        <strong>Share</strong> button in Safari&apos;s toolbar.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[10px] font-bold text-white">
                        2
                      </span>
                      <span>
                        Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[10px] font-bold text-white">
                        3
                      </span>
                      <span>
                        Tap <strong>Add</strong> — MOMKEN launches full-screen like a native Flutter IDE.
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="font-semibold text-slate-900">Android (Chrome) &amp; Desktop:</div>
                  <ol className="space-y-2 text-slate-700">
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-white">
                        1
                      </span>
                      <span>
                        Open MOMKEN directly in a browser tab (not inside an embedded preview frame).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-white">
                        2
                      </span>
                      <span>
                        Tap Chrome menu (<strong>⋮</strong>) → <strong>&ldquo;Install app&rdquo;</strong> or{' '}
                        <strong>&ldquo;Add to Home screen&rdquo;</strong>.
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Works With ChatGPT Free Plan on Mobile</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-emerald-900">
                  Connect MOMKEN&apos;s OAuth 2.1 MCP Server to your ChatGPT account once on the web or
                  connector settings—then chat from the <strong>ChatGPT iOS/Android app</strong> on the
                  free tier while MOMKEN compiles, tests, and previews Flutter code remotely.
                </p>
                {onOpenConnectModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setGuideOpen(false);
                      onOpenConnectModal();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open ChatGPT Mobile MCP Setup</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Offline PWA Cache Ready
                </span>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="font-semibold text-slate-700 hover:text-slate-900"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
