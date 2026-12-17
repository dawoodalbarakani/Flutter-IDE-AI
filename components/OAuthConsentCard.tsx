'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldCheck } from 'lucide-react';

interface OAuthConsentProps {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  state: string;
  resource: string;
}

export default function OAuthConsentCard({
  clientId,
  redirectUri,
  codeChallenge,
  codeChallengeMethod,
  scope,
  state,
  resource,
}: OAuthConsentProps) {
  const [clientName, setClientName] = useState<string | null>(null);
  const [passcodeMode, setPasscodeMode] = useState<'env' | 'claimed' | 'unclaimed'>('claimed');
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authorizedRedirect, setAuthorizedRedirect] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/mcp/oauth/authorize?client_id=${encodeURIComponent(clientId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.passcodeStatus?.mode) {
          setPasscodeMode(data.passcodeStatus.mode);
        }
        if (data?.client?.client_name) {
          setClientName(data.client.client_name);
        }
      })
      .catch(() => {
        // Ignore preview fetch failure
      });
    return () => {
      active = false;
    };
  }, [clientId]);

  const missingParams = !clientId || !redirectUri || !codeChallenge || codeChallengeMethod !== 'S256';

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/mcp/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          scope,
          state,
          resource,
          passcode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error_description || 'Authorization failed.');
      } else if (data?.redirectUrl) {
        setAuthorizedRedirect(data.redirectUrl);
        window.location.assign(data.redirectUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error approving OAuth request.');
    } finally {
      setSubmitting(false);
    }
  };

  const requestedScopes = (scope || 'mcp:tools mcp:resources mcp:ide').split(/\s+/).filter(Boolean);

  return (
    <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-7 shadow-xs">
      <div className="flex items-center gap-2.5 text-sky-800">
        <ShieldCheck className="h-5 w-5" />
        <span className="font-mono text-xs font-semibold uppercase tracking-wide">
          MOMKEN MCP OAuth 2.1 Authorization
        </span>
      </div>

      <h1 className="mt-3 font-display text-xl font-bold text-slate-900">
        Authorize External MCP Client
      </h1>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">
        {clientName ? (
          <>
            <strong>{clientName}</strong> is requesting OAuth 2.1 PKCE access to MOMKEN Flutter
            Intelligence Engine.
          </>
        ) : (
          <>An external AI client is requesting OAuth 2.1 PKCE access to MOMKEN MCP tools.</>
        )}
      </p>

      {missingParams ? (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          Invalid OAuth 2.1 request parameters. Registered <code className="font-mono">client_id</code>,{' '}
          <code className="font-mono">redirect_uri</code>, and{' '}
          <code className="font-mono">code_challenge_method=S256</code> are required.
        </div>
      ) : authorizedRedirect ? (
        <div className="mt-6 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <span>Authorization Code Issued — Redirecting back to client...</span>
          </div>
          <a
            href={authorizedRedirect}
            className="inline-block font-mono text-sky-800 underline break-all"
          >
            Continue to {redirectUri}
          </a>
        </div>
      ) : (
        <form onSubmit={handleApprove} className="mt-6 space-y-5">
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
            <div>
              <span className="font-semibold text-slate-700">Client ID: </span>
              <span className="font-mono text-slate-900 break-all">{clientId}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">Redirect URI: </span>
              <span className="font-mono text-slate-900 break-all">{redirectUri}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">Requested Scopes: </span>
              <span className="font-mono text-sky-800">{requestedScopes.join(' · ')}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="oauth-workspace-passcode"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-700" />
              <span>
                {passcodeMode === 'unclaimed'
                  ? 'First-Run Setup: Create Workspace Passcode (min 8 chars)'
                  : 'Enter Workspace Passcode to Approve'}
              </span>
            </label>
            <input
              id="oauth-workspace-passcode"
              type="password"
              required
              minLength={passcodeMode === 'unclaimed' ? 8 : 1}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={
                passcodeMode === 'unclaimed'
                  ? 'Choose an 8+ character passcode'
                  : 'Workspace passcode'
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              <span>PKCE S256 Enforced</span>
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-50"
            >
              <span>{submitting ? 'Authorizing...' : 'Approve & Issue Token'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
