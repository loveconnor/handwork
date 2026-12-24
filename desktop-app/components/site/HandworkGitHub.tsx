"use client";

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronDown, CircleCheck, CircleDot, CircleX, ExternalLink, GitBranch, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, LoaderCircle, MessageCircle, Plus, RefreshCw, Sparkles } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from '@/components/ui/dialog';
import { HandworkDialogCloth } from './HandworkDialogCloth';
import { ChangeCounts, DiffSections, splitPath } from './HandworkDiff';
import { HandworkProse } from './HandworkProse';
import { githubMarkdown } from '@/lib/github-text';
import type { DesktopAPI, GitHubActivity, IssueFilter, IssueSummary, PullRequestDetails, PullRequestFilter, PullRequestState, PullRequestSummary } from '@/lib/desktop-api';
import { sidebarChatTime } from '@/lib/sidebar-chats';
import { errorText } from '@/lib/use-git-repository';
import { useLoad } from '@/lib/use-load';

const PULL_ICONS = { open: GitPullRequest, draft: GitPullRequestDraft, closed: GitPullRequestClosed, merged: GitMerge };
const PULL_LABELS: Record<PullRequestState, string> = { open: 'Open', draft: 'Draft', closed: 'Closed', merged: 'Merged' };
const PULL_FILTERS: { id: PullRequestFilter; label: string; empty: string }[] = [
  { id: 'open', label: 'Open', empty: 'No open pull requests.' }, { id: 'mine', label: 'Yours', empty: 'You have no open pull requests here.' },
  { id: 'review', label: 'Needs your review', empty: 'Nobody is waiting on your review.' }, { id: 'merged', label: 'Merged', empty: 'Nothing merged yet.' }, { id: 'closed', label: 'Closed', empty: 'No closed pull requests.' }];
const ISSUE_FILTERS: { id: IssueFilter; label: string; empty: string }[] = [
  { id: 'open', label: 'Open', empty: 'No open issues.' }, { id: 'mine', label: 'Assigned to you', empty: 'No issues are assigned to you.' }, { id: 'closed', label: 'Closed', empty: 'No closed issues.' }];
const ago = (at: string) => { const time = sidebarChatTime(at, Date.now()); return !time ? '' : time === 'now' ? 'just now' : `${time} ago`; };
const openLink = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

function Checks({ checks }: { checks: PullRequestSummary['checks'] }) {
  const total = checks.passed + checks.failed + checks.pending;
  if (!total) return null;
  const [kind, label] = checks.failed ? ['failed', `${checks.failed} of ${total} checks failed`] : checks.pending ? ['pending', `${checks.pending} of ${total} checks running`] : ['passed', `${total} checks passed`];
  return <span className="handwork-gh-checks" data-kind={kind} role="img" aria-label={label} title={label}>{checks.failed ? <CircleX aria-hidden /> : checks.pending ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <CircleCheck aria-hidden />}</span>;
}
const StateChip = ({ kind, children }: { kind: string; children: ReactNode }) => <span className="handwork-gh-state" data-state={kind}>{children}</span>;

function Filter<T extends string>({ value, items, onChange }: { value: T; items: { id: T; label: string }[]; onChange: (value: T) => void }) {
  return <Menu>
    <MenuTrigger render={<Button className="handwork-gh-filter" size="xs" variant="ghost" />}>{items.find(item => item.id === value)?.label}<ChevronDown aria-hidden width={12} height={12} /></MenuTrigger>
    <MenuPopup align="end">{items.map(item => <MenuItem key={item.id} onClick={() => onChange(item.id)}>{item.label}{item.id === value && <Check aria-hidden className="handwork-header-menu-on" />}</MenuItem>)}</MenuPopup>
  </Menu>;
}

/** What someone wrote on GitHub. Long text, as bots write, starts folded so the conversation stays readable. */
function Body({ text, main }: { text: string; main?: boolean }) {
  const body = useMemo(() => githubMarkdown(text), [text]);
  const [open, setOpen] = useState(false);
  const long = body.length > (main ? 3000 : 900) || body.split('\n').length > (main ? 60 : 24);
  if (!body) return null;
  return <div className="handwork-gh-body" data-folded={long && !open || undefined} data-main={main || undefined}><div inert={long && !open}><HandworkProse text={body} /></div>
    {long && <Button size="xs" variant="ghost" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Show less' : 'Show more'}</Button>}</div>;
}

const CHECK_ORDER = ['failed', 'pending', 'passed'];
const checkRank = (state: string) => { const rank = CHECK_ORDER.indexOf(state); return rank < 0 ? CHECK_ORDER.length : rank; };

function Activity({ items }: { items: GitHubActivity[] }) {
  const verdicts: Record<string, string> = { APPROVED: 'approved', CHANGES_REQUESTED: 'asked for changes', DISMISSED: 'had a review dismissed' };
  return <ol className="handwork-gh-activity">{items.map((item, index) => <li key={index}>
    <p className="handwork-gh-byline"><strong>{item.author}</strong> {item.kind === 'review' ? verdicts[item.state ?? ''] ?? 'reviewed' : 'commented'}<span>{ago(item.at)}</span></p>
    <Body text={item.body} />
  </li>)}</ol>;
}

/** A reply box that keeps what was typed when sending fails. */
function Reply({ busy, placeholder, actions }: { busy: string; placeholder: string; actions: { id: string; label: string; optional?: boolean; primary?: boolean; run: (text: string) => Promise<boolean> }[] }) {
  const [text, setText] = useState('');
  return <div className="handwork-gh-reply">
    <Textarea aria-label={placeholder} placeholder={placeholder} rows={3} value={text} disabled={!!busy} onChange={event => setText(event.target.value)} />
    <div>{actions.map(action => <Button key={action.id} size="sm" variant={action.primary ? 'default' : 'outline'} disabled={!!busy || (!action.optional && !text.trim())} onClick={() => void action.run(text).then(sent => { if (sent) setText(''); })}>{busy === action.id ? 'Sending…' : action.label}</Button>)}</div>
  </div>;
}

function useActions(onDone: () => void) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const run = async (id: string, task: () => Promise<unknown>) => {
    setBusy(id); setError('');
    try { await task(); onDone(); return true; } catch (cause) { setError(errorText(cause)); return false; } finally { setBusy(''); }
  };
  return { busy, error, setError, run };
}

type Confirm = { title: string; detail: string; action: string; danger?: boolean; run: () => Promise<unknown> };
function ConfirmDialog({ confirm, onClose, onRun }: { confirm?: Confirm; onClose: () => void; onRun: (confirm: Confirm) => void }) {
  return <Dialog open={!!confirm} onOpenChange={open => { if (!open) onClose(); }}><DialogPopup className="handwork-chat-dialog" data-tone={confirm?.danger ? 'danger' : undefined}>
    <DialogHeader><HandworkDialogCloth /><DialogTitle>{confirm?.title}</DialogTitle><DialogDescription>{confirm?.detail}</DialogDescription></DialogHeader>
    <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="button" variant={confirm?.danger ? 'destructive' : 'default'} data-dangerous={confirm?.danger ? '' : undefined} onClick={() => { if (confirm) { onRun(confirm); onClose(); } }}>{confirm?.action}</Button></DialogFooter>
  </DialogPopup></Dialog>;
}

const detailPrompt = (pull: PullRequestDetails) => `Review pull request #${pull.number}, “${pull.title}” (${pull.branch} into ${pull.base}). Look for bugs, missing cases, and anything unclear. Don’t change files.\n\n${pull.url}`;
const failedPrompt = (pull: PullRequestDetails) => `Checks are failing on pull request #${pull.number} (${pull.branch}):\n${pull.checkList.filter(check => check.state === 'failed').map(check => `- ${check.name}${check.url ? `: ${check.url}` : ''}`).join('\n')}\n\nFind out why and fix it.`;

function PullRequestPage({ api, workspace, number, onBack, onAsk, onCheckedOut }: { api: DesktopAPI; workspace: string; number: number; onBack: () => void; onAsk: (text: string) => void; onCheckedOut: (branch: string) => void }) {
  const detail = useLoad(`${workspace}#${number}`, () => api.pullRequestDetails(workspace, number));
  const [view, setView] = useState<'about' | 'files'>('about');
  const files = useLoad(view === 'files' ? `${workspace}#${number}` : undefined, () => api.pullRequestDiff(workspace, number));
  const threads = useLoad(view === 'files' ? `${workspace}#${number}` : undefined, () => api.pullRequestThreads(workspace, number));
  const [openFile, setOpenFile] = useState<string>();
  const [confirm, setConfirm] = useState<Confirm>();
  const actions = useActions(detail.reload);
  const pull = detail.data;
  const Icon = pull ? PULL_ICONS[pull.state] : GitPullRequest;
  const live = pull && (pull.state === 'open' || pull.state === 'draft');
  const merge = (method: 'merge' | 'squash' | 'rebase', label: string) => pull && setConfirm({ title: `Merge #${number}?`, detail: `${label} into ${pull.base} on GitHub. Everyone with access to the repository will see it.`, action: 'Merge', run: () => api.mergePullRequest(workspace, number, method) });
  return <div className="handwork-gh-page">
    <div className="handwork-gh-bar"><Button size="xs" variant="ghost" onClick={onBack}><ArrowLeft aria-hidden />Pull requests</Button>
      <span><Button size="icon-sm" variant="ghost" aria-label="Refresh" title="Refresh" disabled={detail.loading} onClick={() => { detail.reload(); if (view === 'files') { files.reload(); threads.reload(); } }}><RefreshCw aria-hidden className={detail.loading ? 'motion-safe:animate-spin' : undefined} /></Button>
        {pull && <Button size="icon-sm" variant="ghost" aria-label="Open on GitHub" title="Open on GitHub" onClick={() => openLink(pull.url)}><ExternalLink aria-hidden /></Button>}</span></div>
    {(detail.error || actions.error) && <p role="alert" className="handwork-gh-error">{actions.error || detail.error}</p>}
    {!pull && !detail.error && <p role="status" className="handwork-changes-empty">Loading #{number}…</p>}
    {pull && <div className="handwork-gh-scroll">
      <h3>{pull.title} <small>#{number}</small></h3>
      <p className="handwork-gh-meta"><StateChip kind={pull.state}><Icon aria-hidden />{PULL_LABELS[pull.state]}</StateChip><span>{pull.author}</span><ChangeCounts added={pull.added} removed={pull.removed} /><code title={`${pull.branch} into ${pull.base}`}>{pull.branch} → {pull.base}</code></p>
      <div className="handwork-gh-actions">
        {pull.state === 'open' && <Menu>
          <MenuTrigger render={<Button size="sm" disabled={!!actions.busy || pull.mergeable === 'CONFLICTING'} title={pull.mergeable === 'CONFLICTING' ? 'Resolve the conflicts with the base branch first' : undefined} />}>{actions.busy === 'merge' ? 'Merging…' : pull.mergeable === 'CONFLICTING' ? 'Has conflicts' : 'Merge'}<ChevronDown aria-hidden /></MenuTrigger>
          <MenuPopup align="start"><MenuItem onClick={() => merge('squash', 'Squash its commits into one and merge')}>Squash and merge</MenuItem><MenuItem onClick={() => merge('merge', 'Merge every commit')}>Create a merge commit</MenuItem><MenuItem onClick={() => merge('rebase', 'Rebase its commits')}>Rebase and merge</MenuItem></MenuPopup>
        </Menu>}
        {pull.state === 'draft' && <Button size="sm" disabled={!!actions.busy} onClick={() => void actions.run('state', () => api.setPullRequestState(workspace, number, 'ready'))}>Ready for review</Button>}
        <Button size="sm" variant="outline" onClick={() => onAsk(detailPrompt(pull))}><Sparkles aria-hidden />Ask for a review</Button>
        <Menu>
          <MenuTrigger render={<Button size="sm" variant="outline" disabled={!!actions.busy} />}>{actions.busy === 'checkout' ? 'Checking out…' : 'More'}<ChevronDown aria-hidden /></MenuTrigger>
          <MenuPopup align="start">
            {live && <MenuItem onClick={() => void actions.run('checkout', () => api.checkoutPullRequest(workspace, number)).then(done => { if (done) onCheckedOut(pull.branch); })}><GitBranch aria-hidden />Check out this branch</MenuItem>}
            {pull.checks.failed > 0 && <MenuItem onClick={() => onAsk(failedPrompt(pull))}><CircleX aria-hidden />Ask to fix the checks</MenuItem>}
            {live && <><MenuSeparator />{pull.state === 'open' && <MenuItem onClick={() => void actions.run('state', () => api.setPullRequestState(workspace, number, 'draft'))}>Convert to draft</MenuItem>}
              <MenuItem variant="destructive" onClick={() => setConfirm({ title: `Close #${number}?`, detail: 'It closes on GitHub without merging. You can reopen it later.', action: 'Close', danger: true, run: () => api.setPullRequestState(workspace, number, 'close') })}>Close without merging…</MenuItem></>}
            {pull.state === 'closed' && <MenuItem onClick={() => void actions.run('state', () => api.setPullRequestState(workspace, number, 'reopen'))}>Reopen</MenuItem>}
          </MenuPopup>
        </Menu>
      </div>
      <div role="tablist" aria-label="Pull request" className="handwork-changes-tabs handwork-gh-tabs">
        <button type="button" role="tab" aria-selected={view === 'about'} onClick={() => setView('about')}>Conversation</button>
        <button type="button" role="tab" aria-selected={view === 'files'} onClick={() => setView('files')}>Files{files.data && <span className="handwork-changes-tab-count">{files.data.length}</span>}</button>
      </div>
      {view === 'about' ? <>
        {pull.checkList.length > 0 && <details className="handwork-gh-fold" open={pull.checks.failed > 0}><summary><Checks checks={pull.checks} />{pull.checks.failed ? `${pull.checks.failed} failed` : pull.checks.pending ? `${pull.checks.pending} running` : 'Checks passed'}<ChevronDown aria-hidden /></summary>
          <ul>{[...pull.checkList].sort((a, b) => checkRank(a.state) - checkRank(b.state)).map((check, index) => <li key={index}><button type="button" disabled={!check.url} onClick={() => openLink(check.url)}><i data-state={check.state} aria-hidden /><span>{check.name}</span><small>{check.state === 'pending' ? 'running' : check.state}</small></button></li>)}</ul></details>}
        <details className="handwork-gh-fold"><summary>{pull.commits.length} commit{pull.commits.length === 1 ? '' : 's'}<ChevronDown aria-hidden /></summary><ul>{pull.commits.map(commit => <li key={commit.oid}><span className="handwork-gh-commit"><code>{commit.oid.slice(0, 7)}</code><span>{commit.subject}</span></span></li>)}</ul></details>
        {pull.body.trim() ? <Body text={pull.body} main /> : <p className="handwork-changes-empty">No description.</p>}
        <Activity items={pull.activity} />
        <Reply busy={actions.busy} placeholder="Leave a comment…" actions={[
          { id: 'comment', label: 'Comment', run: body => actions.run('comment', () => api.commentPullRequest(workspace, number, body)) },
          ...(live ? [{ id: 'changes', label: 'Request changes', run: (body: string) => actions.run('changes', () => api.reviewPullRequest(workspace, number, 'changes', body)) },
            { id: 'approve', label: 'Approve', optional: true, primary: true, run: (body: string) => actions.run('approve', () => api.reviewPullRequest(workspace, number, 'approve', body)) }] : [])]} />
      </> : <>
        {(files.error || threads.error) && <p role="alert" className="handwork-gh-error">{files.error || threads.error}</p>}
        {files.loading && !files.data && <p role="status" className="handwork-changes-empty">Loading files…</p>}
        <ul className="handwork-gh-files">{files.data?.map(file => {
          const { name, directory } = splitPath(file.path), open = openFile === file.path;
          const notes = threads.data?.filter(thread => thread.path === file.path) ?? [];
          return <li key={file.path} data-open={open || undefined}>
            <button type="button" className="handwork-gh-file" aria-expanded={open} title={file.path} onClick={() => setOpenFile(open ? undefined : file.path)}><ChevronDown aria-hidden /><span>{name}</span>{directory && <small>{directory}</small>}{notes.length > 0 && <em><MessageCircle aria-hidden />{notes.length}</em>}{file.binary ? <small>Binary</small> : <ChangeCounts added={file.added} removed={file.removed} />}</button>
            {open && <div className="handwork-gh-diff">
              {notes.length > 0 && <ol className="handwork-gh-activity">{notes.map(note => <li key={note.id}><p className="handwork-gh-byline"><strong>{note.author}</strong> {note.replyTo ? 'replied' : note.line ? `on line ${note.line}` : 'commented'}{note.outdated && ' · outdated'}<span>{ago(note.at)}</span></p><Body text={note.body} /></li>)}</ol>}
              {file.binary || !file.patch ? <p className="handwork-changes-empty">{file.binary ? 'Binary file.' : 'No text changes.'}</p> : <DiffSections path={file.path} wrap={false} context={1000000} onContext={() => {}} detail={{ workspace, path: file.path, context: 3, sections: [{ label: 'Pull request', patch: file.patch }] }} />}
            </div>}
          </li>;
        })}</ul>
      </>}
    </div>}
    <ConfirmDialog confirm={confirm} onClose={() => setConfirm(undefined)} onRun={value => void actions.run('merge', value.run)} />
  </div>;
}

function IssuePage({ api, workspace, number, onBack, onAsk }: { api: DesktopAPI; workspace: string; number: number; onBack: () => void; onAsk: (text: string) => void }) {
  const detail = useLoad(`${workspace}#${number}`, () => api.issueDetails(workspace, number));
  const actions = useActions(detail.reload);
  const issue = detail.data;
  return <div className="handwork-gh-page">
    <div className="handwork-gh-bar"><Button size="xs" variant="ghost" onClick={onBack}><ArrowLeft aria-hidden />Issues</Button><span>{issue && <Button size="icon-sm" variant="ghost" aria-label="Open on GitHub" title="Open on GitHub" onClick={() => openLink(issue.url)}><ExternalLink aria-hidden /></Button>}</span></div>
    {(detail.error || actions.error) && <p role="alert" className="handwork-gh-error">{actions.error || detail.error}</p>}
    {!issue && !detail.error && <p role="status" className="handwork-changes-empty">Loading #{number}…</p>}
    {issue && <div className="handwork-gh-scroll">
      <h3>{issue.title} <small>#{number}</small></h3>
      <p className="handwork-gh-meta"><StateChip kind={issue.state === 'open' ? 'open' : 'merged'}>{issue.state === 'open' ? <CircleDot aria-hidden /> : <CircleCheck aria-hidden />}{issue.state === 'open' ? 'Open' : 'Closed'}</StateChip><span>{issue.author}</span>{issue.labels.map(label => <span key={label} className="handwork-gh-label">{label}</span>)}</p>
      <div className="handwork-gh-actions">
        <Button size="sm" onClick={() => onAsk(`Work on issue #${number}: ${issue.title}\n${issue.url}\n\n${issue.body.trim().slice(0, 12000)}`)}><Sparkles aria-hidden />Work on this</Button>
        <Button size="sm" variant="outline" disabled={!!actions.busy} onClick={() => void actions.run('state', () => api.setIssueState(workspace, number, issue.state === 'open' ? 'close' : 'reopen'))}>{issue.state === 'open' ? 'Close issue' : 'Reopen'}</Button>
      </div>
      {issue.body.trim() ? <Body text={issue.body} main /> : <p className="handwork-changes-empty">No description.</p>}
      <Activity items={issue.activity} />
      <Reply busy={actions.busy} placeholder="Leave a comment…" actions={[{ id: 'comment', label: 'Comment', primary: true, run: body => actions.run('comment', () => api.commentIssue(workspace, number, body)) }]} />
    </div>}
  </div>;
}

function CreatePull({ api, workspace, onBack, onCreated }: { api: DesktopAPI; workspace: string; onBack: () => void; onCreated: (number: number) => void }) {
  const base = useLoad(workspace, () => api.pullRequestBase(workspace));
  const [typedBase, setBase] = useState<string>();
  const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [draft, setDraft] = useState(false);
  const actions = useActions(() => {});
  const target = typedBase ?? base.data ?? '';
  return <form className="handwork-gh-page" onSubmit={event => { event.preventDefault(); void actions.run('create', async () => { const created = await api.createPullRequest(workspace, { title: title.trim(), body, base: target, draft }); onCreated(created.number); }); }}>
    <div className="handwork-gh-bar"><Button type="button" size="xs" variant="ghost" onClick={onBack}><ArrowLeft aria-hidden />Pull requests</Button></div>
    <div className="handwork-gh-scroll handwork-gh-form">
      <h3>New pull request</h3>
      <p className="handwork-gh-hint">Pushes this branch if it needs it, then opens the pull request on GitHub.</p>
      {(actions.error || base.error) && <p role="alert" className="handwork-gh-error">{actions.error || base.error}</p>}
      <label>Merge into<Input value={target} disabled={!!actions.busy} onChange={event => setBase(event.target.value)} /></label>
      <label>Title<Input value={title} maxLength={250} required disabled={!!actions.busy} onChange={event => setTitle(event.target.value)} /></label>
      <label>Description<Textarea rows={9} value={body} disabled={!!actions.busy} onChange={event => setBody(event.target.value)} /></label>
      <label className="handwork-gh-check"><Checkbox checked={draft} onCheckedChange={value => setDraft(value === true)} />Open as a draft</label>
      <div className="handwork-gh-actions"><Button type="submit" size="sm" disabled={!!actions.busy || !title.trim() || !target.trim()}>{actions.busy === 'create' ? 'Creating…' : 'Create pull request'}</Button>
        <Button type="button" size="sm" variant="outline" disabled={!!actions.busy || !target.trim()} title="Writes a title and description from this branch’s commits, using your model" onClick={() => void actions.run('write', async () => { const text = await api.pullRequestText(workspace, target); setTitle(text.title); setBody(text.body); })}><Sparkles aria-hidden />{actions.busy === 'write' ? 'Writing…' : 'Write it for me'}</Button></div>
    </div>
  </form>;
}

function CreateIssue({ api, workspace, onBack, onCreated }: { api: DesktopAPI; workspace: string; onBack: () => void; onCreated: (number: number) => void }) {
  const [title, setTitle] = useState(''); const [body, setBody] = useState('');
  const actions = useActions(() => {});
  return <form className="handwork-gh-page" onSubmit={event => { event.preventDefault(); void actions.run('create', async () => onCreated((await api.createIssue(workspace, title.trim(), body)).number)); }}>
    <div className="handwork-gh-bar"><Button type="button" size="xs" variant="ghost" onClick={onBack}><ArrowLeft aria-hidden />Issues</Button></div>
    <div className="handwork-gh-scroll handwork-gh-form"><h3>New issue</h3>{actions.error && <p role="alert" className="handwork-gh-error">{actions.error}</p>}
      <label>Title<Input value={title} maxLength={250} required disabled={!!actions.busy} onChange={event => setTitle(event.target.value)} /></label>
      <label>Description<Textarea rows={9} value={body} disabled={!!actions.busy} onChange={event => setBody(event.target.value)} /></label>
      <div className="handwork-gh-actions"><Button type="submit" size="sm" disabled={!!actions.busy || !title.trim()}>{actions.busy ? 'Creating…' : 'Create issue'}</Button></div></div>
  </form>;
}

const PullRow = ({ pull, onOpen }: { pull: PullRequestSummary; onOpen: () => void }) => {
  const Icon = PULL_ICONS[pull.state];
  return <button type="button" className="handwork-gh-row" onClick={onOpen}><Icon aria-label={PULL_LABELS[pull.state]} data-state={pull.state} /><span><strong>{pull.title}</strong><small>#{pull.number} · {pull.author} · {ago(pull.updatedAt)}{pull.review === 'APPROVED' ? ' · approved' : pull.review === 'CHANGES_REQUESTED' ? ' · changes requested' : ''}</small></span><Checks checks={pull.checks} /></button>;
};
const IssueRow = ({ issue, onOpen }: { issue: IssueSummary; onOpen: () => void }) =>
  <button type="button" className="handwork-gh-row" onClick={onOpen}>{issue.state === 'open' ? <CircleDot aria-label="Open" data-state="open" /> : <CircleCheck aria-label="Closed" data-state="merged" />}<span><strong>{issue.title}</strong><small>#{issue.number} · {issue.author} · {ago(issue.updatedAt)}{issue.labels.length > 0 && ` · ${issue.labels.join(', ')}`}</small></span></button>;

/** The project's pull requests and issues on GitHub, through the person's own `gh` sign-in. */
export function HandworkGitHub({ api, workspace, branch, onAsk, onNotice }: { api: DesktopAPI; workspace: string; branch?: string | null; onAsk: (text: string) => void; onNotice: (text: string) => void }) {
  const [tab, setTab] = useState<'pulls' | 'issues'>('pulls');
  const [page, setPage] = useState<number | 'new'>();
  const [pullFilter, setPullFilter] = useState<PullRequestFilter>('open');
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('open');
  const pulls = useLoad(tab === 'pulls' ? `${workspace}:${pullFilter}` : undefined, () => api.listPullRequests(workspace, pullFilter));
  const own = useLoad(tab === 'pulls' ? `${workspace}:${branch ?? ''}` : undefined, () => api.pullRequest(workspace));
  // The branch pull requests merge into has none of its own to open.
  const base = useLoad(tab === 'pulls' && own.data === null ? workspace : undefined, () => api.pullRequestBase(workspace));
  const issues = useLoad(tab === 'issues' ? `${workspace}:${issueFilter}` : undefined, () => api.listIssues(workspace, issueFilter));
  const back = () => { setPage(undefined); if (tab === 'pulls') { pulls.reload(); own.reload(); } else issues.reload(); };
  if (page === 'new') return tab === 'pulls' ? <CreatePull api={api} workspace={workspace} onBack={back} onCreated={number => { onNotice(`Opened pull request #${number}.`); setPage(number); }} /> : <CreateIssue api={api} workspace={workspace} onBack={back} onCreated={number => { onNotice(`Opened issue #${number}.`); setPage(number); }} />;
  if (page) return tab === 'pulls' ? <PullRequestPage key={page} api={api} workspace={workspace} number={page} onBack={back} onAsk={onAsk} onCheckedOut={name => onNotice(`Now on ${name}.`)} /> : <IssuePage key={page} api={api} workspace={workspace} number={page} onBack={back} onAsk={onAsk} />;
  const list = tab === 'pulls' ? pulls : issues;
  const empty = tab === 'pulls' ? PULL_FILTERS.find(item => item.id === pullFilter)!.empty : ISSUE_FILTERS.find(item => item.id === issueFilter)!.empty;
  return <div className="handwork-gh-page">
    <div className="handwork-changes-bar"><div role="tablist" aria-label="GitHub" className="handwork-changes-tabs">
      <button type="button" role="tab" aria-selected={tab === 'pulls'} onClick={() => setTab('pulls')}>Pull requests</button>
      <button type="button" role="tab" aria-selected={tab === 'issues'} onClick={() => setTab('issues')}>Issues</button>
    </div><span className="handwork-gh-tools">{tab === 'pulls' ? <Filter value={pullFilter} items={PULL_FILTERS} onChange={setPullFilter} /> : <Filter value={issueFilter} items={ISSUE_FILTERS} onChange={setIssueFilter} />}
      <Button size="icon-sm" variant="ghost" aria-label="Refresh" title="Refresh" disabled={list.loading} onClick={back}><RefreshCw aria-hidden className={list.loading ? 'motion-safe:animate-spin' : undefined} /></Button>
      <Button size="icon-sm" variant="ghost" aria-label={tab === 'pulls' ? 'New pull request' : 'New issue'} title={tab === 'pulls' ? 'New pull request' : 'New issue'} onClick={() => setPage('new')}><Plus aria-hidden /></Button></span></div>
    <div className="handwork-gh-scroll">
      {list.error && <p role="alert" className="handwork-gh-error">{list.error}</p>}
      {tab === 'pulls' && !pulls.error && own.data && <section className="handwork-gh-own" aria-label="This branch"><p>This branch</p><PullRow pull={own.data} onOpen={() => setPage(own.data!.number)} /></section>}
      {tab === 'pulls' && !pulls.error && own.data === null && branch && base.data && base.data !== branch && <section className="handwork-gh-own" aria-label="This branch"><p>This branch</p><button type="button" className="handwork-gh-row" onClick={() => setPage('new')}><Plus aria-hidden /><span><strong>Open a pull request</strong><small>{branch}</small></span></button></section>}
      {!list.data && !list.error && <p role="status" className="handwork-changes-empty">Loading…</p>}
      {list.data?.length === 0 && <p role="status" className="handwork-changes-empty">{empty}</p>}
      <div className="handwork-gh-list">{tab === 'pulls' ? pulls.data?.map(pull => <PullRow key={pull.number} pull={pull} onOpen={() => setPage(pull.number)} />) : issues.data?.map(issue => <IssueRow key={issue.number} issue={issue} onOpen={() => setPage(issue.number)} />)}</div>
    </div>
  </div>;
}
