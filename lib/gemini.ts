import { GoogleGenAI } from '@google/genai';

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const FLUTTER_ENGINEER_SYSTEM_INSTRUCTION = `You are MOMKEN Flutter Intelligence Engine, a Staff-level Flutter & Dart 3 Software Architect operating behind an MCP Server.
Your standards are non-negotiable:
1. Dart 3 Sound Null Safety: Zero bang operators (!), zero untyped dynamic leaks, prefer sealed classes, pattern matching, and records.
2. State Management Mastery: Riverpod 2.6+ (@riverpod / AsyncNotifier / ref.onDispose / ref.read in callbacks) and BLoC 9.x (flutter_bloc + bloc_concurrency + Freezed/Equatable).
3. Clean Scalable Architecture: Feature-first layering (data / domain / presentation), repository interfaces, immutable entities, and zero BuildContext leaks into business logic.
4. 120Hz Performance: const constructors on leaf widgets, ListView.builder / Slivers instead of shrinkWrap: true, Isolate.run for payloads > 50KB, mounted guards after every await, and proper dispose/cancel lifecycles.
5. Production Readiness: flutter_secure_storage for secrets, --obfuscate --split-debug-info, strict analysis_options.yaml (very_good_analysis), and Patrol/bloc_test coverage.
Be concise, concrete, and provide compilable Dart 3 code.`;

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const record = interaction as {
    output_text?: unknown;
    outputs?: Array<{ type?: string; text?: unknown }>;
  };
  if (typeof record.output_text === 'string' && record.output_text.trim().length > 0) {
    return record.output_text;
  }
  if (Array.isArray(record.outputs)) {
    const parts = record.outputs
      .filter((o) => o && typeof o.text === 'string')
      .map((o) => o.text as string);
    if (parts.length > 0) return parts.join('\n\n');
  }
  return '';
}

export async function runAgentWithSkills(
  input: string,
  systemInstruction: string
): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input,
    system_instruction: systemInstruction,
    store: false,
  });

  return extractInteractionText(interaction);
}

export async function runFlutterAiReasoning(prompt: string): Promise<string> {
  return runAgentWithSkills(prompt, FLUTTER_ENGINEER_SYSTEM_INSTRUCTION);
}
