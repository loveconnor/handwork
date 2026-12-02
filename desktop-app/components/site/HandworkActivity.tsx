"use client";

import { useState } from 'react';
import { HoverTooltip } from "@/components/ui/tooltip";
import { ArrowRightLeft, Brain, ChevronDown, CircleAlert, Copy, FileText, FolderSearch, Globe, LoaderCircle, PencilLine, Search, SquareTerminal, Trash2, Wrench, Check } from 'honestui/icons';
import type { Entry } from '@/lib/desktop-state';
import { lineDiff } from '@/lib/line-diff';
import { stepRuns, toolInput, toolLabel, toolStep, type StepKind } from '@/lib/transcript-activity';
import { ChangeCounts } from './HandworkChanges';
import { Stitches } from './HandworkStitches';

const KIND_ICONS: Record<StepKind, typeof FileText> = { read: FileText, edit: PencilLine, delete: Trash2, move: ArrowRightLeft, search: Search, execute: SquareTerminal, think: Brain, fetch: Globe, other: Wrench };
const isDone = (entry: Entry) => entry.status === 'completed' || entry.status === 'failed';
const stateOf = (entry: Entry) => entry.status === 'failed' ? 'failed' : isDone(entry) ? 'done' : 'running';
const counted = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const compact = (value: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** What a step was given, without the JSON around it: the command itself, or one line per argument. */
function given(entry: Entry): string {
  const input = toolInput(entry);
  if (typeof input.command === 'string') return input.command;
  const lines = Object.entries(input).map(([key, value]) => `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  return lines.length ? lines.join('\n') : entry.input && entry.input !== '{}' ? entry.input : '';
}

function Printed({ caption, text }: { caption: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="handwork-activity-printed">
    <div className="handwork-activity-caption"><span>{caption}</span>
      <button type="button" aria-label={copied ? 'Copied' : `Copy ${caption.toLowerCase()}`} onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1400); }).catch(() => {})}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}</button>
    </div>
    <pre tabIndex={0}>{text}</pre>
  </div>;
}

function ActivityRow({ entry }: { entry: Entry }) {
  const step = toolStep(entry);
  const state = stateOf(entry);
  const Icon = state === 'failed' ? CircleAlert : state === 'running' ? LoaderCircle : KIND_ICONS[step.kind];
  const changes = (entry.diffs ?? []).map(diff => ({ path: diff.path, ...lineDiff(diff.oldText, diff.newText) }));
  const input = given(entry);
  const hasDetail = !!(input || entry.text || changes.length);
  const head = <>
    <span className="handwork-activity-node"><Icon className="handwork-activity-icon" aria-hidden strokeWidth={1.75} /></span>
    <span className="handwork-activity-label" title={step.path ?? toolLabel(entry)}><span>{step.verb}</span>{step.target && <> <b data-code={step.code || undefined}>{step.target}</b></>}</span>
    {changes.length > 0 && <ChangeCounts added={changes.reduce((sum, change) => sum + change.add, 0)} removed={changes.reduce((sum, change) => sum + change.del, 0)} />}
    {state !== 'done' && <span className="handwork-activity-state">{state === 'failed' ? 'Failed' : 'Running'}</span>}
    {hasDetail && <ChevronDown className="handwork-activity-chevron" aria-hidden strokeWidth={1.75} />}
  </>;
  if (!hasDetail) return <li className="handwork-activity-row" data-state={state}><div className="handwork-activity-head">{head}</div></li>;
  return <li className="handwork-activity-row" data-state={state}>
    <details>
      <summary className="handwork-activity-head">{head}</summary>
      <div className="handwork-activity-detail">
        {changes.length > 1 && <ul className="handwork-activity-files">{changes.map(change => <li key={change.path}>
          <HoverTooltip content={change.path}><span>{change.path.split('/').at(-1)}</span></HoverTooltip><ChangeCounts added={change.add} removed={change.del} />
        </li>)}</ul>}
        {input && <Printed caption={step.kind === 'execute' ? 'Command' : 'Given'} text={input} />}
        {entry.text && <Printed caption="Came back" text={entry.text} />}
      </div>
    </details>
  </li>;
}

/** A run of looking around, told as one step with what was looked at beneath it. */
function LookedRow({ entries }: { entries: Entry[] }) {
  const steps = entries.map(toolStep);
  const files = new Set(steps.filter(step => step.kind === 'read').map(step => step.path ?? step.target)).size;
  const searches = steps.filter(step => step.kind === 'search').length;
  const what = [files && counted(files, 'file'), searches && counted(searches, 'search', 'searches')].filter(Boolean).join(', ');
  return <li className="handwork-activity-row" data-state="done">
    <details>
      <summary className="handwork-activity-head">
        <span className="handwork-activity-node"><FolderSearch className="handwork-activity-icon" aria-hidden strokeWidth={1.75} /></span>
        <span className="handwork-activity-label"><span>Looked through</span> <b>{what}</b></span>
        <ChevronDown className="handwork-activity-chevron" aria-hidden strokeWidth={1.75} />
      </summary>
      <ol className="handwork-activity-list handwork-activity-sublist">{entries.map(entry => <ActivityRow key={entry.id} entry={entry} />)}</ol>
    </details>
  </li>;
}

const MAX_STITCHES = 40;

function Turn({ prompt, tools, open }: { prompt?: Entry; tools: Entry[]; open: boolean }) {
  const failed = tools.filter(entry => entry.status === 'failed').length;
  const running = tools.some(entry => !isDone(entry));
  const text = prompt?.text.trim() || (prompt?.attachments?.length ? 'Attached files' : 'Message');
  return <section className="handwork-activity-turn" aria-label={prompt ? `Activity for: ${text.slice(0, 80)}` : 'Activity'}>
    <details open={open}>
      <summary className="handwork-activity-ask">
        <span className="handwork-activity-prompt" role="heading" aria-level={3}>{prompt ? text : 'Before the first message'}</span>
        <span className="handwork-activity-tally">
          <span className="handwork-activity-sewn" aria-hidden>{tools.slice(-MAX_STITCHES).map(entry => <i key={entry.id} data-state={stateOf(entry)} data-kind={toolStep(entry).kind} />)}</span>
          <span>{running ? 'Working' : counted(tools.length, 'step')}{failed > 0 && <em> · {failed} failed</em>}</span>
        </span>
        <ChevronDown className="handwork-activity-chevron" aria-hidden strokeWidth={1.75} />
      </summary>
      <ol className="handwork-activity-list">{stepRuns(tools).map(run => run.kind === 'one' ? <ActivityRow key={run.entry.id} entry={run.entry} /> : <LookedRow key={run.entries[0].id} entries={run.entries} />)}</ol>
    </details>
  </section>;
}

export default function HandworkActivity({ entries, workspaceName, used, capacity }: {
  entries: Entry[]; workspaceName: string; used?: number; capacity?: number;
}) {
  const turns: { prompt?: Entry; tools: Entry[] }[] = [];
  for (const entry of entries) {
    if (entry.kind === 'user') turns.push({ prompt: entry, tools: [] });
    else if (entry.kind === 'tool') {
      if (!turns.length) turns.push({ tools: [] });
      turns[turns.length - 1].tools.push(entry);
    }
  }
  const shown = turns.filter(turn => turn.tools.length);
  const tools = entries.filter(entry => entry.kind === 'tool');
  const failed = tools.filter(entry => entry.status === 'failed').length;
  const running = tools.filter(entry => !isDone(entry)).length;
  const edited = new Set(tools.flatMap(entry => {
    if (entry.status === 'failed') return [];
    const step = toolStep(entry);
    return entry.diffs?.length ? entry.diffs.map(diff => diff.path) : step.kind === 'edit' && step.path ? [step.path] : [];
  })).size;
  const share = used !== undefined && capacity ? used / capacity : undefined;

  return <div className="handwork-activity">
    <div className="handwork-activity-summary">
      <dl className="handwork-activity-stats">
        <div><dt>{tools.length === 1 ? 'Step' : 'Steps'}</dt><dd>{tools.length}</dd></div>
        <div><dt>{edited === 1 ? 'File edited' : 'Files edited'}</dt><dd>{edited}</dd></div>
        <div data-tone={failed ? 'failed' : undefined}><dt>Failed</dt><dd>{failed}</dd></div>
        {running > 0 && <div data-tone="running"><dt>Running</dt><dd>{running}</dd></div>}
      </dl>
      {used !== undefined && <div className="handwork-activity-context">
        <div className="handwork-activity-context-line">
          <span className="handwork-activity-context-label">Context{workspaceName ? ` in ${workspaceName}` : ''}</span>
          <span className="handwork-activity-context-tokens">{capacity ? <>{compact(used)}<span> of {compact(capacity)}</span></> : `${used.toLocaleString()} tokens`}</span>
        </div>
        {share !== undefined && <Stitches value={share} label="Context used" tone={share > 0.85 ? 'warn' : undefined} />}
      </div>}
    </div>
    {/* The latest turn is the one being watched, so it comes first and stands open. */}
    {shown.map((turn, index) => <Turn key={turn.prompt?.id ?? `turn-${index}`} {...turn} open={index === shown.length - 1} />).reverse()}
  </div>;
}
