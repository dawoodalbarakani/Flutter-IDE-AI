import { NextRequest, NextResponse } from 'next/server';
import { executeRemoteFlutterTest } from '@/lib/remote-flutter-testing';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const dartCode = typeof body.dartCode === 'string' ? body.dartCode : '';
    const testCode = typeof body.testCode === 'string' ? body.testCode : undefined;
    const suitePreset =
      body.suitePreset === 'checkout' ||
      body.suitePreset === 'riverpod_notifier' ||
      body.suitePreset === 'bloc_auth' ||
      body.suitePreset === 'custom'
        ? body.suitePreset
        : 'checkout';
    const targetPlatform =
      body.targetPlatform === 'android' || body.targetPlatform === 'web'
        ? body.targetPlatform
        : 'ios';

    if (!dartCode.trim()) {
      return NextResponse.json(
        { error: 'dartCode is required to execute remote tests.' },
        { status: 400 }
      );
    }

    const result = executeRemoteFlutterTest(dartCode, testCode, {
      suitePreset,
      targetPlatform,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Remote test runner failure',
      },
      { status: 500 }
    );
  }
}
