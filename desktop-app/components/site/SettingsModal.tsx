"use client";
import { MobileSettings } from './MobileSettings';
import { HandworkDialogCloth } from './HandworkDialogCloth';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { HandworkCloth } from './HandworkCloth';
import { Monitor, Palette, Plug, Shield, UserRound, Bell, Database, Info, Smartphone, ArrowLeft, Keyboard, Cable, CalendarClock, ChartColumn, GitBranch } from 'honestui/icons';
import { ProviderLogo } from './ProviderLogo';
import { Choice, Row } from './SettingsControls';
import { ConnectionsSettings, RunningWorkSettings, ScheduledSettings, ShortcutSettings, UsageSettings, WorktreeSettings } from './HandworkFeatureSettings';
import { HandworkAppearance, Segments } from './HandworkAppearance';
import { applyAppearance } from '@/lib/appearance';
import { HandworkBackup } from './HandworkBackup';
import { HandworkSubscriptionUsage } from './HandworkSubscriptionUsage';
import { configOptions, type ProviderInfo } from '@/lib/desktop-state';
import { modelDisplayName } from '@/lib/model-presentation';
import { shortcutLabel } from '@/lib/saved-prompts';
import type { DesktopAPI, DesktopPreferences, InstructionsFile, RestoreResult, SettingsInfo, SettingsScope, SettingsSnapshot, Worktree } from '@/lib/desktop-api';

/** The page's title sits on the cloth, which frays above the first row. */
const SETTINGS_CLOTH = { edge: 172, fray: 26, fold: 12 };
const sections = [{ id: 'general', label: 'General', icon: Monitor }, { id: 'appearance', label: 'Appearance', icon: Palette }, { id: 'models', label: 'Models & providers', icon: Plug }, { id: 'agent', label: 'Agent & projects', icon: Shield }, { id: 'personalization', label: 'Personalization', icon: UserRound }, { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard }, { id: 'connections', label: 'Connections', icon: Cable }, { id: 'scheduled', label: 'Scheduled', icon: CalendarClock }, { id: 'worktrees', label: 'Worktrees', icon: GitBranch }, { id: 'usage', label: 'Usage', icon: ChartColumn }, { id: 'notifications', label: 'Notifications', icon: Bell }, { id: 'data', label: 'Data & privacy', icon: Database }, { id: 'mobile', label: 'Mobile', icon: Smartphone }, { id: 'about', label: 'About', icon: Info }] as const;
export type SettingsSection = typeof sections[number]['id'];
export type SettingsModalProps = {
  open: boolean; initialSection?: SettingsSection; onClose: () => void; providers: ProviderInfo[]; providersReady: boolean;
  busyProvider?: string; error?: string; api?: DesktopAPI; preferences?: SettingsSnapshot; onPreferences: (value: SettingsSnapshot) => void;
  workspace: string; busy: boolean; hasMessages: boolean; onReconnect: () => Promise<void>;
  onConnect: (provider: string, apiKey: string) => Promise<void> | void;
  onSignIn: (provider: string) => Promise<void> | void;
  onDisconnect: (provider: string) => Promise<void> | void;
  onUse?: (provider: string) => void; currentProvider?: string;
  onShowShortcuts?: () => void;
  onRestored?: (result: RestoreResult) => void;
  projects?: string[]; onOpenChat?: (id: string) => void; onRemoveWorktree?: (worktree: Worktree) => void;
  /** Where the section list renders, usually the app sidebar. Without one it sits beside the page. */
  navHost?: HTMLElement | null;
};
/** A fixed handful of short answers is shown whole; anything longer, or supplied by the engine, stays a select. */
function Pick(props: Parameters<typeof Choice>[0]) {
  return <Segments aria-label={props.label} value={props.value} items={props.items} disabled={props.disabled} onChange={props.onChange} />;
}
/** "darwin · arm64" as people say it: "macOS · Apple silicon". */
function platformLabel(platform: string, architecture: string) {
  const os = ({ darwin: 'macOS', win32: 'Windows', linux: 'Linux' } as Record<string, string>)[platform] ?? platform;
  const chip = platform === 'darwin' ? ({ arm64: 'Apple silicon', x64: 'Intel' } as Record<string, string>)[architecture] : ({ arm64: 'ARM64' } as Record<string, string>)[architecture];
  return `${os} · ${chip ?? architecture}`;
}
/** "handwork-engine 0.9.1" → "0.9.1". */
const versionOnly = (value: string) => value.replace(/^[^\d]*?(?=\d+\.\d)/, '') || value;
const modes = [{ value: 'ask', label: 'Ask' }, { value: 'code', label: 'Code' }];
const mac = typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent);
const quickEntryShortcuts = [{ value: 'Alt+Space', label: mac ? '⌥ Space' : 'Alt + Space' }, { value: 'Control+Alt+Space', label: mac ? '⌃⌥ Space' : 'Ctrl + Alt + Space' }, { value: 'CommandOrControl+Shift+Space', label: mac ? '⇧⌘ Space' : 'Ctrl + Shift + Space' }, { value: 'off', label: 'Off' }];
const sizes = Array.from({ length: 10 }, (_, index) => ({ value: String(index + 11), label: `${index + 11} px` }));
export default function SettingsModal(props: SettingsModalProps) {
  const { open, onClose, navHost, providers, providersReady, busyProvider, error, onConnect, onSignIn, onDisconnect, onUse, currentProvider, api, preferences, onPreferences, workspace, busy, hasMessages, onReconnect } = props;
  const [section, setSection] = useState<SettingsSection>(props.initialSection || 'general');
  useEffect(() => { if (open && props.initialSection) setSection(props.initialSection); }, [open, props.initialSection]);
  const [scope, setScope] = useState<SettingsScope>('app');
  const [editing, setEditing] = useState(''); const [key, setKey] = useState('');
  const [info, setInfo] = useState<SettingsInfo>();
  const [pending, setPending] = useState(false); const actionLock = useRef(false); const [pendingLabel, setPendingLabel] = useState('');
  const [message, setMessage] = useState(''); const [failure, setFailure] = useState('');
  const [instructions, setInstructions] = useState<InstructionsFile>(); const [instructionText, setInstructionText] = useState('');
  const [catalogue, setCatalogue] = useState<{ provider: string; options: { value: string; label: string }[] }>();
  const [catalogueError, setCatalogueError] = useState('');
  const [reconnect, setReconnect] = useState(false);
  const [exportFormat, setExportFormat] = useState<'markdown' | 'json'>('markdown');
  const [confirmation, setConfirmation] = useState<'attachments' | 'discard' | 'reset' | { folder: string }>();
  const effective = scope === 'project' ? preferences?.effective : preferences?.app;
  const dirty = !!instructions && instructionText !== instructions.text;
  const disabled = pending || !api || !preferences;
  const projectName = workspace.split('/').filter(Boolean).pop() || 'Project';
  async function run<T,>(task: () => Promise<T>, success?: string): Promise<T | undefined> {
    if (actionLock.current) return;
    actionLock.current = true; setPending(true); setFailure(''); setMessage('');
    try { const result = await task(); if (success) setMessage(success); return result; }
    catch (cause) { setFailure(cause instanceof Error ? cause.message : String(cause)); }
    finally { actionLock.current = false; setPending(false); setPendingLabel(''); }
  }
  function save(patch: Partial<DesktopPreferences>, target: SettingsScope = 'app') {
    void run(async () => { onPreferences(await api!.updateSettings(target, patch)); }, 'Saved');
  }
  useEffect(() => {
    if (!open) { setEditing(''); setKey(''); setInstructions(undefined); setInstructionText(''); setConfirmation(undefined); return; }
    if (!api) return;
    let current = true;
    setFailure(''); setMessage('');
    void api.settingsInfo().then(value => { if (current) setInfo(value); }).catch(cause => { if (current) setFailure(String(cause)); });
    return () => { current = false; };
  }, [open, api, workspace]);
  useEffect(() => {
    if (editing && providers.some(provider => provider.id === editing && provider.connected)) { setEditing(''); setKey(''); }
  }, [providers, editing]);
  useEffect(() => {
    if (!open || !api || (scope === 'project' && !workspace)) return;
    let current = true; setInstructions(undefined); setInstructionText('');
    void api.getInstructions(scope).then(value => { if (current) { setInstructions(value); setInstructionText(value.text); } }).catch(cause => { if (current) setFailure(String(cause)); });
    return () => { current = false; };
    // Keep the draft when moving between settings sections.
  }, [open, api, scope, workspace]);
  const defaultProvider = effective?.defaultProvider || currentProvider || '';
  useEffect(() => {
    if (!open || section !== 'models' || !api || !providersReady || !defaultProvider) return;
    let current = true; setCatalogue(undefined); setCatalogueError('');
    void api.providerModels(defaultProvider).then(result => { if (current) setCatalogue({ provider: defaultProvider, options: (configOptions(result.configOptions).find(option => option.id === 'model')?.options ?? []).map(item => ({ value: item.value, label: modelDisplayName(item.name) })) }); }).catch(cause => { if (current) setCatalogueError(String(cause)); });
    return () => { current = false; };
  }, [api, open, section, defaultProvider, providersReady]);
  const toggle = (name: keyof DesktopPreferences, label: string, detail: string, target: SettingsScope = 'app') => <Row title={label} detail={detail}><Switch aria-label={label} checked={Boolean((target === 'project' ? preferences?.effective : preferences?.app)?.[name])} disabled={disabled} onCheckedChange={value => save({ [name]: value }, target)} /></Row>;
  const scopeControl = <Row title="Applies to" detail={scope === 'project' ? 'Overrides app defaults for this project.' : 'Projects can override these defaults.'}>{scope === 'project' && <Button variant="ghost" size="sm" disabled={disabled || busy || dirty} onClick={() => setConfirmation('reset')}>Reset overrides</Button>}<Choice label="Settings scope" value={scope} items={[{ value: 'app', label: 'All projects' }, { value: 'project', label: projectName }]} disabled={disabled || dirty || !workspace} onChange={value => { setScope(value as SettingsScope); setFailure(''); setMessage(''); }} /></Row>;
  const requestClose = () => { if (pending) return; if (dirty) setConfirmation('discard'); else onClose(); };
  const closeRef = useRef(requestClose); closeRef.current = requestClose;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (open) heading.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    if (!open) return;
    // Escape leaves settings unless a menu, select, or dialog has it.
    const leave = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) closeRef.current(); };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [open]);
  async function confirm() {
    if (confirmation === 'discard') { setConfirmation(undefined); setInstructions(undefined); onClose(); return; }
    const result = await run(async () => {
      if (confirmation === 'attachments') { const result = await api!.clearAttachments(); setInfo(await api!.settingsInfo()); return `${result.removed} saved attachments removed`; }
      if (confirmation === 'reset') { onPreferences(await api!.resetProjectSettings()); return 'Project defaults restored'; }
      if (typeof confirmation === 'object') { setInfo(await api!.removeProjectFolder(confirmation.folder)); setReconnect(true); return 'Folder removed. Reconnect to apply.'; }
      return '';
    });
    if (result !== undefined) { setConfirmation(undefined); setMessage(result); }
  }
  const nav = <nav className="handwork-settings-nav" aria-label="Settings sections">
    <Button className="handwork-settings-back" variant="ghost" size="sm" disabled={pending} onClick={requestClose}><ArrowLeft width={15} height={15} aria-hidden />Back to app</Button>
    <p className="handwork-settings-label" aria-hidden>Settings</p>
    {sections.map(item => <Button key={item.id} variant="ghost" size="sm" aria-current={section === item.id ? 'page' : undefined} onClick={() => { setSection(item.id); setMessage(''); }}><item.icon width={16} height={16} aria-hidden />{item.label}</Button>)}
  </nav>;
  return <>{open && <>
    {navHost && createPortal(nav, navHost)}
    <section className="handwork-settings-page" aria-label="Settings" data-inline-nav={!navHost || undefined}>
      {!navHost && nav}
      <div className="handwork-settings-panel">
        <HandworkCloth header={SETTINGS_CLOTH} headerHeight={250} />
        <div className="handwork-settings-column">
          <h1 ref={heading} tabIndex={-1}>{sections.find(item => item.id === section)?.label}</h1>
          <div className="handwork-settings-status" aria-live="polite">{failure ? <span role="alert">{failure}</span> : pending ? pendingLabel || 'Saving…' : message}</div>
          {!api && <p>Open the desktop app to manage settings.</p>}
          {section === 'mobile' && <MobileSettings api={api} />}
          {api && section === 'shortcuts' && <ShortcutSettings value={preferences?.app.keybindings ?? {}} disabled={disabled} onChange={keybindings => save({ keybindings })} onShowAll={props.onShowShortcuts} />}
          {api && section === 'connections' && <ConnectionsSettings api={api} />}
          {api && section === 'scheduled' && <ScheduledSettings api={api} projects={props.projects ?? []} workspace={workspace} onOpenChat={props.onOpenChat} />}
          {api && section === 'worktrees' && <WorktreeSettings api={api} onRemove={props.onRemoveWorktree} />}
          {api && section === 'usage' && <UsageSettings api={api} />}
          {section === 'appearance' && <>
            <HandworkAppearance value={preferences?.app} disabled={disabled} onChange={patch => { if (preferences) applyAppearance({ ...preferences.app, ...patch }); save(patch); }} />
            <Row title="Interface text size" detail="Adjust controls and conversation text."><Choice label="Interface text size" value={String(preferences?.app.uiFontSize || 14)} items={sizes} disabled={disabled} onChange={value => save({ uiFontSize: Number(value) })} /></Row>
            <Row title="Code text size"><Choice label="Code text size" value={String(preferences?.app.codeFontSize || 13)} items={sizes} disabled={disabled} onChange={value => save({ codeFontSize: Number(value) })} /></Row>
          </>}
          {section === 'general' && <>
            {toggle('languageServers', 'Language servers', 'Definitions, hover info, and type errors in the editor. Languages other than TypeScript use servers on this computer, which may run build scripts.')}
            <Row title="Send messages with" detail="Shift + Enter always adds a new line."><Pick label="Send messages with" value={preferences?.app.sendKey || 'enter'} items={[{ value: 'enter', label: 'Enter' }, { value: 'modifier-enter', label: mac ? '⌘ Enter' : 'Ctrl + Enter' }]} disabled={disabled} onChange={value => save({ sendKey: value as DesktopPreferences['sendKey'] })} /></Row>
            <Row title="Sidebar layout" detail={preferences?.app.sidebarLayout === 'status' ? 'Tabs filter chats by what they need, grouped by project.' : 'Every chat under its project.'}><Pick label="Sidebar layout" value={preferences?.app.sidebarLayout || 'projects'} items={[{ value: 'projects', label: 'Project' }, { value: 'status', label: 'Status' }]} disabled={disabled} onChange={value => save({ sidebarLayout: value as DesktopPreferences['sidebarLayout'] })} /></Row>
            <Row title="Settle quiet chats" detail="In the Status layout, chats you haven’t touched move out of Active. Something new brings them back."><Choice label="Settle quiet chats" value={String(preferences?.app.autoSettleDays ?? 1)} items={[{ value: '1', label: 'After a day' }, { value: '3', label: 'After 3 days' }, { value: '7', label: 'After a week' }, { value: '30', label: 'After a month' }, { value: '0', label: 'Never' }]} disabled={disabled} onChange={value => save({ autoSettleDays: Number(value) })} /></Row>
            <Row title="Steps in replies" detail={{ all: 'Every step a reply took, folded above it.', problems: 'Only steps that failed.', none: 'No steps. Activity still has them.', zen: 'Just your messages and the replies: no steps, thoughts, or file lists.' }[preferences?.app.toolDisplay ?? 'all']}><Pick label="Steps in replies" value={preferences?.app.toolDisplay ?? 'all'} items={[{ value: 'all', label: 'All' }, { value: 'problems', label: 'Problems' }, { value: 'none', label: 'None' }, { value: 'zen', label: 'Zen' }]} disabled={disabled} onChange={value => save({ toolDisplay: value as DesktopPreferences['toolDisplay'] })} /></Row>
            {toggle('nextPrompt', 'Suggest the next message', 'After a reply, offers what you might ask next. Press Tab to use it. Uses your model in the background.')}
            {toggle('keepAwake', 'Stay awake while replying', 'Keeps this computer from sleeping until a reply ends.')}
            {toggle('restoreChats', 'Restore open chats', 'Reopen your tabs when Handwork starts.')}
            <Row title="Quick entry shortcut" detail="Open a small composer from any app. What you send starts a new chat."><Choice label="Quick entry shortcut" value={preferences?.app.quickEntryShortcut || 'off'} items={quickEntryShortcuts} disabled={disabled} onChange={value => save({ quickEntryShortcut: value as DesktopPreferences['quickEntryShortcut'] })} /></Row>
            {toggle('keepRunning', 'Keep running when the window is closed', mac ? 'Replies and quick entry keep working. Quit with ⌘Q.' : 'Replies and quick entry keep working. Quit from the notification area.')}
            {props.onShowShortcuts && <Row title="Keyboard shortcuts" detail={`Every shortcut in one list. Also ${shortcutLabel('Mod+/')}.`}><Button size="sm" variant="outline" onClick={props.onShowShortcuts}>View shortcuts</Button></Row>}
            <Row title="Preferred editor" detail="Used when opening instruction and settings files."><Choice label="Preferred editor" value={preferences?.app.preferredEditor || 'system'} items={[{ value: 'system', label: 'System default' }, { value: 'vscode', label: 'VS Code' }, { value: 'cursor', label: 'Cursor' }, { value: 'zed', label: 'Zed' }]} disabled={disabled} onChange={value => save({ preferredEditor: value as DesktopPreferences['preferredEditor'] })} /></Row>
          </>}
          {section === 'models' && <>
            {scopeControl}
            <Row title="Default provider" detail="Used for new chats. Existing chats keep their selections."><Choice label="Default provider" value={effective?.defaultProvider || ''} items={[{ value: '', label: 'Automatic' }, ...providers.filter(provider => provider.connected || provider.id === effective?.defaultProvider).map(provider => ({ value: provider.id, label: provider.name }))]} disabled={disabled || busy || !providersReady} onChange={value => save({ defaultProvider: value, defaultModel: '' }, scope)} /></Row>
            <Row title="Default model"><Choice label="Default model" value={effective?.defaultModel || ''} items={[{ value: '', label: 'Provider default' }, ...(catalogue?.provider === defaultProvider ? catalogue.options : [])]} disabled={disabled || busy || !catalogue} onChange={value => save({ defaultModel: value }, scope)} /></Row>
            {!catalogue && !catalogueError && providersReady && <p role="status" className="handwork-settings-note">Loading models…</p>}
            {catalogueError && <p role="alert">{catalogueError}</p>}
            <h3>Connections</h3><p className="handwork-settings-note">Keys stay on this computer, out of exports and diagnostics. Testing may use a few credits.</p>
            {error && <p role="alert">{error}</p>}
            {!providersReady ? <p>Loading provider settings…</p> : <ul className="handwork-provider-list">
              {[...providers].sort((a, b) => Number(b.connected) - Number(a.connected)).map(provider => <li key={provider.id}>
                <div className="handwork-provider-row"><div className="handwork-provider-info"><strong><ProviderLogo provider={provider.id} />{provider.name}</strong><p data-connected={provider.connected || undefined}>{provider.connected ? 'Connected' : provider.description || 'Not connected'}</p></div><div className="handwork-provider-actions">
                  {provider.connected && <Button variant="outline" size="sm" disabled={disabled || busy || !!busyProvider} onClick={() => void run(async () => (await api!.testProvider(provider.id)).message).then(value => { if (value) setMessage(value); })}>Test</Button>}
                  {busyProvider === provider.id ? <span role="status">Updating…</span> : provider.signIn === 'none' ? <Button size="sm" variant="outline" disabled={busy || !provider.connected || provider.id === currentProvider} onClick={() => onUse?.(provider.id)}>{provider.id === currentProvider ? 'In use' : 'Use'}</Button> : provider.connected ? <Button variant="outline" size="sm" disabled={busy || pending} onClick={() => void onDisconnect(provider.id)}>Disconnect</Button> : provider.signIn === 'browser' ? <Button size="sm" variant="outline" disabled={busy || pending} onClick={() => void onSignIn(provider.id)}>Sign in</Button> : <Button size="sm" variant="outline" disabled={busy || pending} onClick={() => { setEditing(editing === provider.id ? '' : provider.id); setKey(''); }}>{editing === provider.id ? 'Cancel' : 'Connect'}</Button>}
                </div></div>
                {['codex', 'claude'].includes(provider.id) && provider.connected && <HandworkSubscriptionUsage provider={provider.id === 'claude' ? 'claude' : 'codex'} api={api} active={open && !busyProvider} />}
                {editing === provider.id && <form className="handwork-key-form" onSubmit={event => { event.preventDefault(); if (key.trim() && !busyProvider) void onConnect(provider.id, key.trim()); }}><label htmlFor={`key-${provider.id}`}>{provider.name.replace(/ API$/, '')} API key</label><Input id={`key-${provider.id}`} type="password" autoComplete="off" value={key} onChange={event => setKey(event.target.value)} disabled={!!busyProvider} /><Button type="submit" size="sm" disabled={!key.trim() || !!busyProvider}>Save</Button></form>}
              </li>)}
            </ul>}
          </>}
          {section === 'agent' && <>
            {scopeControl}
            <Row title="Default session mode" detail="Ask checks with you first. Code acts within tool permissions."><Pick label="Default session mode" value={effective?.defaultMode || 'code'} items={modes} disabled={disabled || busy} onChange={value => save({ defaultMode: value as 'ask' | 'code' }, scope)} /></Row>
            {toggle('checkpoints', 'Undo for replies', 'Remembers a Git project’s files around each reply, so you can review and take back what it changed.')}
            <h3>Tool permissions</h3><p className="handwork-settings-note">Applies everywhere unless a more specific rule exists. Reconnect to apply changes.</p>
            {(['read', 'edit', 'bash', 'web_fetch', 'web_search'] as const).map(category => {
              const rules = (scope === 'project' ? info?.enginePreferences.project : info?.enginePreferences.global)?.[category];
              const action = typeof rules === 'string' ? rules : rules && typeof rules === 'object' && '*' in rules ? String((rules as Record<string, unknown>)['*']) : 'inherit';
              const label = { read: 'Read files', edit: 'Edit files', bash: 'Run commands', web_fetch: 'Fetch web pages', web_search: 'Search the web' }[category];
              return <Row key={category} title={label}><Pick label={label} value={action} items={[{ value: 'inherit', label: 'Default' }, { value: 'ask', label: 'Ask' }, { value: 'allow', label: 'Allow' }, { value: 'deny', label: 'Block' }]} disabled={disabled || busy || !workspace || !info} onChange={value => void run(async () => { setInfo(await api!.setToolPermission(scope, category, value)); setReconnect(true); }, 'Permission saved. Reconnect to apply.')} /></Row>;
            })}
            <h3>Additional project folders</h3><p className="handwork-settings-note">Let this project use other folders. Tool permissions still apply.</p>
            {info?.enginePreferences.directories.map(folder => <Row key={folder} title={folder}><Button variant="outline" size="sm" disabled={disabled || busy} onClick={() => setConfirmation({ folder })}>Remove</Button></Row>)}
            <Row title={info?.enginePreferences.directories.length ? 'Add another folder' : 'No extra folders'}><Button size="sm" variant="outline" disabled={disabled || busy || !workspace} onClick={() => void run(async () => { const result = await api!.addProjectFolder(); if (result) { setInfo(result); setReconnect(true); setMessage('Folder added. Reconnect to apply.'); } })}>Add folder</Button></Row>
            {reconnect && <div className="handwork-settings-callout"><p>Reconnect to apply permission changes. Your conversation stays.</p><Button size="sm" disabled={busy || pending} onClick={() => void run(async () => { await onReconnect(); setReconnect(false); }, 'Reconnected')}>Reconnect project</Button></div>}
          </>}
          {section === 'personalization' && <>
            {scopeControl}
            <h3>{scope === 'project' ? 'Project instructions' : 'Global instructions'}</h3><p className="handwork-settings-note">{scope === 'project' ? `Saved in ${projectName}/AGENTS.md.` : 'Saved in ~/.handwork/AGENTS.md for every project.'} Used from your next message.</p>
            <label className="handwork-sr-only" htmlFor="handwork-instructions">{scope === 'project' ? 'Project instructions' : 'Global instructions'}</label>
            <Textarea id="handwork-instructions" rows={9} placeholder="How should Handwork work with your code?" value={instructionText} onChange={event => setInstructionText(event.target.value)} disabled={disabled || !instructions || (scope === 'project' && !workspace)} />
            <div className="handwork-settings-buttons"><Button size="sm" disabled={disabled || !dirty} onClick={() => void run(async () => { const result = await api!.saveInstructions(scope, instructionText, instructions!.revision); setInstructions(result); }, 'Instructions saved')}>Save instructions</Button><Button size="sm" variant="ghost" disabled={disabled || !instructions} onClick={() => { setInstructionText(instructions!.text); }}>Revert</Button><Button size="sm" variant="ghost" disabled={disabled || dirty} onClick={() => void run(async () => { const value = await api!.getInstructions(scope); setInstructions(value); setInstructionText(value.text); }, 'Instructions reloaded')}>Reload file</Button><Button size="sm" variant="ghost" disabled={disabled || dirty || !instructions?.text} onClick={() => void run(() => api!.openSettingsTarget(scope === 'project' ? 'projectInstructions' : 'appInstructions'))}>Open in editor</Button></div>
            {dirty && <p className="handwork-settings-note">You have unsaved instructions.</p>}
            {toggle('suggestions', 'AI project suggestions', 'Suggests next steps from project files and chat titles, using your provider in the background.', scope)}
          </>}
          {section === 'notifications' && <>
            <p className="handwork-settings-note">Uses your system’s notification settings. Message text is never shown.</p>
            {toggle('notifyComplete', 'Response complete', 'Notify when Handwork finishes a response.')}
            {toggle('notifyApproval', 'Approval needed', 'Notify when a tool needs your permission.')}
            {toggle('notifyError', 'Response errors', 'Notify when a response cannot finish.')}
            {toggle('notificationSound', 'Notification sound', 'Play the system notification sound.')}
            {toggle('notificationsBackgroundOnly', 'Only when Handwork is in the background', 'Stay quiet while you’re using Handwork.')}
            <Row title="Test notification" detail="Check that notifications reach you."><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.testNotification(), 'Test sent. If nothing appears, check your system notification settings.')}>Send test</Button></Row>
          </>}
          {section === 'data' && <>
            <h3>Chat history</h3><p className="handwork-settings-note">Stored on this computer. Exports include messages and file names, not tool output or attachments.</p>
            <Row title="Export format" detail={exportFormat === 'markdown' ? 'Readable in any editor, and easy to share.' : 'Structured data for scripts and other tools.'}><Pick label="Export format" value={exportFormat} items={[{ value: 'markdown', label: 'Markdown' }, { value: 'json', label: 'JSON' }]} disabled={disabled} onChange={value => setExportFormat(value as 'markdown' | 'json')} /></Row>
            <Row title="Export chats">{(['current', 'all'] as const).map(value => <Button key={value} variant="outline" size="sm" disabled={disabled || (value === 'current' && !hasMessages)} onClick={() => void run(async () => { const result = await api!.exportChats(value, exportFormat); if (!result.cancelled) setMessage(`Exported ${result.count} chat${result.count === 1 ? '' : 's'} to ${result.path?.split(/[\\/]/).pop() ?? 'a file'}`); })}>{value === 'current' ? 'This chat' : 'All chats'}</Button>)}</Row>
            <Row title="History location" path={info?.historyPath}><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.openSettingsTarget('history'))}>Open folder</Button></Row>
            <HandworkBackup api={api} disabled={disabled} busy={busy} run={(task, label) => { if (actionLock.current) return Promise.resolve(undefined); setPendingLabel(label); return run(task); }} onMessage={setMessage} onRestored={result => { props.onRestored?.(result); if (api) void api.settingsInfo().then(setInfo).catch(() => {}); }} />
            <h3>Storage</h3><p className="handwork-settings-note">Clearing these never deletes chats. Delete a chat from its sidebar menu.</p>
            <Row title="Saved attachments" detail={info ? `${info.attachments.count} files · ${(info.attachments.bytes / 1024 / 1024).toFixed(1)} MB` : 'Loading storage…'} path={info?.attachments.path}><Button size="sm" variant="ghost" disabled={disabled || busy || !info?.attachments.count} onClick={() => setConfirmation('attachments')}>Remove…</Button><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.openSettingsTarget('attachments'))}>Open folder</Button></Row>
            <Row title="Suggestion cache" detail="Suggestions rebuild when you start a new chat."><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.clearSuggestionCache(), 'Suggestion cache cleared')}>Clear cache</Button></Row>
          </>}
          {section === 'about' && <>
            <div className="handwork-about-brand">Handwork<span>Work with your code.</span></div>
            <Row title="Version"><span>{info?.appVersion || 'Loading…'}</span></Row><Row title="Engine"><span>{info ? versionOnly(info.engineVersion) : 'Loading…'}</span></Row><Row title="Platform"><span>{info ? platformLabel(info.platform, info.architecture) : 'Loading…'}</span></Row>
            <Row title="Updates"><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(async () => { setMessage((await api!.checkUpdates()).message); })}>Check for updates</Button></Row>
            <Row title="Help and release notes"><Button size="sm" variant="ghost" disabled={disabled} onClick={() => void run(() => api!.openSettingsTarget('releases'))}>Releases</Button><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.openSettingsTarget('help'))}>Help</Button></Row>
            {api && <RunningWorkSettings api={api} onOpenChat={props.onOpenChat} />}
            <h3>Troubleshooting</h3><p className="handwork-settings-note">Test a failing provider in Models & providers. Reconnect a project that stops responding.</p>
            <Row title="Diagnostics" detail="Versions and settings. No keys, paths, or chats."><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(async () => { await navigator.clipboard.writeText(await api!.diagnostics()); }, 'Diagnostics copied')}>Copy</Button></Row>
            <Row title="Advanced settings" detail="Edit the settings file directly."><Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(() => api!.openSettingsTarget('engineSettings'))}>Open file</Button></Row>
          </>}
        </div>
      </div>
    </section>
  </>}
  <Dialog open={!!confirmation} onOpenChange={value => { if (!value && !pending) setConfirmation(undefined); }}><DialogContent className="handwork-chat-dialog" data-tone={confirmation === 'reset' ? undefined : 'danger'} showCloseButton={!pending}><DialogHeader><HandworkDialogCloth /><DialogTitle>{confirmation === 'discard' ? 'Discard unsaved instructions?' : confirmation === 'reset' ? 'Reset project overrides?' : confirmation === 'attachments' ? 'Remove saved attachments?' : 'Remove additional folder?'}</DialogTitle><DialogDescription>{confirmation === 'discard' ? 'Your unsaved instruction changes will be lost.' : confirmation === 'reset' ? 'This project will use app defaults for its model, mode, and suggestions. Tool permissions and instruction files stay unchanged.' : confirmation === 'attachments' ? 'All saved attachment snapshots will be permanently removed. Attachments referenced by older chats will no longer be available. Chat text stays saved.' : 'After you reconnect, this project can no longer use the folder. No files are deleted.'}</DialogDescription></DialogHeader><DialogFooter><Button variant="ghost" disabled={pending} onClick={() => setConfirmation(undefined)}>Cancel</Button><Button variant={confirmation === 'reset' ? 'default' : 'destructive'} data-dangerous={confirmation === 'reset' ? undefined : ''} disabled={pending} onClick={() => void confirm()}>{confirmation === 'discard' ? 'Discard changes' : confirmation === 'reset' ? 'Reset overrides' : 'Remove'}</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
