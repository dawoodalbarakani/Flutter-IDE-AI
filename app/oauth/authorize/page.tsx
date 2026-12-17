import Link from 'next/link';
import OAuthConsentCard from '@/components/OAuthConsentCard';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? '';
  return val ?? '';
}

export default async function OAuthAuthorizePage({ searchParams }: PageProps) {
  const params = await searchParams;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-14 sm:px-6">
      <div className="mx-auto mb-6 max-w-lg text-center">
        <Link
          href="/"
          className="font-display text-base font-bold tracking-tight text-slate-900 hover:text-sky-800"
        >
          MOMKEN Flutter Intelligence Engine
        </Link>
      </div>
      <OAuthConsentCard
        clientId={readParam(params.client_id)}
        redirectUri={readParam(params.redirect_uri)}
        codeChallenge={readParam(params.code_challenge)}
        codeChallengeMethod={readParam(params.code_challenge_method) || 'S256'}
        scope={readParam(params.scope) || 'mcp:tools mcp:resources mcp:ide'}
        state={readParam(params.state)}
        resource={readParam(params.resource)}
      />
    </main>
  );
}
