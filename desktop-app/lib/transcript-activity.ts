import type { Entry } from './desktop-state';

export type TranscriptBlock = { kind: 'entry'; entry: Entry } | { kind: 'activity'; entries: Entry[]; active: boolean };

/** Keep progress messages visible, collapsing only the activity between them. */
export function transcriptBlocks(entries: Entry[], busy: boolean): TranscriptBlock[] {
  const blocks: TranscriptBlock[] = [];
  for (const entry of entries) {
    if (entry.kind === 'user' || entry.kind === 'assistant') {
      blocks.push({ kind: 'entry', entry });
      continue;
    }
    const previous = blocks.at(-1);
    if (previous?.kind === 'activity') previous.entries.push(entry);
    else blocks.push({ kind: 'activity', entries: [entry], active: false });
  }
  const latest = blocks.at(-1);
  if (busy && latest?.kind === 'activity') latest.active = true;
  return blocks;
}

export type StepKind = 'read' | 'edit' | 'search' | 'execute' | 'fetch' | 'think' | 'delete' | 'move' | 'other';
/** One step said in words: what was done, and to what. `code` marks a target that is machine text. */
export type Step = { kind: StepKind; verb: string; target: string; code: boolean; path?: string };

const VERBS: [RegExp, string, StepKind][] = [
  [/^(read|reading|notebookread)$/i, 'Read', 'read'],
  [/^(edit|editing|multiedit|notebookedit)$/i, 'Edit', 'edit'],
  [/^(write|writing)$/i, 'Write', 'edit'],
  [/^(run|running|bash|shell|execute)$/i, 'Run', 'execute'],
  [/^(search|searching|matching|grep|glob)$/i, 'Search', 'search'],
  [/^(webfetch|web_fetch|fetch)$/i, 'Fetch', 'fetch'],
  [/^(websearch|web_search)$/i, 'Search the web for', 'fetch'],
  [/^(task|agent)$/i, 'Delegate', 'think'],
  [/^(toolsearch)$/i, 'Find tools', 'search'],
  [/^(skill)$/i, 'Use skill', 'other'],
];
const PLAIN: Record<string, string> = { TodoWrite: 'Update the plan', ExitPlanMode: 'Present the plan', EnterPlanMode: 'Start planning', BashOutput: 'Check a command', KillShell: 'Stop a command', TaskOutput: 'Check a task' };
const KINDS = new Set<string>(['read', 'edit', 'search', 'execute', 'fetch', 'think', 'delete', 'move']);

const clip = (value: string) => value.length > 80 ? `${value.slice(0, 77)}…` : value;
const firstLine = (value: string) => value.trim().split('\n')[0];
const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const fileName = (path: string) => path.split('/').filter(Boolean).at(-1) || path;

export function toolInput(entry: Entry): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(entry.input || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch { return {}; }
}

function guessKind(entry: Entry): StepKind {
  if (entry.toolKind && KINDS.has(entry.toolKind)) return entry.toolKind as StepKind;
  if (Object.hasOwn(PLAIN, entry.title ?? '')) return 'other';
  const title = (entry.title ?? '').toLowerCase();
  return /read/.test(title) ? 'read' : /edit|writ/.test(title) ? 'edit' : /search|match|find|grep/.test(title) ? 'search' : /run|exec|command|bash/.test(title) ? 'execute' : /fetch|web/.test(title) ? 'fetch' : 'other';
}

/** Keep raw arguments out of the readable activity labels. */
export function toolStep(entry: Entry): Step {
  const title = entry.title || 'Tool';
  const input = toolInput(entry);
  const string = (...keys: string[]) => { for (const key of keys) if (typeof input[key] === 'string' && (input[key] as string).trim()) return input[key] as string; return ''; };
  const files = Array.isArray(input.files) ? input.files : [];
  const first = files[0] as { path?: unknown } | undefined;
  const path = string('path', 'file_path', 'notebook_path') || (typeof first?.path === 'string' ? first.path : '');
  const known = VERBS.find(([pattern]) => pattern.test(title));
  if (!known) {
    const tool = /^mcp__(.+?)__(.+)$/.exec(title);
    if (tool) return { kind: 'other', verb: capital(tool[1].replace(/[_-]+/g, ' ')), target: tool[2].replace(/_+/g, ' '), code: false };
    // A title that already names its target keeps its words, with the verb told apart from the rest.
    const kind = guessKind(entry);
    const parts = /^(Read|Edit|Write|Search for|Search|Run|Fetch|Delete|Move) (.+)$/.exec(title);
    if (parts) return { kind, verb: parts[1], target: parts[2], code: kind !== 'fetch', ...(path ? { path } : {}) };
    return kind === 'execute' && string('command') === title ? { kind, verb: 'Run', target: title, code: true } : { kind, verb: (Object.hasOwn(PLAIN, title) ? PLAIN[title] : title), target: '', code: false, ...(path ? { path } : {}) };
  }
  const [, verb, kind] = known;
  // A command's own description says it better than the command does; the command is one click away.
  if (kind === 'execute') {
    const said = string('description');
    const command = string('command', 'cmd');
    return said ? { kind, verb: clip(firstLine(said)), target: '', code: false } : { kind, verb, target: clip(firstLine(command)), code: true };
  }
  const target = kind === 'search' ? string('pattern', 'query') || path
    : kind === 'fetch' ? string('query', 'url').replace(/^https?:\/\/(www\.)?/, '')
    : kind === 'think' ? string('description') : verb === 'Use skill' ? string('skill', 'name') : path || string('pattern');
  if (!target) return { kind, verb, target: '', code: false };
  const isPath = kind === 'read' || kind === 'edit' || target === path;
  const shown = clip(firstLine(isPath ? fileName(target) : target)) + (files.length > 1 ? ` +${files.length - 1} more` : '');
  return { kind, verb, target: shown, code: kind === 'read' || kind === 'edit' || kind === 'search', ...(path ? { path } : {}) };
}

export function toolLabel(entry: Entry): string {
  const title = entry.title || 'Tool';
  const step = toolStep(entry);
  // Only a bare tool name is reworded; a title that already says what happened is left as written.
  if (!VERBS.some(([pattern]) => pattern.test(title))) return Object.hasOwn(PLAIN, title) ? PLAIN[title] : (title.startsWith('mcp__') ? `${step.verb}: ${step.target}` : title);
  return step.target ? `${step.verb} ${step.target}` : step.verb === 'Run' ? title : step.verb;
}

/** Looking around comes in long runs; three or more reads or searches in a row read as one step. */
export type StepRun = { kind: 'one'; entry: Entry } | { kind: 'looked'; entries: Entry[] };
export function stepRuns(entries: Entry[]): StepRun[] {
  const runs: StepRun[] = [];
  let open: Entry[] = [];
  const close = () => { if (open.length >= 3) runs.push({ kind: 'looked', entries: open }); else for (const entry of open) runs.push({ kind: 'one', entry }); open = []; };
  for (const entry of entries) {
    const kind = toolStep(entry).kind;
    if ((kind === 'read' || kind === 'search') && entry.status === 'completed') open.push(entry);
    else { close(); runs.push({ kind: 'one', entry }); }
  }
  close();
  return runs;
}
