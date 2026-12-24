"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Choice, Row } from './SettingsControls';
import { Segments } from './HandworkAppearance';
import type { Connection, ConnectionInput, DesktopAPI, ScheduledTask, ScheduledTaskInput, TaskSchedule, UsageSummary, UsageTotals, Worktree } from '@/lib/desktop-api';
import { KEY_COMMANDS, bindingOf, chordOf, chordProblem } from '@/lib/keybindings';
import { modelDisplayName } from '@/lib/model-presentation';
import { projectName } from '@/lib/project-name';
import { isMac, shortcutLabel } from '@/lib/saved-prompts';
import { errorText } from '@/lib/use-git-repository';
import { useLoad } from '@/lib/use-load';

function useTask(onDone?: () => void) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const run = async (task: () => Promise<unknown>) => { setBusy(true); setError(''); try { await task(); onDone?.(); return true; } catch (cause) { setError(errorText(cause)); return false; } finally { setBusy(false); } };
  return { busy, error, run };
}

/* ---------------------------------------------------------------- Shortcuts */

export function ShortcutSettings({ value, disabled, onChange, onShowAll }: { value: Record<string, string>; disabled: boolean; onChange: (value: Record<string, string>) => void; onShowAll?: () => void }) {
  const [recording, setRecording] = useState('');
  const [problem, setProblem] = useState('');
  const latest = useRef({ value, onChange }); latest.current = { value, onChange };
  const set = (id: string, keys?: string) => { const next = { ...latest.current.value }; if (keys === undefined) delete next[id]; else next[id] = keys; latest.current.onChange(next); };
  useEffect(() => {
    if (!recording) return;
    // Caught before every other handler, so the keys being recorded don't also run something.
    const record = (event: KeyboardEvent) => {
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.key === 'Escape') { setRecording(''); setProblem(''); return; }
      const chord = chordOf(event, isMac);
      if (!chord) return;
      const issue = chordProblem(chord, recording, latest.current.value);
      setProblem(issue && `${shortcutLabel(chord)}: ${issue}`);
      if (issue) return;
      const command = KEY_COMMANDS.find(item => item.id === recording)!;
      set(recording, chord === bindingOf(command) ? undefined : chord); setRecording('');
    };
    const stop = () => { setRecording(''); setProblem(''); };
    window.addEventListener('keydown', record, true); window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', record, true); window.removeEventListener('blur', stop); };
  }, [recording]);
  const groups = [...new Set(KEY_COMMANDS.map(command => command.group))];
  return <>
    <p className="handwork-settings-note">Click a shortcut, then press the new keys. Escape leaves it as it was.</p>
    {groups.map(group => <div key={group}><h3>{group}</h3>{KEY_COMMANDS.filter(command => command.group === group).map(command => {
      const keys = bindingOf(command, value), changed = Object.hasOwn(value, command.id);
      return <Row key={command.id} title={command.label} detail={recording === command.id && problem ? <span role="alert" className="handwork-key-problem">{problem}</span> : command.detail}>
        {changed && <Button variant="ghost" size="sm" disabled={disabled} onClick={() => set(command.id)}>Reset</Button>}
        {keys && !changed && recording === command.id && <Button variant="ghost" size="sm" onClick={() => { set(command.id, ''); setRecording(''); setProblem(''); }}>Turn off</Button>}
        <Button className="handwork-key-record" variant="outline" size="sm" data-recording={recording === command.id || undefined} disabled={disabled} aria-label={`${command.label}: ${keys ? shortcutLabel(keys) : 'off'}. Change`} onClick={() => { setProblem(''); setRecording(recording === command.id ? '' : command.id); }}>{recording === command.id ? 'Press keys…' : keys ? shortcutLabel(keys) : 'Off'}</Button>
      </Row>;
    })}</div>)}
    <div className="handwork-settings-buttons">{Object.keys(value).length > 0 && <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onChange({})}>Reset all</Button>}{onShowAll && <Button variant="outline" size="sm" onClick={onShowAll}>View every shortcut</Button>}</div>
  </>;
}

/* -------------------------------------------------------------- Connections */

const lines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
/** "NAME=value" or "Name: value" lines; a name alone keeps the value already saved. */
function parsePairs(text: string, separator: '=' | ':') {
  return lines(text).map(line => { const at = line.indexOf(separator); return at < 0 ? { name: line, value: null } : { name: line.slice(0, at).trim(), value: line.slice(at + 1).trim() }; });
}
/** Splits a command as a shell would, for the common cases: words, and quotes around spaces. */
const parseArgs = (text: string) => [...text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(match => match[1] ?? match[2] ?? match[3]);

function ConnectionForm({ api, editing, onDone }: { api: DesktopAPI; editing?: Connection; onDone: () => void }) {
  const [type, setType] = useState<ConnectionInput['type']>(editing?.type ?? 'stdio');
  const [name, setName] = useState(editing?.name ?? '');
  const [target, setTarget] = useState(editing ? editing.type === 'stdio' ? [editing.command, ...editing.args].map(part => /\s/.test(part) ? `"${part}"` : part).join(' ') : editing.url : '');
  const [secrets, setSecrets] = useState(editing ? (editing.type === 'stdio' ? editing.env : editing.headers).map(item => item.name).join('\n') : '');
  const task = useTask(onDone);
  const save = () => {
    const base = { ...(editing ? { id: editing.id } : {}), name: name.trim(), enabled: editing?.enabled ?? true };
    if (type === 'stdio') { const [command = '', ...args] = parseArgs(target); return api.saveConnection({ ...base, type, command, args, env: parsePairs(secrets, '=') }); }
    return api.saveConnection({ ...base, type, url: target.trim(), headers: parsePairs(secrets, ':') });
  };
  return <form className="handwork-settings-form" onSubmit={event => { event.preventDefault(); void task.run(save); }}>
    <label>Name<Input value={name} required maxLength={60} placeholder="Linear" onChange={event => setName(event.target.value)} /></label>
    <div><span>Connects by</span><Segments aria-label="Connects by" value={type} items={[{ value: 'stdio', label: 'Command' }, { value: 'http', label: 'HTTP' }, { value: 'sse', label: 'SSE' }]} onChange={value => setType(value as ConnectionInput['type'])} /></div>
    <label>{type === 'stdio' ? 'Command' : 'Address'}<Input className="handwork-form-mono" value={target} required spellCheck={false} placeholder={type === 'stdio' ? 'npx -y @modelcontextprotocol/server-everything' : 'https://example.com/mcp'} onChange={event => setTarget(event.target.value)} /></label>
    <label>{type === 'stdio' ? 'Environment, one NAME=value per line' : 'Headers, one Name: value per line'}<Textarea className="handwork-form-mono" rows={3} value={secrets} spellCheck={false} placeholder={type === 'stdio' ? 'API_KEY=…' : 'Authorization: Bearer …'} onChange={event => setSecrets(event.target.value)} /></label>
    {editing && <p className="handwork-settings-note">Saved values stay hidden. Leave a name on its own to keep its value.</p>}
    {type === 'stdio' && <p className="handwork-settings-note">This command runs on your computer with your access. Only add ones you trust.</p>}
    {task.error && <p role="alert">{task.error}</p>}
    <div className="handwork-settings-buttons"><Button type="button" size="sm" variant="ghost" disabled={task.busy} onClick={onDone}>Cancel</Button><Button type="submit" size="sm" disabled={task.busy || !name.trim() || !target.trim()}>{task.busy ? 'Saving…' : 'Save'}</Button></div>
  </form>;
}

export function ConnectionsSettings({ api }: { api: DesktopAPI }) {
  const list = useLoad('connections', () => api.listConnections());
  const [editing, setEditing] = useState<Connection | 'new'>();
  const task = useTask(list.reload);
  const done = () => { setEditing(undefined); list.reload(); };
  return <>
    <p className="handwork-settings-note">MCP servers give project chats more tools, such as your issue tracker or a database. Chats pick up changes the next time they open.</p>
    {(list.error || task.error) && <p role="alert">{list.error || task.error}</p>}
    {list.data?.map(server => editing !== 'new' && editing?.id === server.id ? <ConnectionForm key={server.id} api={api} editing={server} onDone={done} />
      : <Row key={server.id} title={server.name} detail={!server.resolved ? 'Its command wasn’t found on this computer.' : !server.secure ? 'Its secrets are saved without encryption, because this system has no keychain.' : undefined} path={server.type === 'stdio' ? [server.command, ...server.args].join(' ') : server.url}>
        <Button size="sm" variant="ghost" disabled={task.busy} onClick={() => void task.run(() => api.deleteConnection(server.id))}>Remove</Button><Button size="sm" variant="outline" disabled={task.busy} onClick={() => setEditing(server)}>Edit</Button>
        <Switch aria-label={`Use ${server.name}`} checked={server.enabled} disabled={task.busy} onCheckedChange={value => void task.run(() => api.setConnectionEnabled(server.id, value))} /></Row>)}
    {editing === 'new' ? <ConnectionForm api={api} onDone={done} /> : <Row title={list.data?.length ? 'Add another' : 'No connections yet'}><Button size="sm" variant="outline" onClick={() => setEditing('new')}>Add connection</Button></Row>}
  </>;
}

/* ---------------------------------------------------------------- Scheduled */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const clock = (time: string) => { const [hour, minute] = time.split(':').map(Number); return new Date(2026, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const moment = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function describeSchedule(schedule: TaskSchedule): string {
  switch (schedule.kind) {
    case 'once': return `Once, ${moment(schedule.at)}`;
    case 'interval': return schedule.minutes % 60 ? `Every ${schedule.minutes} minutes` : schedule.minutes === 60 ? 'Every hour' : `Every ${schedule.minutes / 60} hours`;
    case 'daily': return `Every day at ${clock(schedule.time)}`;
    case 'weekdays': return `Weekdays at ${clock(schedule.time)}`;
    case 'weekly': return `${schedule.days.map(day => DAYS[day]).join(', ')} at ${clock(schedule.time)}`;
  }
}
const localInput = (at: number) => { const date = new Date(at - new Date(at).getTimezoneOffset() * 60_000); return date.toISOString().slice(0, 16); };

function TaskForm({ api, projects, workspace, editing, onDone }: { api: DesktopAPI; projects: string[]; workspace: string; editing?: ScheduledTask; onDone: () => void }) {
  const [title, setTitle] = useState(editing?.title ?? ''); const [prompt, setPrompt] = useState(editing?.prompt ?? '');
  const [project, setProject] = useState(editing?.project ?? (projects.includes(workspace) ? workspace : ''));
  const [kind, setKind] = useState<TaskSchedule['kind']>(editing?.schedule.kind ?? 'weekdays');
  const was = editing?.schedule;
  const [time, setTime] = useState(was && 'time' in was ? was.time : '09:00');
  const [days, setDays] = useState<number[]>(was?.kind === 'weekly' ? was.days : [1]);
  const [minutes, setMinutes] = useState(was?.kind === 'interval' ? was.minutes : 60);
  const [at, setAt] = useState(() => localInput(was?.kind === 'once' ? was.at : Date.now() + 3600_000));
  const task = useTask(onDone);
  const save = () => {
    const schedule: TaskSchedule = kind === 'once' ? { kind, at: new Date(at).getTime() } : kind === 'interval' ? { kind, minutes } : kind === 'weekly' ? { kind, time, days: [...days].sort() } : { kind, time };
    const input: ScheduledTaskInput = { ...(editing ? { id: editing.id } : {}), title: title.trim(), prompt: prompt.trim(), project, schedule, enabled: editing?.enabled ?? true };
    return api.saveScheduledTask(input);
  };
  return <form className="handwork-settings-form" onSubmit={event => { event.preventDefault(); void task.run(save); }}>
    <label>Name<Input value={title} required maxLength={120} placeholder="Morning triage" onChange={event => setTitle(event.target.value)} /></label>
    <label>Message<Textarea rows={5} value={prompt} required placeholder="Look at new issues and tell me which matter today." onChange={event => setPrompt(event.target.value)} /></label>
    <div><span>Project</span><Choice label="Project" value={project} items={[{ value: '', label: 'No project' }, ...projects.map(item => ({ value: item, label: projectName(item) }))]} onChange={setProject} /></div>
    <div><span>Runs</span><span className="handwork-settings-inline"><Choice label="Runs" value={kind} items={[{ value: 'weekdays', label: 'Weekdays' }, { value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Chosen days' }, { value: 'interval', label: 'Repeatedly' }, { value: 'once', label: 'Once' }]} onChange={value => setKind(value as TaskSchedule['kind'])} />
      {kind === 'interval' ? <Choice label="How often" value={String(minutes)} items={[...new Set([15, 30, 60, 120, 240, 480, 720, minutes])].sort((a, b) => a - b).map(value => ({ value: String(value), label: describeSchedule({ kind: 'interval', minutes: value }) }))} onChange={value => setMinutes(Number(value))} />
        : kind === 'once' ? <Input aria-label="When" type="datetime-local" required value={at} onChange={event => setAt(event.target.value)} /> : <Input aria-label="Time" type="time" required value={time} onChange={event => setTime(event.target.value)} />}</span></div>
    {kind === 'weekly' && <div className="handwork-settings-days" role="group" aria-label="Days">{DAYS.map((day, index) => <label key={day}><Checkbox checked={days.includes(index)} onCheckedChange={value => setDays(current => value === true ? [...current, index] : current.filter(item => item !== index))} />{day}</label>)}</div>}
    {task.error && <p role="alert">{task.error}</p>}
    <div className="handwork-settings-buttons"><Button type="button" size="sm" variant="ghost" disabled={task.busy} onClick={onDone}>Cancel</Button><Button type="submit" size="sm" disabled={task.busy || !title.trim() || !prompt.trim() || (kind === 'weekly' && !days.length)}>{task.busy ? 'Saving…' : 'Save'}</Button></div>
  </form>;
}

export function ScheduledSettings({ api, projects, workspace, onOpenChat }: { api: DesktopAPI; projects: string[]; workspace: string; onOpenChat?: (id: string) => void }) {
  const list = useLoad('scheduled', () => api.listScheduledTasks());
  const [editing, setEditing] = useState<string>();
  const task = useTask(list.reload);
  useEffect(() => api.onEvent(event => { if (event.method === 'desktop/scheduled') list.reload(); }), [api]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { setEditing(undefined); list.reload(); };
  const results = { running: 'Running now', done: 'Finished', failed: 'Failed', stopped: 'Stopped', missed: 'Missed' };
  return <>
    <p className="handwork-settings-note">Each run starts its own chat with your default model and permissions. Tasks only run while Handwork is open; a run that would ask for permission waits for you.</p>
    {(list.error || task.error) && <p role="alert">{list.error || task.error}</p>}
    {list.data?.map(item => {
      if (editing === item.id) return <TaskForm key={item.id} api={api} projects={projects} workspace={workspace} editing={item} onDone={done} />;
      const last = item.runs.at(-1);
      return <Row key={item.id} title={item.title} detail={<>{describeSchedule(item.schedule)}{item.project && ` · ${projectName(item.project)}`}<br />{item.enabled && item.next ? `Next: ${moment(item.next)}` : 'Paused'}{last && <><br />{results[last.status]}{last.status !== 'running' && ` ${moment(last.finishedAt ?? last.at)}`}{last.sessionId && onOpenChat && <> · <button type="button" className="handwork-text-link" onClick={() => onOpenChat(last.sessionId!)}>Open chat</button></>}{last.error && <><br />{last.error}</>}</>}</>}>
        <Button size="sm" variant="ghost" disabled={task.busy} onClick={() => void task.run(() => api.deleteScheduledTask(item.id))}>Delete</Button><Button size="sm" variant="ghost" onClick={() => setEditing(item.id)}>Edit</Button>
        <Button size="sm" variant="outline" disabled={task.busy || item.running} onClick={() => void task.run(() => api.runScheduledTaskNow(item.id))}>{item.running ? 'Running' : 'Run now'}</Button>
        <Switch aria-label={`Run ${item.title} on schedule`} checked={item.enabled} disabled={task.busy} onCheckedChange={enabled => void task.run(() => api.saveScheduledTask({ id: item.id, title: item.title, prompt: item.prompt, project: item.project, schedule: item.schedule, enabled }))} /></Row>;
    })}
    {editing === 'new' ? <TaskForm api={api} projects={projects} workspace={workspace} onDone={done} /> : <Row title={list.data?.length ? 'Add another' : 'Nothing scheduled'}><Button size="sm" variant="outline" onClick={() => setEditing('new')}>Schedule a message</Button></Row>}
  </>;
}

/* ---------------------------------------------------------------- Worktrees */

export function WorktreeSettings({ api, onRemove }: { api: DesktopAPI; onRemove?: (worktree: Worktree) => void }) {
  const list = useLoad('worktrees', () => api.listWorktrees());
  useEffect(() => api.onEvent(event => { if (event.method === 'desktop/worktrees') list.reload(); }), [api]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <p className="handwork-settings-note">Separate copies of a project, each on its own branch. Make one from a project’s menu in the sidebar.</p>
    {list.error && <p role="alert">{list.error}</p>}
    {!list.data && !list.error && <p role="status" className="handwork-settings-note">Loading worktrees…</p>}
    {list.data?.map(item => <Row key={item.path} title={item.branch} path={item.path} detail={`${projectName(item.project)} · ${item.missing ? 'folder is gone' : [item.changes ? `${item.changes} uncommitted` : 'no changes', item.ahead ? `${item.ahead} ahead of ${item.base}` : ''].filter(Boolean).join(' · ')}`}><Button size="sm" variant="outline" onClick={() => onRemove?.(item)}>Remove…</Button></Row>)}
    {list.data?.length === 0 && <Row title="No worktrees"><span>Nothing to clean up</span></Row>}
  </>;
}

/* -------------------------------------------------------------------- Usage */

const compact = (value: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
const duration = (ms: number) => { const minutes = Math.round(ms / 60_000); return minutes < 1 ? `${Math.round(ms / 1000)}s` : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`; };
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const tokens = (value: UsageTotals) => value.input + value.output;

/** Half a year of days, a column a week, darker where more was done. */
function Days({ usage }: { usage: UsageSummary }) {
  const cells = useMemo(() => {
    const byDay = new Map(usage.days.map(day => [day.day, day]));
    const most = Math.max(1, ...usage.days.map(day => day.replies));
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const start = new Date(today); start.setDate(start.getDate() - 7 * 25 - today.getDay());
    const list = [];
    for (const date = new Date(start); date <= today; date.setDate(date.getDate() + 1)) {
      const day = byDay.get(dayKey(date)), replies = day?.replies ?? 0;
      list.push({ key: dayKey(date), level: replies ? Math.max(1, Math.ceil(replies / most * 4)) : 0, label: `${date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}: ${replies ? `${replies} ${replies === 1 ? 'reply' : 'replies'}${tokens(day!) ? `, ${compact(tokens(day!))} tokens` : ''}` : 'nothing'}` });
    }
    return list;
  }, [usage]);
  return <div className="handwork-usage-days" role="img" aria-label={`Replies by day over the last six months. ${usage.days.length} active days.`}>{cells.map(cell => <i key={cell.key} data-level={cell.level} title={cell.label} />)}</div>;
}
function Shares({ title, rows }: { title: string; rows: (UsageTotals & { name: string })[] }) {
  const most = Math.max(1, ...rows.map(row => row.replies));
  if (!rows.length) return null;
  return <><h3>{title}</h3><ul className="handwork-usage-shares">{rows.slice(0, 8).map(row => <li key={row.name}><span title={row.name}>{row.name}</span><i style={{ '--share': row.replies / most } as React.CSSProperties} aria-hidden /><b>{row.replies.toLocaleString()} {row.replies === 1 ? 'reply' : 'replies'}</b><small>{tokens(row) ? `${compact(tokens(row))} tokens` : 'tokens not reported'}</small></li>)}</ul></>;
}
export function UsageSettings({ api }: { api: DesktopAPI }) {
  const [range, setRange] = useState('30');
  const [since] = useState(Date.now);
  const usage = useLoad(`usage:${range}`, () => api.usageSummary(range === 'all' ? 0 : since - Number(range) * 86400_000));
  const year = useLoad('usage-days', () => api.usageSummary(since - 190 * 86400_000));
  const [confirming, setConfirming] = useState(false);
  const task = useTask(() => { setConfirming(false); usage.reload(); year.reload(); });
  const data = usage.data;
  return <>
    <Row title="Period" detail="Counted on this computer, from when Handwork began keeping track."><Segments aria-label="Period" value={range} items={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: 'all', label: 'All' }]} onChange={setRange} /></Row>
    {(usage.error || task.error) && <p role="alert">{usage.error || task.error}</p>}
    {data && <>
      <dl className="handwork-usage-totals"><div><dt>Replies</dt><dd>{data.totals.replies.toLocaleString()}</dd></div><div><dt>Working time</dt><dd>{duration(data.totals.ms)}</dd></div><div><dt>Tokens in</dt><dd>{compact(data.totals.input)}</dd></div><div><dt>Tokens out</dt><dd>{compact(data.totals.output)}</dd></div></dl>
      {data.unreported > 0 && <p className="handwork-settings-note">{data.unreported.toLocaleString()} of these replies came from a provider that doesn’t report tokens, so token totals are low.</p>}
      {year.data && <><h3>By day</h3><Days usage={year.data} /></>}
      <Shares title="By model" rows={data.models.map(row => ({ ...row, name: modelDisplayName(row.model) || row.provider || 'Unknown' }))} />
      <Shares title="By project" rows={data.projects.map(row => ({ ...row, name: row.project ? projectName(row.project) : 'No project' }))} />
      <div className="handwork-settings-buttons">{confirming ? <><Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button><Button size="sm" variant="destructive" disabled={task.busy} onClick={() => void task.run(() => api.clearUsage())}>Delete usage history</Button></> : <Button size="sm" variant="ghost" disabled={!data.first} onClick={() => setConfirming(true)}>Clear history…</Button>}</div>
    </>}
  </>;
}

/* ------------------------------------------------------------- Running work */

export function RunningWorkSettings({ api, onOpenChat }: { api: DesktopAPI; onOpenChat?: (id: string) => void }) {
  const work = useLoad('running', () => api.runningWork());
  const task = useTask(work.reload);
  if (!work.data) return null;
  return <><h3>Running now</h3><p className="handwork-settings-note">Chats kept ready and terminals still open. Stopping an idle chat frees memory; its history stays.</p>
    {task.error && <p role="alert">{task.error}</p>}
    {work.data.chats.map(chat => <Row key={chat.sessionId} title={chat.title} detail={`${chat.workspace ? projectName(chat.workspace) : 'No project'} · ${chat.working ? 'working' : chat.open ? 'open' : 'idle'}`}>{onOpenChat && <Button size="sm" variant="ghost" onClick={() => onOpenChat(chat.sessionId)}>Open</Button>}<Button size="sm" variant="outline" disabled={task.busy || chat.working || chat.open} onClick={() => void task.run(() => api.releaseChat(chat.sessionId))}>Stop</Button></Row>)}
    {work.data.terminals.map(terminal => <Row key={terminal.id} title="Terminal" path={terminal.cwd} detail={terminal.pid ? `Process ${terminal.pid}` : undefined}><Button size="sm" variant="outline" disabled={task.busy} onClick={() => void task.run(() => api.closeTerminal(terminal.id))}>Stop</Button></Row>)}
    {!work.data.chats.length && !work.data.terminals.length && <Row title="Nothing is running"><span>Idle</span></Row>}
  </>;
}
