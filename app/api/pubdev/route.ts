import { NextRequest, NextResponse } from 'next/server';
import { CURATED_PUB_PACKAGES } from '@/lib/flutter-knowledge';
import { lookupPubDevPackage, validateDartPackageSlug } from '@/lib/mcp-protocol';

export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get('name')?.trim();
  const query = req.nextUrl.searchParams.get('q')?.trim();

  if (name) {
    if (!validateDartPackageSlug(name.toLowerCase())) {
      return NextResponse.json(
        { error: 'Invalid Dart package name. Must match ^[a-z][a-z0-9_]*$.' },
        { status: 400 }
      );
    }
    const result = await lookupPubDevPackage(name);
    return NextResponse.json(result);
  }

  if (query) {
    const safeQuery = query.slice(0, 80);
    const localMatches = CURATED_PUB_PACKAGES.filter(
      (p) =>
        p.name.toLowerCase().includes(safeQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(safeQuery.toLowerCase()) ||
        p.summary.toLowerCase().includes(safeQuery.toLowerCase())
    );

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://pub.dev/api/search?q=${encodeURIComponent(safeQuery)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
      clearTimeout(timeout);

      if (res.ok) {
        const searchJson = (await res.json()) as {
          packages?: Array<{ package: string }>;
        };
        const topNames = (searchJson.packages ?? []).slice(0, 6).map((p) => p.package);
        const enriched = await Promise.all(
          topNames.map(async (pkgName) => {
            const detail = await lookupPubDevPackage(pkgName);
            return detail.package;
          })
        );
        return NextResponse.json({
          source: 'pub.dev-live',
          query: safeQuery,
          results: enriched,
          curatedMatches: localMatches,
        });
      }
    } catch {
      // Fallback to curated ecosystem index when external network is restricted
    }

    return NextResponse.json({
      source: 'curated-knowledge',
      query: safeQuery,
      results: localMatches,
      curatedMatches: localMatches,
    });
  }

  return NextResponse.json({
    source: 'curated-knowledge',
    results: CURATED_PUB_PACKAGES,
  });
}
