import { NextRequest, NextResponse } from 'next/server';
import {
  BUILTIN_FLUTTER_AGENTS,
  buildAgentSkillExecutionInput,
  composeAgentSystemInstruction,
  getActiveSkillsForAgent,
  getBoundMcpTools,
  normalizeCustomAgentInput,
  runSkillPreflightAudit,
} from '@/lib/flutter-agents';
import { runAgentWithSkills } from '@/lib/gemini';

interface AgentRunRequestBody {
  agentId?: string;
  customAgent?: {
    name?: string;
    roleTitle?: string;
    focusSummary?: string;
    statePreference?: 'riverpod' | 'bloc' | 'agnostic';
    personaPrompt?: string;
    skillIds?: string[];
  };
  enabledSkillIds?: string[];
  task?: string;
  dartCode?: string;
}

export async function POST(req: NextRequest) {
  let body: AgentRunRequestBody;
  try {
    body = (await req.json()) as AgentRunRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const task = typeof body.task === 'string' ? body.task.trim() : '';
  const dartCode = typeof body.dartCode === 'string' ? body.dartCode : '';

  if (!task && !dartCode.trim()) {
    return NextResponse.json(
      { error: 'Provide an engineering task prompt or Dart source code to run the agent.' },
      { status: 400 }
    );
  }

  const boundedTask = (task || 'Audit and refactor the attached Dart code using your active engineering skills.').slice(
    0,
    4000
  );
  const boundedDart = dartCode.slice(0, 20000);

  const builtIn = BUILTIN_FLUTTER_AGENTS.find((a) => a.id === body.agentId);
  const agent = builtIn
    ? builtIn
    : body.customAgent
      ? normalizeCustomAgentInput({
          name: body.customAgent.name ?? 'Custom Flutter Agent',
          roleTitle: body.customAgent.roleTitle ?? 'Specialized Dart 3 Engineer',
          focusSummary: body.customAgent.focusSummary,
          statePreference: body.customAgent.statePreference,
          personaPrompt: body.customAgent.personaPrompt,
          skillIds: Array.isArray(body.customAgent.skillIds) ? body.customAgent.skillIds : [],
        })
      : BUILTIN_FLUTTER_AGENTS[0];

  const activeSkills = getActiveSkillsForAgent(
    agent,
    Array.isArray(body.enabledSkillIds) ? body.enabledSkillIds : undefined
  );
  const boundMcpTools = getBoundMcpTools(activeSkills);
  const preflight = runSkillPreflightAudit(boundedDart, activeSkills);
  const systemInstruction = composeAgentSystemInstruction(agent, activeSkills);
  const executionInput = buildAgentSkillExecutionInput(
    agent,
    activeSkills,
    boundedTask,
    boundedDart,
    preflight
  );

  try {
    const outputMarkdown = await runAgentWithSkills(executionInput, systemInstruction);
    return NextResponse.json({
      agent: {
        id: agent.id,
        name: agent.name,
        roleTitle: agent.roleTitle,
      },
      model: 'gemini-4-hydrogen',
      activeSkillNames: activeSkills.map((s) => s.name),
      boundMcpTools,
      preflight,
      systemInstruction,
      outputMarkdown,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to execute Flutter AI agent interaction.';
    return NextResponse.json(
      {
        error: message,
        preflight,
        boundMcpTools,
        systemInstruction,
      },
      { status: 502 }
    );
  }
}
