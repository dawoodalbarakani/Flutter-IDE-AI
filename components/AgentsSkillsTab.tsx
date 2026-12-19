'use client';

import { useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FolderTree,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  BUILTIN_FLUTTER_AGENTS,
  FLUTTER_SKILLS,
  FlutterAgent,
  SKILL_CATEGORIES,
  SkillCategory,
  composeAgentSystemInstruction,
  exportAgentMarkdown,
  filterAgentSkills,
  getActiveSkillsForAgent,
  getBoundMcpTools,
  normalizeCustomAgentInput,
  parseAgentMultiFilePatches,
  runSkillPreflightAudit,
} from '@/lib/flutter-agents';
import { useI18n } from '@/lib/i18n';
import type { WorkspaceFileNode } from '@/lib/workspace-files';

const CUSTOM_AGENTS_STORAGE_KEY = 'momken.flutter.customAgents.v1';

interface AgentsSkillsTabProps {
  workspaceName?: string;
  workspaceFiles?: WorkspaceFileNode[];
  pubspecYaml?: string;
  activeWorkspaceFilePath?: string;
  onSelectMcpTool?: (toolName: string) => void;
  onApplyCodeToWorkspace?: (filePath: string, content: string, sourceLabel: string) => void;
  onApplyMultiFilePatches?: (
    patches: Array<{ path: string; content: string }>,
    sourceLabel: string,
    options?: { navigateToIde?: boolean; simulatorView?: boolean }
  ) => void;
}

type StudioSubView = 'studio' | 'skills';
type RunnerPaneTab = 'runner' | 'spec';

export default function AgentsSkillsTab({
  workspaceName = 'Momken Workspace',
  workspaceFiles = [],
  pubspecYaml = '',
  activeWorkspaceFilePath,
  onSelectMcpTool,
  onApplyCodeToWorkspace,
  onApplyMultiFilePatches,
}: AgentsSkillsTabProps) {
  const { t } = useI18n();
  const [subView, setSubView] = useState<StudioSubView>('studio');
  const [runnerPane, setRunnerPane] = useState<RunnerPaneTab>('runner');

  const [customAgents, setCustomAgents] = useState<FlutterAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(BUILTIN_FLUTTER_AGENTS[0].id);
  const [enabledSkillIdsByAgent, setEnabledSkillIdsByAgent] = useState<Record<string, string[]>>({});

  // Task & Dart buffer state
  const [taskPrompt, setTaskPrompt] = useState<string>(BUILTIN_FLUTTER_AGENTS[0].starterTask);
  const [dartBuffer, setDartBuffer] = useState<string>(BUILTIN_FLUTTER_AGENTS[0].starterCode);

  // Runner API execution state
  const [includeWorkspaceContext, setIncludeWorkspaceContext] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runOutput, setRunOutput] = useState<string | null>(null);
  const [patchAppliedNotice, setPatchAppliedNotice] = useState<string | null>(null);
  const [runMeta, setRunMeta] = useState<{
    model: string;
    activeSkills: string[];
    boundTools: string[];
  } | null>(null);

  // Skill Library filters
  const [skillQuery, setSkillQuery] = useState('');
  const [skillCategory, setSkillCategory] = useState<SkillCategory | 'All'>('All');

  // Custom Agent Builder modal/drawer state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('');
  const [draftStatePref, setDraftStatePref] = useState<'riverpod' | 'bloc' | 'agnostic'>('riverpod');
  const [draftPersona, setDraftPersona] = useState('');
  const [draftSkills, setDraftSkills] = useState<string[]>([
    'clean-architecture-planner',
    'dart3-null-safety-auditor',
  ]);
  const [builderError, setBuilderError] = useState<string | null>(null);

  // Clipboard feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(CUSTOM_AGENTS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as FlutterAgent[];
          if (Array.isArray(parsed)) {
            setCustomAgents(
              parsed.filter((a) => a && typeof a.id === 'string' && typeof a.name === 'string')
            );
          }
        }
      } catch {
        // Ignore invalid localStorage payloads
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const persistCustomAgents = (next: FlutterAgent[]) => {
    setCustomAgents(next);
    try {
      window.localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const allAgents = useMemo(
    () => [...BUILTIN_FLUTTER_AGENTS, ...customAgents],
    [customAgents]
  );

  const activeAgent = useMemo(
    () => allAgents.find((a) => a.id === selectedAgentId) ?? BUILTIN_FLUTTER_AGENTS[0],
    [allAgents, selectedAgentId]
  );

  const activeSkillIds = useMemo(
    () => enabledSkillIdsByAgent[activeAgent.id] ?? activeAgent.defaultSkillIds,
    [activeAgent, enabledSkillIdsByAgent]
  );

  const activeSkills = useMemo(
    () => getActiveSkillsForAgent(activeAgent, activeSkillIds),
    [activeAgent, activeSkillIds]
  );

  const boundMcpTools = useMemo(() => getBoundMcpTools(activeSkills), [activeSkills]);

  const preflight = useMemo(
    () => runSkillPreflightAudit(dartBuffer, activeSkills),
    [dartBuffer, activeSkills]
  );

  const compiledSystemInstruction = useMemo(
    () => composeAgentSystemInstruction(activeAgent, activeSkills),
    [activeAgent, activeSkills]
  );

  const compiledAgentMarkdown = useMemo(
    () => exportAgentMarkdown(activeAgent, activeSkills),
    [activeAgent, activeSkills]
  );

  const filteredSkills = useMemo(
    () => filterAgentSkills(FLUTTER_SKILLS, skillQuery, skillCategory),
    [skillQuery, skillCategory]
  );

  const missingRecommendedSkillIds = useMemo(
    () => preflight.recommendedSkillIds.filter((id) => !activeSkillIds.includes(id)),
    [preflight.recommendedSkillIds, activeSkillIds]
  );

  const activeWorkspaceNode = useMemo(
    () =>
      workspaceFiles.find((f) => f.path === activeWorkspaceFilePath) ??
      workspaceFiles.find((f) => f.path.endsWith('.dart')) ??
      null,
    [workspaceFiles, activeWorkspaceFilePath]
  );

  const parsedPatches = useMemo(
    () => (runOutput ? parseAgentMultiFilePatches(runOutput) : []),
    [runOutput]
  );

  const handleSelectAgent = (agent: FlutterAgent) => {
    setSelectedAgentId(agent.id);
    setTaskPrompt(agent.starterTask);
    setDartBuffer(agent.starterCode);
    setRunError(null);
    setRunOutput(null);
    setPatchAppliedNotice(null);
    setRunMeta(null);
  };

  const handleToggleSkill = (skillId: string) => {
    setEnabledSkillIdsByAgent((prev) => {
      const current = prev[activeAgent.id] ?? activeAgent.defaultSkillIds;
      const exists = current.includes(skillId);
      const next = exists ? current.filter((id) => id !== skillId) : [...current, skillId];
      return { ...prev, [activeAgent.id]: next };
    });
  };

  const handleResetAgentSkills = () => {
    setEnabledSkillIdsByAgent((prev) => {
      const copy = { ...prev };
      delete copy[activeAgent.id];
      return copy;
    });
  };

  const handleAttachRecommended = () => {
    if (missingRecommendedSkillIds.length === 0) return;
    setEnabledSkillIdsByAgent((prev) => {
      const current = prev[activeAgent.id] ?? activeAgent.defaultSkillIds;
      const merged = Array.from(new Set([...current, ...missingRecommendedSkillIds]));
      return { ...prev, [activeAgent.id]: merged };
    });
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadAgentsMd = () => {
    const blob = new Blob([compiledAgentMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeAgent.id}-AGENTS.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAgent = async () => {
    setIsRunning(true);
    setRunError(null);
    setRunOutput(null);
    setPatchAppliedNotice(null);
    try {
      const res = await fetch('/api/agents/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: activeAgent.isCustom ? undefined : activeAgent.id,
          customAgent: activeAgent.isCustom
            ? {
                name: activeAgent.name,
                roleTitle: activeAgent.roleTitle,
                focusSummary: activeAgent.focusSummary,
                statePreference: activeAgent.statePreference,
                personaPrompt: activeAgent.personaPrompt,
                skillIds: activeSkillIds,
              }
            : undefined,
          enabledSkillIds: activeSkillIds,
          task: taskPrompt,
          dartCode: dartBuffer,
          workspaceContext:
            includeWorkspaceContext && workspaceFiles.length > 0
              ? {
                  workspaceName,
                  pubspecYaml,
                  files: workspaceFiles.slice(0, 12).map((f) => ({
                    path: f.path,
                    content: f.content,
                  })),
                }
              : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        outputMarkdown?: string;
        model?: string;
        activeSkillNames?: string[];
        boundMcpTools?: string[];
      };

      if (!res.ok) {
        setRunError(data.error || 'Agent execution failed on server.');
      } else {
        setRunOutput(data.outputMarkdown || 'No agent output returned.');
        setRunMeta({
          model: data.model ?? activeAgent.recommendedModel,
          activeSkills: data.activeSkillNames ?? activeSkills.map((s) => s.name),
          boundTools: data.boundMcpTools ?? boundMcpTools,
        });
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Network error calling /api/agents/run');
    } finally {
      setIsRunning(false);
    }
  };

  const handleCreateCustomAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) {
      setBuilderError('Enter an agent name before saving.');
      return;
    }
    if (draftSkills.length === 0) {
      setBuilderError('Select at least one engineering skill for this agent.');
      return;
    }
    setBuilderError(null);

    const created = normalizeCustomAgentInput({
      name: draftName,
      roleTitle: draftRole || 'Custom Flutter Engineer',
      statePreference: draftStatePref,
      personaPrompt: draftPersona,
      skillIds: draftSkills,
    });

    const next = [...customAgents, created];
    persistCustomAgents(next);
    setSelectedAgentId(created.id);
    setTaskPrompt(created.starterTask);
    setDartBuffer(created.starterCode);
    setBuilderOpen(false);
    setSubView('studio');
    setDraftName('');
    setDraftRole('');
    setDraftPersona('');
    setRunOutput(null);
    setRunError(null);
  };

  const handleDeleteCustomAgent = (agentId: string) => {
    const next = customAgents.filter((a) => a.id !== agentId);
    persistCustomAgents(next);
    if (selectedAgentId === agentId) {
      handleSelectAgent(BUILTIN_FLUTTER_AGENTS[0]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Workspace Switcher */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-sky-800">
            {t.agentsEyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {t.agentsTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            {t.agentsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubView('studio')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subView === 'studio'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.agentsTabStudio} ({allAgents.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('skills')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subView === 'skills'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.agentsTabSkills} ({FLUTTER_SKILLS.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setBuilderOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.agentsNewCustom}</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopyText(compiledAgentMarkdown, 'agents-md')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {copiedKey === 'agents-md' ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span>{copiedKey === 'agents-md' ? t.copiedBtn : t.agentsCopySpec}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAgentsMd}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>{t.agentsExportSpec}</span>
          </button>
        </div>
      </section>

      {/* Custom Agent Builder Drawer */}
      {builderOpen && (
        <section className="rounded-xl border border-sky-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Create Custom Flutter AI Agent
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Saved locally in your browser workspace and bound directly to MOMKEN MCP skills.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              aria-label="Close custom agent builder"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleCreateCustomAgent} className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div>
                <label
                  htmlFor="custom-agent-name"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Agent Name
                </label>
                <input
                  id="custom-agent-name"
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="e.g., Payments Security & Riverpod Reviewer"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="custom-agent-role"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Role Title
                  </label>
                  <input
                    id="custom-agent-role"
                    type="text"
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value)}
                    placeholder="e.g., Fintech Mobile Architect"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-agent-state"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    State Governance
                  </label>
                  <select
                    id="custom-agent-state"
                    value={draftStatePref}
                    onChange={(e) =>
                      setDraftStatePref(e.target.value as 'riverpod' | 'bloc' | 'agnostic')
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="riverpod">Riverpod 2.6+ (@riverpod)</option>
                    <option value="bloc">BLoC 9.x (flutter_bloc)</option>
                    <option value="agnostic">Framework Agnostic</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-agent-persona"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Persona Directive (Optional)
                </label>
                <textarea
                  id="custom-agent-persona"
                  rows={3}
                  value={draftPersona}
                  onChange={(e) => setDraftPersona(e.target.value)}
                  placeholder="Describe engineering priorities, team conventions, or strict rejection rules..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <span className="block text-xs font-semibold text-slate-800">
                  Attach Modular Engineering Skills ({draftSkills.length} selected)
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {FLUTTER_SKILLS.map((skill) => {
                    const checked = draftSkills.includes(skill.id);
                    return (
                      <label
                        key={skill.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                          checked
                            ? 'border-sky-600 bg-sky-50/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraftSkills((prev) =>
                              prev.includes(skill.id)
                                ? prev.filter((id) => id !== skill.id)
                                : [...prev, skill.id]
                            )
                          }
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{skill.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {skill.category} · {skill.rulesCount} rules
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                {builderError ? (
                  <span className="text-xs font-medium text-red-700">{builderError}</span>
                ) : (
                  <span className="text-xs text-slate-500">
                    Binds {getBoundMcpTools(FLUTTER_SKILLS.filter((s) => draftSkills.includes(s.id))).length}{' '}
                    MCP tools automatically
                  </span>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBuilderOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    Save Custom Agent
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* SUB-VIEW 1: AGENT STUDIO */}
      {subView === 'studio' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Agent Roster */}
          <aside className="space-y-3 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-sky-700" />
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    {t.agentsRosterTitle}
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {allAgents.length} ready
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {allAgents.map((agent) => {
                  const isSelected = agent.id === activeAgent.id;
                  const agentSkillCount = (
                    enabledSkillIdsByAgent[agent.id] ?? agent.defaultSkillIds
                  ).length;

                  return (
                    <div
                      key={agent.id}
                      className={`p-4 transition-colors ${
                        isSelected ? 'bg-sky-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectAgent(agent)}
                          className="min-w-0 flex-1 text-start"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`truncate text-sm font-semibold ${
                                isSelected ? 'text-sky-900' : 'text-slate-900'
                              }`}
                            >
                              {agent.name}
                            </span>
                            {agent.isCustom && (
                              <span className="shrink-0 font-mono text-[11px] font-medium text-sky-700">
                                · Custom
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-slate-600">
                            {agent.roleTitle}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                            {agent.focusSummary}
                          </p>
                          <div className="mt-2 font-mono text-[11px] text-slate-500 tabular-nums">
                            {agent.statePreference} · {agentSkillCount} skills · {agent.recommendedModel}
                          </div>
                        </button>

                        {agent.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomAgent(agent.id)}
                            aria-label={`Delete custom agent ${agent.name}`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Column: Active Skill Matrix + Interactive Runner */}
          <div className="min-w-0 space-y-6 lg:col-span-8">
            {/* Active Agent Skill Composition Card */}
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-sky-700" />
                    <h2 className="truncate font-display text-base font-semibold text-slate-900">
                      {activeAgent.name} — {t.agentsAttachedSkills}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Toggle skills live to customize rulepacks, MCP tool permissions, and compiled prompt context.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs text-slate-600 tabular-nums">
                    {activeSkills.length} / {FLUTTER_SKILLS.length} enabled
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAgentSkills}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3 w-3 text-slate-500" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Modular Skill Matrix */}
              <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2">
                {FLUTTER_SKILLS.map((skill) => {
                  const isChecked = activeSkillIds.includes(skill.id);
                  const isRecommended = preflight.recommendedSkillIds.includes(skill.id);
                  return (
                    <label
                      key={skill.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                        isChecked
                          ? 'border-sky-600 bg-sky-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSkill(skill.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-slate-900">
                            {skill.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {skill.category} · {skill.rulesCount} rules
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {skill.summary}
                        </p>
                        {!isChecked && isRecommended && (
                          <div className="mt-1.5 text-[11px] font-medium text-amber-700">
                            Recommended for current Dart buffer
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Live Preflight & Bound MCP Tools Bar */}
              <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 tabular-nums">
                    <span className="font-medium text-slate-900">
                      Preflight AST: {preflight.astNodeCount} nodes · {preflight.findingCount} findings (
                      {preflight.criticalFindings} errors)
                    </span>
                    <span className="text-slate-500">
                      Bound MCP Tools ({boundMcpTools.length}):
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {boundMcpTools.length === 0 ? (
                      <span className="text-xs text-slate-500">No MCP tools bound (select a skill above)</span>
                    ) : (
                      boundMcpTools.map((toolName) => (
                        <button
                          key={toolName}
                          type="button"
                          onClick={() => onSelectMcpTool?.(toolName)}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-800"
                        >
                          {toolName}
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {missingRecommendedSkillIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAttachRecommended}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Attach {missingRecommendedSkillIds.length} Recommended</span>
                  </button>
                )}
              </div>
            </section>

            {/* Interactive Runner + Compiled Prompt Spec */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setRunnerPane('runner')}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      runnerPane === 'runner'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.agentsRunTaskTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRunnerPane('spec')}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      runnerPane === 'spec'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.agentsCompiledSpecTab}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Cpu className="h-3.5 w-3.5 text-sky-700" />
                  <span className="font-mono">{activeAgent.recommendedModel}</span>
                </div>
              </div>

              {runnerPane === 'runner' ? (
                <div className="space-y-4 p-5">
                  <div>
                    <label
                      htmlFor="agent-task-input"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      {t.agentsTaskLabel}
                    </label>
                    <textarea
                      id="agent-task-input"
                      rows={3}
                      value={taskPrompt}
                      onChange={(e) => setTaskPrompt(e.target.value)}
                      placeholder="Ask the active Flutter agent to refactor, audit, write tests, or plan feature layers..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                    />
                  </div>

                  {/* Workspace Multi-File Context Toggle */}
                  {workspaceFiles.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/50 px-3.5 py-2.5 text-xs">
                      <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-900">
                        <input
                          type="checkbox"
                          checked={includeWorkspaceContext}
                          onChange={(e) => setIncludeWorkspaceContext(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                        />
                        <FolderTree className="h-3.5 w-3.5 text-sky-700" />
                        <span>{t.agentsWorkspaceToggle}</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-600 tabular-nums">
                        <span>
                          {workspaceName} · {workspaceFiles.length} files
                        </span>
                        {activeWorkspaceNode && (
                          <button
                            type="button"
                            onClick={() => setDartBuffer(activeWorkspaceNode.content)}
                            className="rounded border border-sky-300 bg-white px-2 py-0.5 font-sans text-[11px] font-medium text-sky-800 hover:bg-sky-50"
                          >
                            Load {activeWorkspaceNode.path.split('/').pop()}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="agent-dart-source"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
                      >
                        <FileCode2 className="h-3.5 w-3.5 text-sky-700" />
                        <span>{t.agentsDartLabel}</span>
                      </label>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {dartBuffer.split('\n').length} lines
                      </span>
                    </div>
                    <textarea
                      id="agent-dart-source"
                      rows={8}
                      value={dartBuffer}
                      onChange={(e) => setDartBuffer(e.target.value)}
                      spellCheck={false}
                      className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-sky-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-slate-500">
                      {preflight.detectedSignals.length > 0
                        ? `Signals: ${preflight.detectedSignals.join(' · ')}`
                        : 'Preflight AST ready · Attach Dart source for automated rule signals.'}
                    </div>
                    <button
                      type="button"
                      onClick={handleRunAgent}
                      disabled={isRunning}
                      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{isRunning ? 'Running Agent...' : `Run ${activeAgent.name}`}</span>
                    </button>
                  </div>

                  {runError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                      <div className="min-w-0">
                        <div className="font-semibold">Agent Execution Error</div>
                        <p className="mt-0.5">{runError}</p>
                      </div>
                    </div>
                  )}

                  {runOutput && (
                    <div className="space-y-4">
                      {/* Multi-File Workspace Patch Plan Extractor */}
                      {parsedPatches.length > 0 && onApplyMultiFilePatches && (
                        <div className="rounded-xl border border-sky-200 bg-white p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div className="flex items-center gap-2">
                              <FolderTree className="h-4 w-4 text-sky-700" />
                              <h3 className="font-display text-sm font-semibold text-slate-900">
                                {t.agentsPatchPlanTitle} ({parsedPatches.length})
                              </h3>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyMultiFilePatches(
                                    parsedPatches.map((p) => ({ path: p.path, content: p.content })),
                                    activeAgent.name,
                                    { navigateToIde: false }
                                  );
                                  setPatchAppliedNotice(
                                    `Applied ${parsedPatches.length} workspace files.`
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-700 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>{t.agentsApplyAllPatches}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplyMultiFilePatches(
                                    parsedPatches.map((p) => ({ path: p.path, content: p.content })),
                                    activeAgent.name,
                                    { navigateToIde: true, simulatorView: true }
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                <span>{t.agentsPreviewSimulator}</span>
                              </button>
                            </div>
                          </div>

                          {patchAppliedNotice && (
                            <div className="mt-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
                              {patchAppliedNotice}
                            </div>
                          )}

                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {parsedPatches.map((patch) => (
                              <div
                                key={patch.path}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-mono font-semibold text-slate-900">
                                    {patch.path}
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                                    {patch.language} · {patch.lineCount} lines
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onApplyMultiFilePatches(
                                      [{ path: patch.path, content: patch.content }],
                                      activeAgent.name,
                                      { navigateToIde: false }
                                    );
                                    setPatchAppliedNotice(`Applied ${patch.path}`);
                                  }}
                                  className="shrink-0 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                                >
                                  {t.agentsApplyWorkspace}
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                          <div className="text-xs font-semibold text-slate-900">
                            Agent Engineering Output ·{' '}
                            <span className="font-mono font-normal text-slate-600">
                              {runMeta?.model} · {runMeta?.activeSkills.length ?? activeSkills.length} skills
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {onApplyCodeToWorkspace && parsedPatches.length === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const dartMatch = runOutput.match(/```(?:dart)?\s*\n([\s\S]*?)```/i);
                                  const codeToApply = dartMatch?.[1]?.trim() || dartBuffer;
                                  const slug = activeAgent.id.replace(/[^a-z0-9_]/gi, '_').toLowerCase();
                                  onApplyCodeToWorkspace(
                                    `lib/features/agent_${slug}/${slug}_output.dart`,
                                    codeToApply,
                                    activeAgent.name
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-800"
                              >
                                <FileCode2 className="h-3 w-3" />
                                <span>{t.agentsApplyWorkspace}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyText(runOutput, 'agent-output')}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {copiedKey === 'agent-output' ? (
                                <Check className="h-3 w-3 text-emerald-700" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedKey === 'agent-output' ? t.copiedBtn : 'Copy Markdown'}</span>
                            </button>
                          </div>
                        </div>
                        <div className="prose prose-sm prose-slate max-w-none prose-pre:bg-slate-950 prose-pre:text-slate-100 prose-code:font-mono">
                          <Markdown>{runOutput}</Markdown>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-slate-950 p-5 text-slate-100">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <span className="font-mono text-xs text-slate-300">
                      Live Compiled Agent System Instruction ({activeSkills.length} skills)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(compiledSystemInstruction, 'sys-spec')}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      {copiedKey === 'sys-spec' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'sys-spec' ? 'Copied' : 'Copy Prompt'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-sky-100">
                    {compiledSystemInstruction}
                  </pre>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: SKILLS LIBRARY */}
      {subView === 'skills' && (
        <section className="space-y-5">
          {/* Search + Category Filter Strip */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="skills-search-input" className="sr-only">
                Search Flutter engineering skills
              </label>
              <input
                id="skills-search-input"
                type="text"
                value={skillQuery}
                onChange={(e) => setSkillQuery(e.target.value)}
                placeholder="Search skills by capability, package rule, or MCP tool (e.g., Riverpod, Isolate, audit_flutter_code)..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pe-3 ps-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {SKILL_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSkillCategory(category)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    skillCategory === category
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          {/* Skills Grid */}
          {filteredSkills.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No engineering skills match &ldquo;{skillQuery}&rdquo; in {skillCategory}.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredSkills.map((skill) => {
                const isAttached = activeSkillIds.includes(skill.id);
                return (
                  <article
                    key={skill.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-sky-800 tabular-nums">
                          {skill.category} · {skill.rulesCount} rules · {skill.mcpToolsUsed.length} MCP tools
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{skill.id}</span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                        {skill.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{skill.summary}</p>

                      <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">Trigger: </span>
                          <span className="text-slate-600">{skill.triggerRule}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">Output Contract: </span>
                          <span className="text-slate-600">{skill.outputContract}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5 text-slate-400" />
                        {skill.mcpToolsUsed.map((toolName) => (
                          <button
                            key={toolName}
                            type="button"
                            onClick={() => onSelectMcpTool?.(toolName)}
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-sky-600 hover:text-sky-800"
                          >
                            {toolName}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleSkill(skill.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isAttached
                            ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isAttached
                          ? `Attached to ${activeAgent.name}`
                          : `Attach to ${activeAgent.name}`}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isAttached) handleToggleSkill(skill.id);
                          setTaskPrompt(skill.sampleTask);
                          setRunnerPane('runner');
                          setSubView('studio');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                      >
                        <Play className="h-3 w-3" />
                        <span>Run Skill Task</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
