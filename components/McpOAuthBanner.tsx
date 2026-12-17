'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { authorizeWorkbenchOAuth2, OAuthSessionCredentials } from '@/lib/browser-pkce';

interface McpOAuthBannerProps {
  accessToken: string | null;
  scopes: string[];
  onAuthorized: (creds: OAuthSessionCredentials) => void;
  onRevoke: () => Promise<void> | void;
}

export default function McpOAuthBanner({
  accessToken,
  scopes,
  onAuthorized,
  onRevoke,
}: McpOAuthBannerProps) {
  const [passcodeMode, setPasscodeMode] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/mcp/oauth/setup')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.mode === 'env' || data?.mode === 'claimed' || data?.mode === 'unclaimed') {
          setPasscodeMode(data.mode);
        }
      })
      .catch(() => {
        // Ignore preview fetch failure
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const creds = await authorizeWorkbenchOAuth2({ passcode });
      setPasscode('');
      setPasscodeMode('claimed');
      onAuthorized(creds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth2 authorization failed.');
    } finally {
      setLoading(false);
    }
  };

  if (accessToken) {
    return (
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-2.5 text-xs">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          <div className="min-w-0">
            <span className="font-semibold text-emerald-950">OAuth 2.1 PKCE Session Active</span>
            <span className="ml-2 font-mono text-emerald-800 break-all">
              · Scopes: {scopes.join(' · ')}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(accessToken);
                setCopiedToken(true);
                setTimeout(() => setCopiedToken(false), 1600);
              } catch {
                // Ignore clipboard error
              }
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
          >
            {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedToken ? 'Copied Bearer Token' : 'Copy Bearer Token'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onRevoke()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Revoke Token</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleAuthorize}
      className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-5 lg:flex-row lg:items-center"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          <span>OAuth 2.1 Authentication Required (No-Auth Disabled)</span>
        </div>
        <p className="text-xs leading-relaxed text-amber-900">
          {passcodeMode === 'unclaimed'
            ? 'First-run setup: create a workspace passcode (8+ chars) to protect OAuth 2.1 authorization and obtain a signed Bearer token.'
            : 'Enter your workspace passcode to authorize this workbench session via OAuth 2.1 PKCE (S256).'}
        </p>
        {error && <p className="text-xs font-medium text-red-700">{error}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <label htmlFor="workbench-oauth-passcode" className="sr-only">
          Workspace OAuth Passcode
        </label>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            id="workbench-oauth-passcode"
            type="password"
            required
            minLength={passcodeMode === 'unclaimed' ? 8 : 1}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder={
              passcodeMode === 'unclaimed' ? 'Create 8+ char passcode' : 'Workspace passcode'
            }
            className="w-56 rounded-lg border border-amber-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>
            {loading
              ? 'Authorizing...'
              : passcodeMode === 'unclaimed'
                ? 'Set Passcode & Authorize'
                : 'Authorize OAuth 2.1'}
          </span>
        </button>
      </div>
    </form>
  );
}
