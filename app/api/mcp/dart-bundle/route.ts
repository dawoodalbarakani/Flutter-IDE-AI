import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';

const DART_ROOT = path.resolve(process.cwd(), 'dart_mcp_server');

const ALLOWED_FILES = [
  'pubspec.yaml',
  'analysis_options.yaml',
  'bin/momken_flutter_mcp.dart',
  'lib/momken_flutter_mcp.dart',
  'lib/src/protocol/mcp_types.dart',
  'lib/src/protocol/mcp_server.dart',
  'lib/src/ide/ide_realtime_channel.dart',
  'lib/src/project/flutter_project_parser.dart',
  'lib/src/project/pubspec_analyzer.dart',
  'lib/src/project/architecture_compliance_checker.dart',
  'lib/src/generators/architecture_generator.dart',
  'lib/src/linting/dart_realtime_linter.dart',
  'lib/src/debugging/performance_debugger.dart',
  'test/momken_mcp_test.dart',
] as const;

function readSafeDartFile(relPath: string): string | null {
  if (!ALLOWED_FILES.includes(relPath as (typeof ALLOWED_FILES)[number])) {
    return null;
  }
  const resolved = path.resolve(DART_ROOT, relPath);
  if (!resolved.startsWith(DART_ROOT + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return fs.readFileSync(resolved, 'utf8');
}

export async function GET(req: NextRequest) {
  const fileParam = req.nextUrl.searchParams.get('file');

  if (fileParam) {
    const content = readSafeDartFile(fileParam);
    if (content === null) {
      return NextResponse.json({ error: 'Dart package file not found.' }, { status: 404 });
    }
    const baseName = path.basename(fileParam);
    return new NextResponse(content, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${baseName}"`,
      },
    });
  }

  const files = ALLOWED_FILES.map((relPath) => ({
    path: relPath,
    language: relPath.endsWith('.yaml') ? 'yaml' : 'dart',
    content: readSafeDartFile(relPath) ?? '',
  })).filter((f) => f.content.length > 0);

  return NextResponse.json({
    packageName: 'momken_flutter_mcp',
    sdkConstraint: '^3.5.0',
    fileCount: files.length,
    files,
  });
}
