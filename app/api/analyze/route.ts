import { NextRequest, NextResponse } from 'next/server';
import { applyDartQuickFixes, runFullStaticAudit } from '@/lib/flutter-analyzer';
import { runFlutterAiReasoning } from '@/lib/gemini';

interface AnalyzeRequestBody {
  dartCode?: string;
  pubspecYaml?: string;
  mode?: 'static' | 'refactor' | 'tests' | 'production_review';
  targetStateManagement?: 'riverpod' | 'bloc';
}

export async function POST(req: NextRequest) {
  let body: AnalyzeRequestBody;
  try {
    body = (await req.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const dartCode = typeof body.dartCode === 'string' ? body.dartCode : '';
  const pubspecYaml = typeof body.pubspecYaml === 'string' ? body.pubspecYaml : '';
  const mode = body.mode ?? 'static';
  const targetSM = body.targetStateManagement ?? 'riverpod';

  if (!dartCode.trim() && !pubspecYaml.trim()) {
    return NextResponse.json(
      { error: 'Provide Dart source code or pubspec.yaml to analyze.' },
      { status: 400 }
    );
  }

  const boundedDart = dartCode.slice(0, 24000);
  const boundedPubspec = pubspecYaml.slice(0, 12000);

  const staticAudit = runFullStaticAudit(boundedDart, boundedPubspec);
  const quickFixPreview = applyDartQuickFixes(boundedDart);

  if (mode === 'static') {
    return NextResponse.json({
      audit: {
        ...staticAudit,
        quickFixesApplied: quickFixPreview.appliedCount,
      },
      quickFixCode: quickFixPreview.appliedCount > 0 ? quickFixPreview.code : null,
    });
  }

  const smLabel =
    targetSM === 'bloc'
      ? 'flutter_bloc 9.x with Freezed/Equatable states and bloc_concurrency'
      : 'flutter_riverpod 2.6+ with @riverpod AsyncNotifier and ref.onDispose';

  let prompt = '';
  if (mode === 'refactor') {
    prompt = `Perform an expert Flutter architectural refactor on the code below using ${smLabel}.
Fix every static finding (${staticAudit.diagnostics.map((d) => d.title).join('; ') || 'apply best practices'}), enforce Dart 3 sound null safety, const leaf widgets, mounted async guards, and clean data/domain/presentation separation.
Return concise engineering notes (including bilingual Arabic/English key takeaways if helpful) followed by the complete refactored Dart code block.

Dart Source:
\`\`\`dart
${boundedDart}
\`\`\`

pubspec.yaml:
\`\`\`yaml
${boundedPubspec}
\`\`\``;
  } else if (mode === 'tests') {
    prompt = `Write a comprehensive Dart 3 Flutter test suite (unit tests, ${targetSM === 'bloc' ? 'bloc_test' : 'ProviderContainer Riverpod tests'}, and widget tests using mocktail) for the code below. Verify happy paths, error states, and dispose/cancellation behavior.

Dart Source:
\`\`\`dart
${boundedDart}
\`\`\``;
  } else {
    prompt = `Conduct a Production Release Readiness & Performance Audit for this Flutter codebase. Cover 120Hz Impeller frame budgets, memory leaks, isolate JSON offloading, symbol obfuscation, Keychain/Keystore secret hygiene, and pub.dev dependency risks.

Dart Source:
\`\`\`dart
${boundedDart}
\`\`\`

pubspec.yaml:
\`\`\`yaml
${boundedPubspec}
\`\`\``;
  }

  try {
    const aiMarkdown = await runFlutterAiReasoning(prompt);
    return NextResponse.json({
      audit: {
        ...staticAudit,
        quickFixesApplied: quickFixPreview.appliedCount,
      },
      quickFixCode: quickFixPreview.appliedCount > 0 ? quickFixPreview.code : null,
      aiReport: aiMarkdown,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to run Gemini engineering analysis.';
    return NextResponse.json(
      {
        error: message,
        audit: {
          ...staticAudit,
          quickFixesApplied: quickFixPreview.appliedCount,
        },
      },
      { status: 502 }
    );
  }
}
