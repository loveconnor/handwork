"use client";

import { cachedProviders, cacheProviders, cachedProviderOptions, cacheProviderOptions, visibleProviderOptions } from '@/lib/provider-startup';
import { OptimisticChatUpdates } from '@/lib/optimistic-chat-updates';
import { HoverTooltip } from "@/components/ui/tooltip";
import { startTransition, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HandworkWindowControls } from './HandworkWindowControls';
import HandworkChanges, { ChangesTrigger } from '@/components/site/HandworkChanges';
import { useProjectChanges } from '@/lib/use-project-changes';
import { SidebarNav } from "@/components/ui/sidebar-nav";
import { PromptBar } from "@/components/ui/prompt-bar";
import { LoadingState } from "honestui/ai/loading-state";
import { HandworkConversation } from "@/components/site/HandworkConversation";
import { HandworkApproval } from "@/components/site/HandworkApproval";
import { HandworkGitHub } from '@/components/site/HandworkGitHub';
import { HandworkBrowser } from '@/components/site/HandworkBrowser';
import { HandworkSideChat, setSideChatRunning } from '@/components/site/HandworkSideChat';
import { HandworkTerminalDrawer, type TerminalRun } from '@/components/site/HandworkTerminalDrawer';
import { ProjectActionDialog, ProjectActionsButton, ACTION_ICONS } from '@/components/site/HandworkProjectActions';
import { CloneDialog, NewWorktreeDialog, RemoveWorktreeDialog } from '@/components/site/HandworkWorktrees';
import { HandworkCheckpointDialog, type CheckpointRequest } from '@/components/site/HandworkCheckpoints';
import { HandworkSelectionMenu } from '@/components/site/HandworkSelectionMenu';
import { ReviewNotes } from '@/components/site/HandworkDiff';
import { matchCheckpoints } from '@/lib/checkpoint-match';
import { addToStash, isLargePaste, moveItem, quoteText, readStash, reviewMessage, textAttachment, type DiffComment } from '@/lib/composer-tools';
import { step as stepHistory, visit, type ViewHistory } from '@/lib/chat-history-nav';
import { bindingOf, chordOf, KEY_COMMANDS, resolveKey } from '@/lib/keybindings';
import HandworkTranscript, { type MessageVersion } from "@/components/site/HandworkTranscript";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPopup, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { IconFileText, IconSettings, IconMic, IconPlus, IconClose } from "@/components/atoms/Icons";
import { ComposerOptions, chooseTheme } from "@/components/site/HandworkControls";
import type { BrowserState, Checkpoint, ProjectAction, Worktree, SettingsSnapshot, Attachment, DesktopAPI, SessionResult, ProjectSuggestion, ChatPreference, SavedPrompt, ModelPreferences, RestoreResult, SavedDraft } from "@/lib/desktop-api";
import { useLocalDictation } from '@/lib/use-local-dictation';
import { applyUpdate, availableCommands, configOptions, emptyConversation, withSavedUsage, permissionFromEvent, providerList, record, text, type Command, type ConfigOption, type Conversation, type Entry, type Permission, type ProviderInfo } from "@/lib/desktop-state";
import { chatTitle, isPlaceholderTitle } from '@/electron/chat-title.mjs';
import { mergeSidebarChats, sortChatsByRecency } from '@/lib/chat-order';
import { chatVersionIds, collapseChatVersions, versionPosition, versionTurns } from '@/lib/chat-versions';
import { modelShortcuts, type ModelShortcut } from '@/lib/model-shortcuts';
import { desktopSlashCommands, parseSlashCommand, resolveSlashCommand } from '@/lib/slash-commands.mjs';
import { HandworkSidebarContent } from "@/components/site/HandworkSidebarContent";
import { HandworkCommandPalette, type PaletteAction, type PaletteChoicePage } from "@/components/site/HandworkCommandPalette";
import { HandworkFindBar } from "@/components/site/HandworkFindBar";
import { HandworkPromptLibrary, PromptFillDialog } from "@/components/site/HandworkPromptLibrary";
import { HandworkFileViewer, type FileTarget } from "@/components/site/HandworkFileViewer";
import { HandworkQueue, type QueuedMessage } from "@/components/site/HandworkQueue";
import { mergeQueues, queueCounts, queueKey, readyQueues, restoreQueues, type Queues } from "@/lib/message-queue";
import { planAttachments, stageAttachments, type RejectedFile } from "@/lib/attachment-staging";
import { attentionItems, nextAttention, type AttentionItem, type AttentionKind, type ChatIssue } from "@/lib/attention";
import { adjacentTab, numberedTab, rememberClosed, reopenCandidate } from "@/lib/tab-navigation";
import { actionSubmission } from '@/lib/genui-action';
import { draftKey, splitDrafts } from '@/lib/draft-recovery';
import { queueConfiguration, type ConfigChange } from '@/lib/configuration-queue';
import { HandworkSubscriptionUsage } from '@/components/site/HandworkSubscriptionUsage';
import { HandworkAttachmentTray } from "@/components/site/HandworkAttachmentTray";
import { HandworkMark } from './HandworkMark';
import { HandworkDialogCloth } from "./HandworkDialogCloth";
import { HandworkCloth } from './HandworkCloth';
import { HandworkHeadline, HandworkProjectTab } from './HandworkHeadline';
import { HandworkResume, type ResumeItem } from './HandworkResume';
import { landingLine } from '@/lib/landing-line';
import { projectName } from '@/lib/project-name';
import { sidebarChatTime } from '@/lib/sidebar-chats';
import { HandworkDictation } from './HandworkDictation';
import { HandworkChatDetails } from "@/components/site/HandworkChatDetails";
import { HandworkTabs } from "@/components/site/HandworkTabs";
import { HandworkWorkbench, type EditorContext, type WorkbenchCommand, type WorkbenchRequest } from "@/components/site/HandworkWorkbench";
import { fileUri } from "@/lib/language-servers";
import { HandworkProviderUpdates } from "@/components/site/HandworkProviderUpdates";
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuSeparator, MenuShortcut, MenuGroup, MenuGroupLabel } from "@/components/ui/menu";
import { Sparkles, Search, RefreshCw, RotateCcw, SquarePen, FolderPlus, Folder, MessageSquare, TextSearch, BookText, Bookmark, SquareDashedMousePointer, Paperclip, Settings as SettingsIcon, Download, Activity, GitCompare, Pencil, Cpu, Plug, Gauge, Shield, SunMoon, Archive, ArchiveRestore, Keyboard, History, Star, Info, Hand, CodeXml, Ellipsis, FolderTree, Check, FileCode, TextSelect, GitBranch, CircleAlert, SquareSlash, X, Globe, GitPullRequest, MessagesSquare, SquareTerminal, CalendarClock, Undo2, GitFork, GitBranchPlus, Layers, AlarmClock } from "honestui/icons";
import { isMac, promptSlug, promptVariables, shortcutLabel } from "@/lib/saved-prompts";
import { applyAppearance } from "@/lib/appearance";
import { modelDisplayName } from "@/lib/model-presentation";
import SettingsModal, { type SettingsSection } from "@/components/site/SettingsModal";
import { ResizeHandle, useStoredFlag, useStoredSize } from "@/components/site/HandworkResizeHandle";
import HandworkActivity from "@/components/site/HandworkActivity";
import HandworkUpdate from "@/components/site/HandworkUpdate";
import HandworkCommandReport, { type ReportCommand } from '@/components/site/HandworkCommandReport';
import { HandworkWelcome } from '@/components/site/HandworkWelcome';
import { HandworkOnboarding } from '@/components/site/HandworkOnboarding';
import { HandworkLoom } from '@/components/site/HandworkLoom';
import { HandworkShortcuts } from '@/components/site/HandworkShortcuts';

const tabActions = ['new', 'next', 'previous', 'reopen', 'close', 'attention', 'details', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
type TabAction = typeof tabActions[number];
const isTabAction = (value: string): value is TabAction => (tabActions as readonly string[]).includes(value);

/** Typed after / like the engine's commands, but handled entirely here. */
const DESKTOP_COMMANDS = [
  { name: 'side', description: 'Ask something beside this chat', hint: 'Question' },
  { name: 'btw', description: 'Ask something beside this chat', hint: 'Question' },
  { name: 'fork', description: 'Continue this conversation in a new chat', hint: '' },
  { name: 'browser', description: 'Open a page beside the chat', hint: 'Optional address' },
  { name: 'worktree', description: 'Work in a separate copy of this project', hint: '' },
];
type ToolPanel = '' | 'github' | 'browser' | 'side';
const TOOL_TITLES = { github: 'GitHub', browser: 'Browser', side: 'Side chat' };
const STASH_KEY = 'handwork-stash-v1';

const NO_PROVIDER = "Connect a provider in Settings to start chatting.";
type SavedSession = { id: string; label: string; workspace?: string; updatedAt?: string; turns?: number; pinned?: boolean; archived?: boolean };

/** In the code view the panels meet the title row, so the cloth stays behind it. */
const IDE_CLOTH = { edge: 60, fray: 6, fold: 2 };
const STARTING_TAB = 'starting-chat';
const cleanError = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

function readConversation(snapshot: { title: string; updates: unknown[] }, fallbackTitle: string): Conversation {
  return snapshot.updates.reduce<Conversation>((current, update) => applyUpdate(current, record(update)), { ...emptyConversation(), title: snapshot.title || fallbackTitle });
}

/** The window width, in CSS pixels, at and below which the sidebar folds to its rail on its own. */
const NARROW_WINDOW = 980;
const sidebarCacheKey = 'handwork-sidebar-v1';
function cachedSidebar(): { projects: string[]; sessions: SavedSession[] } {
  try {
    const value = JSON.parse(localStorage.getItem(sidebarCacheKey) || 'null');
    if (Array.isArray(value?.projects) && value.projects.every((item: unknown) => typeof item === 'string') && Array.isArray(value.sessions) && value.sessions.every((item: SavedSession) => item && typeof item.id === 'string' && typeof item.label === 'string')) return value;
  } catch { /* An unavailable or stale cache never blocks startup. */ }
  return { projects: [], sessions: [] };
}

/** Honest AI application frame backed by the native Handwork ACP engine. */
export default function HandworkHarness() {
  const [initialSidebar] = useState(cachedSidebar);
  const [api, setApi] = useState<DesktopAPI>();
  const [preferences, setPreferences] = useState<SettingsSnapshot>();
  const [startupReady, setStartupReady] = useState(false);
  const startupChat = useRef<SavedSession | undefined>(undefined);
  const initialHistoryRefresh = useRef(true);
  function receivePreferences(value: SettingsSnapshot) { setPreferences(value); applyAppearance(value.app); }
  const [workspace, setWorkspace] = useState("");
  const [suggestionState, setSuggestionState] = useState<{ key: string; items: ProjectSuggestion[]; status: "loading" | "ready" | "failed" }>({ key: "", items: [], status: "ready" });
  const [suggestionRetry, setSuggestionRetry] = useState(0);
  const [projects, setProjects] = useState<string[]>(initialSidebar.projects);
  const [autoConnect, setAutoConnect] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState("");
  /** The first-run welcome covers the window. `?onboarding` shows it in a browser preview. */
  const [onboarding, setOnboarding] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('onboarding'));
  const [sessionId, setSessionId] = useState("");
  const [conversation, setConversation] = useState<Conversation>(emptyConversation);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [palettePage, setPalettePage] = useState('');
  const [reportCommand, setReportCommand] = useState<ReportCommand>();
  const [settingsSection, setSettingsSection] = useState<SettingsSection>();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [modelPreferences, setModelPreferences] = useState<ModelPreferences>();
  const [prompts, setPrompts] = useState<SavedPrompt[]>([]);
  const [library, setLibrary] = useState<{ open: boolean; draft?: string }>({ open: false });
  const [fillingPrompt, setFillingPrompt] = useState<SavedPrompt>();
  const [find, setFind] = useState({ open: false, query: "", focus: 0 });
  const [capturing, setCapturing] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState<{ text: string; attachments: Attachment[] }>();
  const [viewingFile, setViewingFile] = useState<FileTarget>();
  // An action shown beside a notice, valid only while that notice is visible.
  const [noticeAction, setNoticeAction] = useState<{ notice: string; label: string; run: () => void }>();
  const [failedPrompt, setFailedPrompt] = useState<{ session: string; text: string; files: Attachment[]; error: string }>();
  const [queues, setQueues] = useState<Queues>({});
  const [pausedQueues, setPausedQueues] = useState<Set<string>>(new Set());
  // Queues saved before a restart, until the person resumes or changes them.
  const [restoredQueues, setRestoredQueues] = useState<Set<string>>(new Set());
  const queuesRef = useRef<Queues>({});
  queuesRef.current = queues;
  const savedQueues = useRef(new Map<string, string>());
  const queuesLoaded = useRef(false);
  const [chatRequest, setChatRequest] = useState<string>();
  // Tab and chat actions from the app menu, handled with the current state.
  const [tabRequest, setTabRequest] = useState<{ action: TabAction; at: number }>();
  const lastTabAction = useRef<{ action: string; at: number }>({ action: '', at: 0 });
  const savedDrafts = useRef(new Map<string, string>());
  const pendingDraft = useRef<{ id: string; text: string; files: Attachment[] | null; key: string }>(undefined);
  const [recoveredDrafts, setRecoveredDrafts] = useState<SavedDraft[]>([]);
  const [recoveringDraft, setRecoveringDraft] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState<{ session: string; key: string }>();
  // Actions stored with a notice run against the newest chat state, not the state when they were created.
  const latest = useRef<{ retryLast: () => Promise<void>; openVersion: (id: string) => void }>({ retryLast: async () => {}, openVersion: () => {} });
  const activeWorkspace = useRef("");
  const [sessions, setSessions] = useState<SavedSession[]>(initialSidebar.sessions);
  const [tabs, setTabs] = useState<SavedSession[]>([]);
  const [options, setOptions] = useState<ConfigOption[]>(cachedProviderOptions);
  const [commands, setCommands] = useState<Command[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [chatPreferences, setChatPreferences] = useState<Record<string, ChatPreference>>({});
  const chatUpdates = useRef(new OptimisticChatUpdates());
  const removedChats = useRef(new Set<string>());
  const deletingChats = useRef(new Set<string>());
  const [chatAction, setChatAction] = useState<{ kind: "rename" | "delete"; chat: SavedSession }>();
  const [projectToDelete, setProjectToDelete] = useState<string>();
  const [chatName, setChatName] = useState("");
  const [savingChat, setSavingChat] = useState(false);
  const [chatActionError, setChatActionError] = useState("");
  const [runningSessions, setRunningSessions] = useState<Set<string>>(new Set());
  const running = useRef(new Set<string>());
  const busy = runningSessions.has(sessionId);
  const drafts = useRef(new Map<string, { text: string; files: Attachment[] }>());
  const permissionCache = useRef(new Map<string, Permission[]>());
  const [unreadSessions, setUnreadSessions] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState(false);
  const [picking, setPicking] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // A notice is a passing confirmation: it fades on its own, given longer when it is long or offers an action.
  useEffect(() => {
    if (!notice) return;
    // A short confirmation ("Response copied.") is gone in about 2.5s; longer text gets up to 8s, and one with an action longer still.
    const delay = noticeAction?.notice === notice ? Math.min(12000, 8000 + notice.length * 45) : Math.min(8000, 2500 + Math.max(0, notice.length - 24) * 45);
    const timer = setTimeout(() => { setNotice(current => current === notice ? "" : current); setNoticeAction(current => current?.notice === notice ? undefined : current); }, delay);
    return () => clearTimeout(timer);
  }, [notice, noticeAction]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNavHost, setSettingsNavHost] = useState<HTMLDivElement | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  // Files read asynchronously are checked against what is attached when they arrive.
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  // Files that could not be added to the composer, each with its reason.
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFile[]>([]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Failed and interrupted replies per chat, until the chat sends again or the person dismisses them.
  const [chatIssues, setChatIssues] = useState<Record<string, ChatIssue>>({});
  // Background approvals and recovery live in refs; this re-renders the attention view when they change.
  const [, setBackgroundVersion] = useState(0);
  const [attentionFocus, setAttentionFocus] = useState<{ id: string; kind: AttentionKind }>();
  const closedTabs = useRef<SavedSession[]>([]);
  const [narrowSidebar, setNarrowSidebar] = useState(false);
  const [narrowSidebarOpen, setNarrowSidebarOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  // The window can already be full screen when the page loads, as after a reload, and then no
  // state event arrives; asking keeps the room for the traffic lights only while they show.
  useEffect(() => {
    let active = true;
    void api?.windowAction?.('state').then(state => { if (active && state) { setFullscreen(state.fullscreen); setMaximized(state.maximized); } }).catch(() => {});
    return () => { active = false; };
  }, [api]);
  const [providers, setProviders] = useState<ProviderInfo[]>(cachedProviders);
  const [providersReady, setProvidersReady] = useState(false);
  const [busyProvider, setBusyProvider] = useState("");
  const [providerError, setProviderError] = useState("");
  // Activity opens when asked for, never on its own when a reply uses tools.
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityRequested, setActivityRequested] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  // One tool at a time shares the side panel's place with Files, Changes and Activity.
  const [toolPanel, setToolPanel] = useState<ToolPanel>('');
  const [browser, setBrowser] = useState<BrowserState>({ active: null, tabs: [] });
  const [sideSeed, setSideSeed] = useState<{ text: string; at: number; send?: boolean }>();
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalRun, setTerminalRun] = useState<TerminalRun>();
  const [projectActions, setProjectActions] = useState<{ workspace: string; actions: ProjectAction[] }>({ workspace: '', actions: [] });
  const [actionsVersion, setActionsVersion] = useState(0);
  const [editingAction, setEditingAction] = useState<{ action?: ProjectAction }>();
  const [worktrees, setWorktrees] = useState<Worktree[]>([]);
  const places = [...projects, ...worktrees.filter(item => !item.missing).map(item => item.path)];
  const [worktreeProject, setWorktreeProject] = useState<string>();
  const [removingWorktree, setRemovingWorktree] = useState<Worktree>();
  const [cloning, setCloning] = useState(false);
  const [cloneStep, setCloneStep] = useState('');
  const [checkpoints, setCheckpoints] = useState<{ session: string; items: Checkpoint[] }>({ session: '', items: [] });
  const [checkpointVersion, setCheckpointVersion] = useState(0);
  const [checkpointRequest, setCheckpointRequest] = useState<CheckpointRequest>();
  const [notes, setNotes] = useState<DiffComment[]>([]);
  const [stash, setStash] = useState(() => { try { return readStash(localStorage.getItem(STASH_KEY)); } catch { return []; } });
  const [nextPrompt, setNextPrompt] = useState({ session: '', text: '' });
  const [lookup, setLookup] = useState<'mention' | 'reference' | ''>('');
  const [lookupText, setLookupText] = useState('');
  const [projectFiles, setProjectFiles] = useState<{ workspace: string; files: string[] }>({ workspace: '', files: [] });
  const [references, setReferences] = useState<{ workspace: string; items: { number: number; title: string; url: string; pull: boolean }[] }>({ workspace: '', items: [] });
  const [draftPrompt, setDraftPrompt] = useState<{ text: string; project: string }>();
  const viewHistory = useRef<ViewHistory>({ ids: [], index: -1 });
  const recall = useRef<{ index: number; text: string }>({ index: -1, text: '' });
  const plainPaste = useRef(0);
  // A reply stopped to send a queued message at once must not pause the queue it is making way for.
  const interrupting = useRef(new Set<string>());
  const [workbenchRequest, setWorkbenchRequest] = useState<WorkbenchRequest>();
  const reviewPanel = useRef<HTMLElement>(null);
  const [reviewWidth, setReviewWidth] = useStoredSize('handwork.reviewPanelWidth');
  // The IDE view puts the project's code first, with the chat in a column beside it.
  const [ideRequested, setIdeRequested] = useStoredFlag('handwork.ideView');
  const [ideChat, setIdeChat] = useState(true);
  // The IDE view moves the file tree into the app sidebar and the open files into the title row.
  // Collapsed, the sidebar hides the tree; pointing at its rail floats it over the code until the pointer leaves.
  const [ideTreeHost, setIdeTreeHost] = useState<HTMLElement | null>(null);
  const [ideTabsHost, setIdeTabsHost] = useState<HTMLElement | null>(null);
  const [ideActionsHost, setIdeActionsHost] = useState<HTMLElement | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarPeek, setSidebarPeek] = useState(false);
  // It came out over the panel, so it goes back over the panel too.
  const [sidebarFloat, setSidebarFloat] = useState(false);
  // Keeping a floating sidebar slides the page aside to meet it.
  const [docking, setDocking] = useState(false);
  useEffect(() => { if (!docking) return; const timer = window.setTimeout(() => setDocking(false), 520); return () => window.clearTimeout(timer); }, [docking]);
  const [ideAction, setIdeAction] = useState<{ action: string; at: number }>();
  // The file and selection being worked on go with each message from the IDE view, until set aside.
  const [editorContext, setEditorContext] = useState<EditorContext | null>(null);
  const [contextSetAside, setContextSetAside] = useState('');
  // Each finished reply has the workbench read its open files again, to show what the agent changed.
  const [replies, setReplies] = useState(0);
  const peekTimer = useRef<number | undefined>(undefined);
  const [ideSideWidth, setIdeSideWidth] = useStoredSize('handwork.ideSideWidth');
  const workspaceBody = useRef<HTMLDivElement>(null);
  useEffect(() => { if (changesOpen) reviewPanel.current?.focus(); }, [changesOpen]);
  const activeSession = useRef("");
  const lock = useRef(false);
  const operation = useRef(0);
  const chatCache = useRef(new Map<string, Conversation>());
  const historyReplay = useRef<{ id: string; conversation: Conversation } | undefined>(undefined);
  const [historyPreview, setHistoryPreview] = useState<{ id: string; conversation: Conversation }>();
  const [pendingChat, setPendingChat] = useState<SavedSession>();
  const [firstMessage, setFirstMessage] = useState<{ text: string; files: Attachment[]; context: Attachment[]; request: SavedSession }>();
  // The version a switch started from: it stays on screen until the other one is ready.
  const [versionFrom, setVersionFrom] = useState<string>();
  const versionFade = useRef(false);
  const pendingChatRef = useRef<SavedSession | undefined>(undefined);
  const [navigating, setNavigating] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const dictation = useLocalDictation({ api, composerKey: `${pendingChat?.id ?? sessionId}:${workspace}:${working}:${navigating}`, onText: text => setDraft(current => current.trim() ? `${current.trimEnd()} ${text}` : text), onError: setError });
  const configPending = useRef(false);
  const configVersion = useRef(0);
  const configTail = useRef<Promise<boolean>>(Promise.resolve(true));
  const confirmedOptions = useRef<ConfigOption[]>([]);
  const providerOptions = useRef(new Map<string, ConfigOption[]>());

  useEffect(() => {
    // Below this width the sidebar steps back to its rail on its own, and opening it floats it over
    // the chat as a sheet. The open or closed choice made on a wide window is kept for when it is wide again.
    const media = window.matchMedia(`(max-width: ${NARROW_WINDOW}px)`);
    const update = () => { setNarrowSidebar(media.matches); setNarrowSidebarOpen(false); };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // The floating sheet leaves when the person looks elsewhere: a click outside it, or Escape.
  useEffect(() => {
    if (!narrowSidebar || !narrowSidebarOpen) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest || target.closest('.handwork-sidebar, [data-slot="sidebar-toggle"], [role="menu"], [role="dialog"], [role="alertdialog"], [data-base-ui-portal], [data-floating-ui-portal]')) return;
      setNarrowSidebarOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      setNarrowSidebarOpen(false);
    };
    // A file opened from the tree in the sheet is what the person came for: the sheet steps aside for it.
    const opened = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('.handwork-sidebar .handwork-tree-row[data-kind="file"]')) setNarrowSidebarOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('click', opened);
    window.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('click', opened); window.removeEventListener('keydown', escape); };
  }, [narrowSidebar, narrowSidebarOpen]);

  function rememberOptions(next: ConfigOption[]) {
    confirmedOptions.current = next;
    cacheProviderOptions(next);
    const provider = next.find(option => option.id === 'provider')?.currentValue;
    if (provider) providerOptions.current.set(provider, next);
  }

  useEffect(() => {
    if (!sessionId || working) return;
    chatCache.current.delete(sessionId);
    chatCache.current.set(sessionId, conversation);
    if (chatCache.current.size > 20) {
      const evict = [...chatCache.current.keys()].find(id => id !== sessionId && !running.current.has(id));
      if (evict) chatCache.current.delete(evict);
    }
  }, [conversation, sessionId, working]);

  function markChatRead(id: string) {
    setUnreadSessions(current => {
      if (!current.has(id)) return current;
      const next = new Set(current); next.delete(id); return next;
    });
    if (chatPreferences[id]?.unread) void updateChatVersions(id, { unread: false }).catch(() => {});
  }

  // Draft ownership follows the selected tab immediately, even while the engine
  // is finishing an older load. Loading must never clear text typed meanwhile.
  function selectChatDraft(id: string) {
    drafts.current.set(pendingChatRef.current?.id ?? sessionId, { text: draft, files: attachments });
    const saved = drafts.current.get(id);
    setDraft(saved?.text ?? ''); setAttachments(saved?.files ?? []); setRejectedFiles([]);
  }

  function openChat(chat: SavedSession) {
    if (!api || picking || removedChats.current.has(chat.id)) return;
    selectChatDraft(chat.id);
    markChatRead(chat.id);
    // The tab appears as soon as the chat is chosen, not when its history finishes loading.
    setTabs(current => current.some(tab => tab.id === chat.id) ? current : [...current, { id: chat.id, label: chat.label, workspace: chat.workspace, updatedAt: chat.updatedAt }]);
    if (chat.id === sessionId && !working && !navigating) {
      pendingChatRef.current = undefined;
      setPendingChat(undefined);
      return;
    }
    pendingChatRef.current = chat;
    setPendingChat(chat);
    setError(""); setNotice("");
    if (!chatCache.current.has(chat.id) && api.readSession) {
      void api.readSession(chat.id).then(result => {
        const snapshot = readConversation(result, chat.label);
        // A live response owns its in-memory transcript. Disk history may lag it.
        if (running.current.has(chat.id) || chatCache.current.has(chat.id) || pendingChatRef.current?.id !== chat.id) return;
        chatCache.current.set(chat.id, snapshot);
        if (pendingChatRef.current?.id === chat.id) {
          setHistoryPreview({ id: chat.id, conversation: snapshot });
          if (activeSession.current === chat.id) setConversation(snapshot);
        }
      }).catch(() => { /* The authoritative load reports missing or unreadable history. */ });
    }
  }

  // A blank id queues a fresh chat without waiting for an older tab load.
  function openNewTab(project = '') {
    if (!api || picking) return;
    selectChatDraft('');
    const requested = { id: '', label: 'New chat', workspace: project };
    pendingChatRef.current = requested;
    setPendingChat(requested);
    setError(''); setNotice('');
  }

  useEffect(() => {
    if (!pendingChat || !api || working || configuring || navigating || picking || lock.current) return;
    const requested = pendingChat;
    setNavigating(true);
    void (async () => {
      if ((requested.workspace ?? '') !== activeWorkspace.current) {
        const selected = requested.workspace ? await api.selectProject(requested.workspace) : await api.selectChat();
        activeWorkspace.current = selected.path;
        setWorkspace(selected.path);
      }
      if (pendingChatRef.current === requested) await sessionAction(requested.id ? 'load' : requested.workspace ? 'project' : 'chat', requested.id || requested.workspace, requested);
    })().catch(cause => {
      if (pendingChatRef.current === requested) setError(cause instanceof Error ? cause.message : String(cause));
    }).finally(() => {
      if (pendingChatRef.current === requested) {
        pendingChatRef.current = undefined;
        setPendingChat(undefined);
      }
      setNavigating(false);
    });
    // Session operations are serialized; the newest selection stays visible while they finish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingChat, api, working, configuring, navigating, busy, picking]);

  useEffect(() => {
    const bridge = window.handwork;
    setApi(bridge);
    if (!bridge) return;
    void refreshProviders(bridge);
    bridge.listPrompts?.().then(setPrompts).catch(cause => setNotice(cause instanceof Error ? cause.message : String(cause)));
    // Model shortcuts are optional; without them the picker lists every model as before.
    bridge.getModelPreferences?.().then(setModelPreferences).catch(() => {});
    let mounted = true;
    void Promise.all([bridge.listProjects(), bridge.getSettings?.(), bridge.getStartup?.(), bridge.getUpdateDrafts?.().catch(() => { setNotice('Saved update drafts could not be restored.'); return []; }), bridge.listDrafts?.().catch(() => []), bridge.listQueues?.().catch(() => { setNotice('Queued messages from your last session could not be restored.'); return []; }), bridge.listWorktrees?.().catch(() => []), bridge.browserState?.().catch(() => undefined)]).then(async ([paths, saved, startup, updateDrafts, savedDraftList, savedQueueList, copies, pages]) => {
      if (!mounted) return;
      const restoredQueue = restoreQueues(savedQueueList ?? []);
      savedQueues.current = restoredQueue.keys;
      queuesLoaded.current = true;
      if (restoredQueue.count) { setQueues(restoredQueue.queues); setPausedQueues(restoredQueue.paused); setRestoredQueues(new Set(restoredQueue.paused)); }
      // Keep every original until it has been moved durably to an open chat.
      const known = new Set([...(startup?.tabs ?? []).map(tab => tab.id), ...initialSidebar.sessions.map(session => session.id)]);
      for (const entry of savedDraftList ?? []) {
        savedDrafts.current.set(entry.id, draftKey(entry.text, entry.files));
        drafts.current.set(entry.id, { text: entry.text, files: entry.files });
      }
      setRecoveredDrafts(splitDrafts(savedDraftList ?? [], known).orphans);
      for (const entry of updateDrafts ?? []) drafts.current.set(entry.id, { text: entry.text, files: entry.files });
      setProjects(paths);
      setWorktrees(copies ?? []);
      if (pages) setBrowser(pages);
      const places = [...paths, ...(copies ?? []).filter(copy => !copy.missing).map(copy => copy.path)];
      if (saved) {
        if (!saved.initialized) {
          const legacy = localStorage.getItem('bui-theme');
          if (legacy === 'light' || legacy === 'dark') saved = await bridge.updateSettings('app', { theme: legacy });
        }
        if (!mounted) return;
        receivePreferences(saved);
        if (!saved.app.onboarded) {
          // Someone who already has projects or chats came from a version without the welcome.
          const returning = paths.length > 0 || (startup?.tabs.length ?? 0) > 0 || initialSidebar.sessions.length > 0;
          if (returning) void bridge.updateSettings('app', { onboarded: true }).then(receivePreferences).catch(() => {});
          else setOnboarding(true);
        }
      }
      const restored = saved?.app.restoreChats && startup ? startup.tabs.filter(tab => tab.workspace === '' || places.includes(tab.workspace)) : [];
      const active = startup?.active ? restored.find(tab => tab.id === startup.active) || restored[0] : undefined;
      if (restored.length) setTabs(restored);
      startupChat.current = active;
      const selected = active?.workspace ?? '';
      activeWorkspace.current = selected;
      setWorkspace(selected);
      setAutoConnect(selected);
    }).catch(cause => { if (mounted) setError(String(cause)); });
    const unsubscribe = bridge.onEvent(event => {
      const params = record(event.params);
      if (event.method === 'desktop/settings') { receivePreferences(event.params as SettingsSnapshot); return; }
      if (event.method === 'desktop/suggestions-cleared') { setSuggestionState({ key: '', items: [], status: 'ready' }); setSuggestionRetry(value => value + 1); return; }
      if (event.method === 'desktop/open-settings') { setSettingsOpen(true); return; }
      if (event.method === 'desktop/open-shortcuts') { setShortcutsOpen(true); return; }
      if (event.method === 'desktop/models') { setModelPreferences(event.params as ModelPreferences); return; }
      if (event.method === 'desktop/open-chat') { setChatRequest(text(params.sessionId)); return; }
      if (event.method === 'desktop/chat-usage') { const id = text(params.sessionId); if (id) setChatPreferences(current => ({ ...current, [id]: { ...current[id], usage: params.usage as ChatPreference['usage'] } })); return; }
      if (event.method === 'desktop/tab') { const action = text(params.action); if (isTabAction(action)) setTabRequest({ action, at: Date.now() }); return; }
      if (event.method === 'desktop/quick-prompt') { setQuickPrompt({ text: text(params.text), attachments: Array.isArray(params.attachments) ? params.attachments as Attachment[] : [] }); return; }
      if (event.method === 'desktop/worktrees') { void bridge.listWorktrees().then(setWorktrees).catch(() => {}); return; }
      if (event.method === 'desktop/checkpoint') { setCheckpointVersion(value => value + 1); return; }
      if (event.method === 'desktop/browser') { setBrowser(event.params as BrowserState); return; }
      if (event.method === 'desktop/clone') { setCloneStep(text(params.step)); return; }
      if (event.method === 'desktop/draft-prompt') { setDraftPrompt({ text: text(params.text), project: text(params.project) }); return; }
      if (event.method === 'desktop/background-run') { const id = text(params.sessionId); if (id) followBackground(bridge, id, params.running === true, text(params.text), text(params.title), params.side === true); return; }
      if (event.method === "desktop/notice") { setNotice(text(params.message)); return; }
      if (event.method === "desktop/ide") { setIdeAction({ action: text(params.action), at: Date.now() }); return; }
      if (event.method === "window/state") { setFullscreen(params.fullscreen === true); setMaximized(params.maximized === true); return; }
      if (event.method === "engine/error") {
        const failedSession = text(params.sessionId);
        if (failedSession && failedSession !== activeSession.current) {
          permissionCache.current.delete(failedSession);
          setUnreadSessions(current => new Set(current).add(failedSession));
          return;
        }
        setError(text(params.message) || "Handwork lost its connection to this project. Reopen the project to reconnect.");
        setPermissions([]);
        setSessionId("");
        activeSession.current = "";
        return;
      }
      const eventSession = text(params.sessionId);
      if (eventSession && eventSession !== activeSession.current) {
        if (event.method === 'session/update') {
          chatCache.current.set(eventSession, applyUpdate(chatCache.current.get(eventSession) ?? emptyConversation(), record(params.update)));
          // Recovery state decides whether a background chat needs attention.
          if (record(params.update).sessionUpdate === 'session_info_update') setBackgroundVersion(value => value + 1);
        } else if (event.method === 'session/request_permission') {
          const permission = permissionFromEvent(record(event));
          if (permission) permissionCache.current.set(eventSession, [...(permissionCache.current.get(eventSession) ?? []).filter(p => p.id !== permission.id), permission]);
          setUnreadSessions(current => new Set(current).add(eventSession));
          setBackgroundVersion(value => value + 1);
        } else if (event.method === 'engine/permissions_cleared') { permissionCache.current.delete(eventSession); setBackgroundVersion(value => value + 1); }
        return;
      }
      if (event.method === "session/update") {
        const update = record(params.update);
        if (historyReplay.current?.id === eventSession) {
          historyReplay.current.conversation = applyUpdate(historyReplay.current.conversation, update);
        } else setConversation(current => applyUpdate(current, update));
        if (update.sessionUpdate === "config_option_update" && !configPending.current) {
          const next = configOptions(update.configOptions);
          rememberOptions(next); setOptions(next);
        }
        if (update.sessionUpdate === "available_commands_update") setCommands(availableCommands(update.availableCommands));
      } else if (event.method === "session/request_permission") {
        const permission = permissionFromEvent(record(event));
        if (permission) setPermissions(current => [...current.filter(p => p.id !== permission.id), permission]);
      } else if (event.method === "engine/permissions_cleared") {
        setPermissions([]);
      }
    });
    const settingsError = (event: Event) => setError((event as CustomEvent<string>).detail);
    window.addEventListener('handwork:settings-error', settingsError);
    return () => { mounted = false; unsubscribe(); window.removeEventListener('handwork:settings-error', settingsError); };
  }, []);

  const titlePrompt = conversation.entries.find(entry => entry.kind === 'user')?.text || '';
  useEffect(() => {
    if (!sessionId) return;
    setTabs(current => current.map(tab => tab.id === sessionId ? { ...tab, label: chatTitle(conversation.title, titlePrompt) } : tab));
  }, [conversation.title, titlePrompt, sessionId]);
  useEffect(() => {
    if (!api || autoConnect === undefined) return;
    setAutoConnect(undefined);
    void (async () => {
      const restore = startupChat.current; startupChat.current = undefined;
      if (restore) {
        const selected = autoConnect ? await api.selectProject(autoConnect) : await api.selectChat();
        activeWorkspace.current = selected.path;
        setWorkspace(selected.path);
        if (!pendingChatRef.current) openChat(restore);
      } else await sessionAction('chat');
    })().catch(cause => setError(cause instanceof Error ? cause.message : String(cause))).finally(() => setStartupReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, autoConnect]);

  useEffect(() => {
    if (!api?.saveStartup || !startupReady || working || navigating || !sessionId) return;
    const timeout = setTimeout(() => {
      // Empty native sessions are discarded on shutdown and cannot be restored.
      const savedTabs = tabs.filter(tab => (chatCache.current.get(tab.id)?.entries.length || sessions.some(session => session.id === tab.id && session.turns !== 0)) && tab.workspace !== undefined && (tab.workspace === '' || places.includes(tab.workspace))).slice(-30).map(tab => ({ id: tab.id, label: tab.label, workspace: tab.workspace! }));
      void api.saveStartup({ tabs: savedTabs, active: savedTabs.some(tab => tab.id === sessionId) ? sessionId : '' }).catch(cause => setError(String(cause)));
    }, 250);
    return () => clearTimeout(timeout);
  }, [api, startupReady, tabs, projects, worktrees, sessionId, working, navigating, conversation.entries.length, sessions]);

  async function refreshSessions(bridge: DesktopAPI) {
    const workspace = activeWorkspace.current;
    const revision = chatUpdates.current.revision;
    const result = record(await bridge.listSessions());
    if (activeWorkspace.current !== workspace || revision !== chatUpdates.current.revision) return;
    setChatPreferences(chatUpdates.current.merge(record(result.preferences) as Record<string, ChatPreference>));
    if (Array.isArray(result.sessions)) setSessions(result.sessions.map(item => {
      const session = record(item);
      const updatedAt = text(session.updatedAt);
      const turns = typeof session.turns === "number" ? session.turns : undefined;
      return { workspace: typeof session.cwd === 'string' ? session.cwd : workspace, id: text(session.sessionId), label: chatTitle(text(session.title)), updatedAt, turns, pinned: session.pinned === true, archived: session.archived === true };
    // Sessions that never received a message stay out of the list unless they are open in a tab.
    }).filter(session => session.id && session.turns !== 0 && !removedChats.current.has(session.id)));
  }
  useEffect(() => {
    if (!startupReady) return;
    try { localStorage.setItem(sidebarCacheKey, JSON.stringify({ projects, sessions })); } catch { /* Storage is optional. */ }
  }, [startupReady, projects, sessions]);

  async function refreshProviders(bridge: DesktopAPI) {
    try { const next = providerList(await bridge.listProviders()); cacheProviders(next); setProviders(next); setProvidersReady(true); setProviderError(""); }
    catch (cause) { setProvidersReady(false); setProviderError(cause instanceof Error ? cause.message : String(cause)); }
  }
  useEffect(() => {
    if (api && settingsOpen) void refreshProviders(api);
  }, [api, settingsOpen]);
  /** Switch the active provider (used for keyless providers such as a local Ollama). */
  async function useProvider(id: string) {
    if (provider) await configure(provider.id, id);
  }
  /** Connect, sign in, or disconnect a provider, then refresh what the picker may offer. */
  async function providerAction(kind: "connect" | "signIn" | "disconnect", id: string, apiKey = "") {
    if (!api) return;
    setBusyProvider(id); setProviderError("");
    try {
      const result = kind === "connect" ? await api.connectProvider(id, apiKey) : kind === "disconnect" ? await api.disconnectProvider(id) : (await api.signInProvider(id), await api.listProviders());
      const nextProviders = providerList(result);
      cacheProviders(nextProviders);
      setProviders(nextProviders);
      setProvidersReady(true);
      if (!activeSession.current && kind !== "disconnect") await sessionAction("chat");
    } catch (cause) { setProviderError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusyProvider(""); }
  }
  function acceptSession(result: SessionResult, created = false) {
    activeSession.current = result.sessionId;
    setSessionId(result.sessionId);
    const next = configOptions(result.configOptions);
    setCommands(availableCommands(result.availableCommands));
    rememberOptions(next); setOptions(next);
    setTabs(current => current.some(tab => tab.id === result.sessionId) ? current : [...current, { id: result.sessionId, label: "New chat", workspace: activeWorkspace.current, updatedAt: created ? new Date().toISOString() : undefined }]);
  }
  /** A scheduled task or side chat replies without being on screen; it is followed like any other chat. */
  function followBackground(bridge: DesktopAPI, id: string, active: boolean, prompt = '', title = '', side = false) {
    setSideChatRunning(id, active);
    if (side) setChatPreferences(current => current[id]?.side === undefined ? { ...current, [id]: { ...current[id], side: true, ...(title ? { title } : {}) } } : current);
    if (active) {
      running.current.add(id);
      if (prompt) chatCache.current.set(id, { ...(chatCache.current.get(id) ?? { ...emptyConversation(), title: title || 'New chat' }), entries: [...(chatCache.current.get(id)?.entries ?? []), { id: `local-${crypto.randomUUID()}`, kind: 'user', text: prompt }] });
    } else {
      running.current.delete(id); permissionCache.current.delete(id);
      if (activeSession.current === id) setPermissions([]);
      else if (!side) setUnreadSessions(current => new Set(current).add(id));
    }
    setRunningSessions(new Set(running.current));
    void refreshSessions(bridge).catch(() => {});
  }
  async function sessionAction(action: "open" | "connect" | "new" | "load" | "chat" | "project", id?: string, requested?: SavedSession) {
    if (configPending.current) await configTail.current;
    const superseded = () => !!requested && pendingChatRef.current !== requested;
    if (!api || lock.current || superseded()) return;
    dictation.cancel();
    lock.current = true;
    setError(""); setNotice("");
    if (!requested) drafts.current.set(activeSession.current, { text: draft, files: attachments });
    if (activeSession.current) {
      chatCache.current.set(activeSession.current, conversation);
      permissionCache.current.set(activeSession.current, permissions);
    }
    try {
      if (action === "open") {
        setPicking(true);
        const selected = await api.chooseWorkspace();
        setPicking(false);
        if (!selected) return;
        activeWorkspace.current = selected.path;
        setWorkspace(selected.path);
        setProjects(await api.listProjects());
      }
      if (action === "connect" || action === "project") {
        const selected = id || workspace ? await api.selectProject(id || workspace) : await api.selectChat();
        activeWorkspace.current = selected.path;
        setWorkspace(selected.path);
      }
      if (action === 'chat') { activeWorkspace.current = ''; setWorkspace(''); }
      setWorking(true);
      // session/load streams its history before the response arrives.
      activeSession.current = action === "load" ? id! : "";
      setSessionId("");
      const cached = action === 'load' && id ? chatCache.current.get(id) : undefined;
      const initial = cached ?? { ...emptyConversation(), title: action === "load" ? sessions.find(session => session.id === id)?.label ?? tabs.find(tab => tab.id === id)?.label ?? "Chat" : "New chat" };
      setConversation(initial);
      if (action === 'load' && !running.current.has(id!)) historyReplay.current = { id: id!, conversation: { ...emptyConversation(), title: initial.title } };
      setPermissions(action === 'load' ? permissionCache.current.get(id!) ?? [] : []);
      const savedDraft = action === 'load' ? drafts.current.get(id!) : undefined;
      if (!requested) { setDraft(savedDraft?.text ?? ''); setAttachments(savedDraft?.files ?? []); setRejectedFiles([]); }
      const result = action === "load" ? await api.loadSession(id!) : action === "chat" ? await api.newChat() : action === "new" || action === "project" ? await api.newSession() : await api.connect();
      // A close or another selection can happen while the engine is loading.
      // Keep its result out of the UI, especially acceptSession's open-tab list.
      if (superseded()) return;
      if (action === 'load') {
        const replay = historyReplay.current;
        if (replay && result.historyReplayed !== false) {
          chatCache.current.set(id!, replay.conversation);
          setConversation(replay.conversation);
        } else {
          const retained = chatCache.current.get(id!) ?? readConversation(await api.readSession(id!), initial.title);
          if (superseded()) return;
          chatCache.current.set(id!, retained);
          setConversation(retained);
        }
      }
      acceptSession(result, action !== 'load');
      if (requested?.id === '') drafts.current.delete('');
      if (api.getSettings) void api.getSettings().then(receivePreferences).catch(() => {});
      if (action !== "load" || initialHistoryRefresh.current) {
        initialHistoryRefresh.current = false;
        void refreshSessions(api).catch(() => {});
      }
      if (!providersReady) void refreshProviders(api);
    } catch (cause) {
      if (superseded()) return;
      const message = cause instanceof Error ? cause.message : String(cause);
      if (!activeSession.current && /needs a .*subscription login/.test(message)) {
        setError(NO_PROVIDER);
        // A new chat's own page connects one; a saved chat has to send you to Settings.
        if (id) { setSettingsSection('models'); setSettingsOpen(true); }
      } else setError(message);
    }
    finally { historyReplay.current = undefined; lock.current = false; setWorking(false); setPicking(false); }
  }
  async function prepareUpdateRestart() {
    const snapshot = new Map(drafts.current);
    snapshot.set(activeSession.current, { text: draft, files: attachments });
    if (api) await api.saveStartup({ tabs: tabs.map(tab => ({ id: tab.id, label: tab.label, workspace: tab.workspace ?? '' })), active: tabs.some(tab => tab.id === activeSession.current) ? activeSession.current : '' });
    return [...snapshot].filter(([, value]) => value.text || value.files.length).map(([id, value]) => ({ id, ...value }));
  }
  /** Adds files that fit; every file that does not is listed with its reason. */
  function stageFiles(incoming: Attachment[], rejected: RejectedFile[] = []) {
    const staged = stageAttachments(attachmentsRef.current, incoming);
    attachmentsRef.current = staged.files;
    setAttachments(staged.files);
    setRejectedFiles([...rejected, ...staged.rejected]);
  }
  /** Dropped files retain their bytes; the backend prepares native file targets. */
  async function stageDroppedFiles(files: File[]) {
    setError("");
    // Sizes and the file limit are checked before anything is read.
    const plan = planAttachments(attachmentsRef.current, files.map(file => ({ name: file.name, size: file.size })));
    const staged: Attachment[] = [];
    const unreadable: RejectedFile[] = [];
    for (const index of plan.accepted) {
      const file = files[index];
      try {
        const url = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
        staged.push({ name: file.name, mimeType: file.type || "application/octet-stream", size: file.size, data: url.slice(url.indexOf(",") + 1) });
      } catch { unreadable.push({ name: file.name, reason: "Could not be read" }); }
    }
    stageFiles(staged, [...plan.rejected, ...unreadable]);
  }
  async function addFiles() {
    if (!api) return;
    try {
      const picked = await api.chooseFiles(Math.max(0, 10 - attachmentsRef.current.length));
      // Older desktop builds return only the files.
      if (Array.isArray(picked)) stageFiles(picked);
      else if (picked.files.length || picked.rejected.length) stageFiles(picked.files, picked.rejected);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  function touchChat(id: string) {
    const updatedAt = new Date().toISOString();
    setTabs(current => current.map(chat => chat.id === id ? { ...chat, updatedAt } : chat));
    setSessions(current => current.map(chat => chat.id === id ? { ...chat, updatedAt } : chat));
  }
  function pauseQueue(id: string) {
    if (interrupting.current.has(id)) return;
    if (queuesRef.current[id]?.length) setPausedQueues(current => current.has(id) ? current : new Set(current).add(id));
  }
  /**
   * Sends to the open chat, or with `session`, to a chat in the background (queued
   * follow-ups). A queued message that fails goes back to its queue, not the composer.
   */
  async function send(prompt: string, filesOverride?: Attachment[], { session, queued = false, context = [] }: { session?: string; queued?: boolean; context?: Attachment[] } = {}) {
    const promptSession = session ?? activeSession.current;
    const background = promptSession !== activeSession.current;
    if (removedChats.current.has(promptSession)) throw new Error("This chat is being deleted.");
    if (!api || !promptSession || lock.current || running.current.has(promptSession)) throw new Error("Wait for your chat to be ready.");
    const pendingSettings = !background && configPending.current ? configTail.current : undefined;
    // Background sends must not invalidate a send the person is making in the open chat.
    const promptOperation = background ? operation.current : ++operation.current;
    if (!background) markChatRead(promptSession);
    const localId = `local-${crypto.randomUUID()}`;
    const files = [...filesOverride ?? attachments, ...context];
    running.current.add(promptSession); setRunningSessions(new Set(running.current));
    if (!background) { setError(""); setNotice(""); }
    setFailedPrompt(current => current?.session === promptSession ? undefined : current);
    clearIssue(promptSession);
    const shownFiles = files.map(file => ({ name: file.name, mimeType: file.mimeType, size: file.size, data: file.mimeType.startsWith("image/") ? file.data : undefined, uri: file.uri?.startsWith("file:") ? file.uri : undefined }));
    const addMessage = (current: Conversation): Conversation => ({ ...current, recovery: undefined, canContinue: false, entries: [...current.entries, { id: localId, kind: "user", text: prompt, attachments: shownFiles }] });
    const removeMessage = (current: Conversation): Conversation => ({ ...current, entries: current.entries.filter(entry => entry.id !== localId) });
    if (background) {
      // A background chat's transcript lives in the cache until it is opened again.
      if (!chatCache.current.has(promptSession) && api.readSession) {
        try { chatCache.current.set(promptSession, readConversation(await api.readSession(promptSession), chatPreferences[promptSession]?.title || "Chat")); }
        catch { /* Opening the chat reads its history again. */ }
      }
      chatCache.current.set(promptSession, addMessage(chatCache.current.get(promptSession) ?? emptyConversation()));
    } else setConversation(addMessage);
    if (filesOverride === undefined) { setAttachments([]); setRejectedFiles([]); }
    let dispatched = false;
    try {
      if (pendingSettings && !await pendingSettings) throw new Error("The setting change failed. Choose a provider and try again.");
      if (!background && promptOperation !== operation.current && activeSession.current === promptSession) {
        setConversation(removeMessage);
        if (queued) throw new Error("The queued message was held back.");
        setDraft(prompt); setAttachments(files);
        return;
      }
      dispatched = true;
      touchChat(promptSession);
      // Continuing an archived chat means it is not finished, so it returns to Chats.
      if (chatPreferences[promptSession]?.archived) void api.updateChat(promptSession, { archived: false }).then(preference => setChatPreferences(current => ({ ...current, [promptSession]: preference }))).catch(() => { /* It stays under Archived. */ });
      const result = record(await api.prompt(prompt, files, promptSession));
      const reason = text(result.stopReason);
      if (reason === 'end_turn' && activeSession.current !== promptSession) {
        setUnreadSessions(current => new Set(current).add(promptSession));
      }
      if (activeSession.current === promptSession && !result.recoveryPaused && reason && reason !== "end_turn" && reason !== "cancelled") {
        const message = `Response ended early: ${reason.replaceAll("_", " ")}.`;
        setNotice(message);
        setNoticeAction({ notice: message, label: "Try again", run: () => void latest.current.retryLast() });
      }
      // Follow-ups wait when a reply did not finish cleanly, so they never build on a broken turn.
      if (reason !== "end_turn" || result.recoveryPaused) pauseQueue(promptSession);
      if (reason && reason !== "end_turn" && reason !== "cancelled" && !result.recoveryPaused) setChatIssues(current => ({ ...current, [promptSession]: { kind: "interrupted", message: `Reply ended early: ${reason.replaceAll("_", " ")}.` } }));
    } catch (cause) {
      pauseQueue(promptSession);
      setChatIssues(current => ({ ...current, [promptSession]: { kind: "failed", message: cleanError(cause) } }));
      // A failed queued message returns to its queue, so the transcript does not show it twice.
      if (!dispatched || queued) {
        if (activeSession.current === promptSession) setConversation(removeMessage);
        else if (chatCache.current.has(promptSession)) chatCache.current.set(promptSession, removeMessage(chatCache.current.get(promptSession)!));
      }
      if (queued) {
        if (activeSession.current === promptSession) setError(cause instanceof Error ? cause.message : String(cause));
      } else if (activeSession.current === promptSession) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message);
        setAttachments(current => current.length ? current : files);
        // A prompt the engine received can be tried again from the error.
        if (dispatched) setFailedPrompt({ session: promptSession, text: prompt, files, error: message });
      } else {
        const saved = drafts.current.get(promptSession);
        drafts.current.set(promptSession, { text: saved?.text || prompt, files: saved?.files.length ? saved.files : files });
      }
      throw cause;
    } finally {
      running.current.delete(promptSession); setRunningSessions(new Set(running.current));
      permissionCache.current.delete(promptSession);
      if (activeSession.current === promptSession) setPermissions([]);
    }
    // Updating the sidebar must not keep a completed response loading or block the next prompt.
    void refreshSessions(api).catch(() => { /* History refresh failures do not invalidate the completed turn. */ });
  }
  const focusComposer = () => requestAnimationFrame(() => {
    const input = document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]');
    input?.focus(); input?.setSelectionRange(input.value.length, input.value.length);
  });
  /** Saved prompts land in the composer, after any text already there. */
  function insertPrompt(body: string) {
    setDraft(current => current.trim() ? `${current.trimEnd()}\n\n${body}` : body);
    setFillingPrompt(undefined); setLibrary({ open: false });
    focusComposer();
  }
  function usePrompt(prompt: SavedPrompt) {
    setLibrary({ open: false });
    if (promptVariables(prompt.text).length) setFillingPrompt(prompt);
    else insertPrompt(prompt.text);
  }
  async function captureScreenshot() {
    if (!api?.captureScreen || capturing || attachments.length >= 10) return;
    setCapturing(true); setError("");
    try {
      const shot = await api.captureScreen();
      if (shot) { stageFiles([shot]); focusComposer(); }
    } catch (cause) { setError((cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); }
    finally { setCapturing(false); }
  }
  /** Exports, then offers to show the file it wrote. */
  async function exportChat(scope: "current" | "all", format: "markdown" | "json") {
    if (!api) return;
    try {
      const result = await api.exportChats(scope, format);
      if (result.cancelled) return;
      const message = `Exported ${result.count} chat${result.count === 1 ? "" : "s"} as ${format === "markdown" ? "Markdown" : "JSON"}.`;
      setNotice(message);
      if (result.path) { const file = result.path; setNoticeAction({ notice: message, label: isMac ? "Show in Finder" : "Show in folder", run: () => void api.revealFile(file).catch(() => {}) }); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  /** Restored chats, prompts, projects, drafts, and queues join what is already open. */
  async function afterRestore(result: RestoreResult) {
    if (!api) return;
    void refreshSessions(api).catch(() => {});
    if (result.prompts) void api.listPrompts().then(setPrompts).catch(() => {});
    if (result.projects) void api.listProjects().then(setProjects).catch(() => {});
    if (result.drafts) {
      for (const entry of await api.listDrafts().catch(() => [])) {
        if (drafts.current.get(entry.id)?.text || drafts.current.get(entry.id)?.files.length || entry.id === activeSession.current) continue;
        drafts.current.set(entry.id, { text: entry.text, files: entry.files });
        savedDrafts.current.set(entry.id, draftKey(entry.text, entry.files));
      }
    }
    if (result.queued) {
      const { queues: merged, added } = mergeQueues(queuesRef.current, await api.listQueues().catch(() => []));
      for (const id of added) savedQueues.current.set(id, queueKey(merged[id], true));
      setQueues(merged);
      setPausedQueues(current => new Set([...current, ...added]));
      setRestoredQueues(current => new Set([...current, ...added]));
    }
  }
  const openFind = (query?: string) => setFind(current => ({ open: true, query: query ?? current.query, focus: current.focus + 1 }));
  /** Edit and Try again save another version within the same chat. */
  async function regenerate(id: string, editedText: string, reason: "edit" | "retry") {
    if (!api || lock.current || busy || !sessionId) throw new Error("Wait for the current response to finish before editing.");
    const users = conversation.entries.filter(entry => entry.kind === "user");
    const index = users.findIndex(entry => entry.id === id);
    if (index < 0) throw new Error("This message is no longer in the active chat.");
    const previous = conversation;
    const oldSession = sessionId;
    lock.current = true;
    setWorking(true); setError(""); setPermissions([]);
    activeSession.current = "";
    setConversation(emptyConversation());
    try {
      const result = await api.rewindSession(index, users[index].rawText ?? users[index].text);
      // The new version takes the original's tab; the original stays one click away.
      setTabs(current => current.map(tab => tab.id === oldSession ? { ...tab, id: result.sessionId, updatedAt: new Date().toISOString() } : tab));
      const branch = result.branch;
      if (branch) setChatPreferences(current => {
        const { title, pinned, archived } = current[oldSession] ?? {};
        return { ...current, [result.sessionId]: { ...current[result.sessionId], branch, title, pinned, archived } };
      });
      acceptSession(result);

    } catch (cause) {
      activeSession.current = oldSession;
      setConversation(previous);
      setError(cause instanceof Error ? cause.message : String(cause));
      throw cause;
    } finally { lock.current = false; setWorking(false); }
    const stagedFiles = attachments;
    const branch = activeSession.current;
    // Sending clears notices, so the note about the earlier version follows the new reply.
    const announce = () => {
      if (activeSession.current !== branch) return;
      const message = reason === "retry" ? "The previous reply is saved as another version. Switch versions with the arrows under your message. File changes and commands it made remain." : "Your previous message is saved as another version. Switch versions with the arrows under it. Earlier file changes and commands remain.";
      setNotice(message);
      setNoticeAction({ notice: message, label: "Open previous version", run: () => latest.current.openVersion(oldSession) });
    };
    await send(editedText, []).then(announce, cause => { announce(); throw cause; }).finally(() => setAttachments(stagedFiles));
  }
  const editMessage = (id: string, editedText: string) => regenerate(id, editedText, "edit");
  useEffect(() => { latest.current = { retryLast, openVersion }; });
  const lastUserEntry = conversation.entries.findLast(entry => entry.kind === "user");
  // The engine regenerates text-only turns; attachments have to be sent again.
  const canRegenerate = !!lastUserEntry && !lastUserEntry.attachments?.length;
  async function continueResponse() {
    const target = activeSession.current;
    if (!api || !target || lock.current || running.current.has(target)) return;
    running.current.add(target); setRunningSessions(new Set(running.current));
    setError(''); setNotice(''); clearIssue(target);
    try {
      touchChat(target);
      await api.continueResponse(target);
    } catch (cause) {
      if (activeSession.current === target) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      running.current.delete(target); setRunningSessions(new Set(running.current));
      permissionCache.current.delete(target);
      if (activeSession.current === target) setPermissions([]);
      void refreshSessions(api).catch(() => {});
    }
  }
  async function retryLast() {
    if (conversation.canContinue) { await continueResponse(); return; }
    const failed = failedPrompt?.session === activeSession.current ? failedPrompt : undefined;
    setFailedPrompt(undefined); setError(""); setNotice("");
    if (lastUserEntry && canRegenerate) {
      try { await regenerate(lastUserEntry.id, lastUserEntry.text, "retry"); return; }
      catch { if (!failed) return; /* A failed turn the engine never saved is sent again below. */ }
    }
    if (!failed) return;
    // The failed message was put back in the composer; it is sent from here instead.
    setDraft(current => current.trim() === failed.text.trim() ? "" : current);
    setAttachments(current => current.length === failed.files.length && current.every((file, index) => file === failed.files[index]) ? [] : current);
    await send(failed.text, failed.files).catch(() => { /* send() reports the failure. */ });
  }

  /** Closing a tab only hides it; the chat stays in the sidebar. */
  function closeTab(id: string) {
    const closing = tabs.find(tab => tab.id === id);
    if (closing) closedTabs.current = rememberClosed(closedTabs.current, closing);
    const remaining = tabs.filter(tab => tab.id !== id);
    setTabs(remaining);
    if (id !== (pendingChatRef.current?.id ?? sessionId)) return;
    const index = tabs.findIndex(tab => tab.id === id);
    const neighbour = remaining[Math.min(index, remaining.length - 1)];
    if (neighbour) openChat({ ...neighbour, label: chatPreferences[neighbour.id]?.title || neighbour.label });
    else openNewTab();
  }
  async function cancel() {
    ++operation.current;
    // Stopping a reply also holds any queued follow-ups until the person resumes them.
    pauseQueue(sessionId);
    try { await api?.cancel(sessionId); setPermissions([]); }
    catch (cause) { setError(String(cause)); }
  }
  const deleteBlocked = (ids: Set<string>) => !api || [...ids].some(target => running.current.has(target) || deletingChats.current.has(target));
  async function deleteSession(id: string) {
    const ids = chatIds(id);
    if (deleteBlocked(ids)) throw new Error("Wait for this chat to finish before deleting it.");
    const bridge = api!;
    const previousSessions = sessions.filter(chat => ids.has(chat.id));
    const previousTabs = tabs.filter(tab => ids.has(tab.id));
    const deleted = new Set<string>();
    for (const target of ids) { removedChats.current.add(target); deletingChats.current.add(target); }
    chatUpdates.current.invalidate();
    setError(""); setNotice("");
    setTabs(current => current.filter(tab => !ids.has(tab.id)));
    setSessions(current => current.filter(chat => !ids.has(chat.id)));
    if (ids.has(pendingChatRef.current?.id ?? sessionId)) {
      const remaining = tabs.filter(tab => !ids.has(tab.id) && !removedChats.current.has(tab.id));
      const index = tabs.findIndex(tab => ids.has(tab.id));
      const neighbour = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
      if (neighbour) openChat({ ...neighbour, label: chatPreferences[neighbour.id]?.title || neighbour.label });
      else openNewTab(workspace);
    }
    try {
      for (const target of ids) {
        await bridge.deleteSession(target);
        deleted.add(target);
        chatCache.current.delete(target);
        drafts.current.delete(target);
        permissionCache.current.delete(target);
        editQueue(target, () => []);
        clearIssue(target);
      }
    } catch (cause) {
      // Restore only failed removals, without replacing newer tabs or selection.
      const failed = new Set([...ids].filter(target => !deleted.has(target)));
      for (const target of failed) removedChats.current.delete(target);
      setSessions(current => [...current, ...previousSessions.filter(chat => failed.has(chat.id) && !current.some(item => item.id === chat.id))]);
      setTabs(current => [...current, ...previousTabs.filter(chat => failed.has(chat.id) && !current.some(item => item.id === chat.id))]);
      throw cause;
    } finally {
      for (const target of ids) deletingChats.current.delete(target);
      chatUpdates.current.invalidate();
    }
  }
  async function deleteProject() {
    if (!api || !projectToDelete) return;
    const project = projectToDelete;
    setProjects(current => current.filter(path => path !== project));
    setProjectToDelete(undefined);
    try { await api.removeProject(project); }
    catch (cause) {
      setProjects(current => current.includes(project) ? current : [...current, project]);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }
  function chatIds(id: string) {
    const workspace = recents.find(chat => chat.id === id)?.workspace;
    return chatVersionIds(chatPreferences, id, new Set(recents.filter(chat => chat.workspace === workspace).map(chat => chat.id)));
  }
  async function updateChatVersions(id: string, changes: Omit<ChatPreference, 'branch' | 'usage'>) {
    if (!api) return;
    const bridge = api;
    await Promise.all([...chatIds(id)].map(target => chatUpdates.current.update(target,
      chatPreferences[target] ?? {}, changes, () => bridge.updateChat(target, changes),
      preference => setChatPreferences(current => ({ ...current, [target]: preference })),
    )));
  }
  async function pinChat(chat: SavedSession) {
    if (!api) return;
    try {
      await updateChatVersions(chat.id, { pinned: !chat.pinned });
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  /** Archived chats leave the sidebar lists but stay searchable. An open chat stays open. */
  async function archiveChat(chat: SavedSession, archived: boolean) {
    if (!api) return;
    const ids = chatIds(chat.id);
    if (archived && [...ids].some(id => running.current.has(id))) { setNotice("Wait for this chat to finish before archiving it."); return; }
    const previousTabs = tabs.filter(tab => ids.has(tab.id) && tab.id !== shownSession);
    try {
      const saving = updateChatVersions(chat.id, { archived });
      if (archived) setTabs(current => current.filter(tab => !ids.has(tab.id) || tab.id === shownSession));
      const message = archived ? `Archived “${chat.label}”. Find it under Archived or search with ${shortcutLabel("Mod+K")}.` : `Restored “${chat.label}”.`;
      setNotice(message);
      setNoticeAction(archived ? { notice: message, label: "Undo", run: () => void archiveChat(chat, false) } : undefined);
      await saving;
    } catch (cause) {
      if (archived && !chatUpdates.current.merge({})[chat.id]?.archived) setTabs(current => [...current, ...previousTabs.filter(tab => !removedChats.current.has(tab.id) && !current.some(item => item.id === tab.id))]);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }
  /** Switches to another version of this chat in the same tab. */
  function openVersion(id: string) {
    const target = recents.find(chat => chat.id === id);
    if (!target || blocked || busy) return;
    const from = shownSession;
    setTabs(current => current.some(tab => tab.id === id) ? current : current.map(tab => tab.id === from ? { id: target.id, label: target.label, workspace: target.workspace, updatedAt: target.updatedAt } : tab));
    setVersionFrom(from);
    versionFade.current = true;
    openChat(target);
  }
  /** Read a chat's history ahead of time, so switching to it shows it at once. */
  function prefetchChat(id: string) {
    const chat = recents.find(item => item.id === id);
    if (!api?.readSession || !chat || chatCache.current.has(id) || running.current.has(id)) return;
    void api.readSession(id).then(result => {
      // A live response owns its in-memory transcript; never replace it with disk history.
      if (!chatCache.current.has(id) && !running.current.has(id)) chatCache.current.set(id, readConversation(result, chat.label));
    }).catch(() => { /* Opening the chat reports any failure. */ });
  }
  /** A model on another provider switches the provider first, which changes the models offered. */
  function chooseModel(target: ModelShortcut) {
    const changes: ConfigChange[] = [];
    if (target.provider !== (options.find(option => option.id === "provider")?.currentValue ?? "")) changes.push(['provider', target.provider]);
    changes.push(['model', target.model]);
    return configureChanges(changes);
  }
  async function favoriteModel(favorite: boolean) {
    const model = options.find(option => option.id === "model");
    if (!api?.setModelFavorite || !model) return;
    const name = model.options.find(choice => choice.value === model.currentValue)?.name ?? model.currentValue;
    try { setModelPreferences(await api.setModelFavorite(options.find(option => option.id === "provider")?.currentValue ?? "", model.currentValue, name, favorite)); }
    catch (cause) { setError((cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")); }
  }
  async function saveChatAction() {
    if (!api || !chatAction || savingChat) return;
    setSavingChat(true); setChatActionError("");
    try {
      if (chatAction.kind === "delete") {
        if (deleteBlocked(chatIds(chatAction.chat.id))) throw new Error("Handwork is busy. Try again when it finishes.");
        const id = chatAction.chat.id;
        setChatAction(undefined);
        void deleteSession(id).catch(cause => setError((cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")));
        return;
      }
      else {
        const saving = updateChatVersions(chatAction.chat.id, { title: chatName.trim() });
        setChatAction(undefined);
        void saving.catch(cause => setError(cause instanceof Error ? cause.message : String(cause)));
        return;
      }
      setChatAction(undefined);
    } catch (cause) { setChatActionError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setSavingChat(false); }
  }
  /** Adapt the terminal registry to native controls. Never send commands as model prompts. */
  async function runCommand(name: string, args: string) {
    const action = resolveSlashCommand(name, args, composerOptions);
    setNotice('');
    if (name === 'side' || name === 'btw') { openSide(args, true); return; }
    if (name === 'fork') { await forkChat(sessionId); return; }
    if (name === 'browser') { openTool('browser'); if (args) await api?.browserOpen(args, true); return; }
    if (name === 'worktree') { if (homeProject) setWorktreeProject(homeProject); else setNotice('Open a project to make a worktree of it.'); return; }
    switch (action.kind) {
      case 'notice': setNotice(action.message); break;
      case 'commands': setPalettePage('commands'); setPaletteOpen(true); break;
      case 'new': await sessionAction(workspace ? 'project' : 'chat', workspace || undefined); break;
      case 'resume': setPalettePage(''); setPaletteOpen(true); break;
      case 'settings': setSettingsSection(action.section); setSettingsOpen(true); break;
      case 'report': setReportCommand(action.command); break;
      case 'rename':
        if (!activeChat) { setNotice('Start a chat before renaming it.'); break; }
        setChatAction({ kind: 'rename', chat: activeChat }); setChatName(action.title || activeChat.label); setChatActionError(''); break;
      case 'copy': {
        const reply = shownConversation.entries.findLast(entry => entry.kind === 'assistant');
        if (!reply?.text) { setNotice('There is no assistant response to copy yet.'); break; }
        await navigator.clipboard.writeText(reply.text); setNotice('Response copied.'); break;
      }
      case 'diff':
        if (!workspace) { setNotice('Open a project to review its changes.'); break; }
        setActivityOpen(false); setChangesOpen(true); break;
      case 'export': await exportChat('current', 'markdown'); break;
      case 'activity': setChangesOpen(false); setActivityOpen(true); setActivityRequested(true); break;
      case 'choices': setPalettePage(action.optionId); setPaletteOpen(true); break;
      case 'configure': await configure(action.optionId, action.value); break;
    }
  }
  function configure(id: string, value: string) {
    return configureChanges([[id, value]]);
  }
  function configureChanges(changes: ConfigChange[]) {
    if (!api || lock.current || running.current.has(activeSession.current)) return;
    const bridge = api;
    const version = ++configVersion.current;
    configPending.current = true; setConfiguring(true); setError("");
    setOptions(current => {
      let next = current;
      for (const [id, value] of changes) {
        if (id !== 'provider') next = next.map(option => option.id === id ? { ...option, currentValue: value } : option);
        else {
          const dependent = new Set(['model', 'effort', 'fast_mode']);
          const cached = providerOptions.current.get(value) ?? [];
          next = [...next.filter(option => !dependent.has(option.id)).map(option => option.id === id ? { ...option, currentValue: value } : option), ...cached.filter(option => dependent.has(option.id))];
        }
      }
      return next;
    });
    // Enqueue the complete selection synchronously, including its dependent model.
    const next = queueConfiguration(configTail.current, changes, async (id, value) => {
      const result = configOptions(record(await bridge.setConfig(id, value)).configOptions);
      rememberOptions(result);
      return result;
    }).then(results => {
      if (version === configVersion.current && results.length) setOptions(results[results.length - 1]);
      return true;
    }).catch(cause => {
      if (version === configVersion.current) {
        setOptions(confirmedOptions.current);
        setError(cause instanceof Error ? cause.message : String(cause));
      }
      return false;
    }).finally(() => {
      if (version === configVersion.current) { configPending.current = false; setConfiguring(false); }
    });
    configTail.current = next;
    return next;
  }
  async function answerPermission(id: string | number, optionId: string | null) {
    if (!api || answering) return;
    setAnswering(true);
    try { await api.respondPermission(id, optionId, sessionId); setPermissions(current => current.filter(p => p.id !== id)); }
    catch (cause) { setError(String(cause)); throw cause; }
    finally { setAnswering(false); }
  }
  const loadingVersion = !!pendingChat && !!versionFrom && versionFrom === sessionId && !chatCache.current.has(pendingChat.id) && historyPreview?.id !== pendingChat.id;
  // Switching versions keeps the one being left on screen, so the page does not empty and jump.
  const openingConversation = pendingChat ? chatCache.current.get(pendingChat.id) ?? (historyPreview?.id === pendingChat.id ? historyPreview.conversation : loadingVersion ? conversation : { ...emptyConversation(), title: pendingChat.label }) : conversation;
  // A new chat is ready to write in at once; a message sent before its session starts shows at
  // once too, and goes as soon as the session is ready.
  const startingChat = !!pendingChat && !pendingChat.id;
  // So is a chat being opened whose saved history turned out to be empty: it shows as a new chat
  // rather than waiting for its session. One with history shows that history as soon as it is read.
  const openingRead = !!pendingChat?.id && (chatCache.current.has(pendingChat.id) || historyPreview?.id === pendingChat.id);
  const writable = startingChat || (openingRead && openingConversation.entries.length === 0);
  const shownConversation = writable && firstMessage
    ? { ...openingConversation, entries: [{ id: 'first-message', kind: 'user' as const, text: firstMessage.text, attachments: [...firstMessage.files, ...firstMessage.context].map(file => ({ name: file.name, mimeType: file.mimeType, size: file.size, uri: file.uri?.startsWith('file:') ? file.uri : undefined })) }] }
    : openingConversation;
  const shownSession = pendingChat?.id ?? sessionId;
  const shownUsage = withSavedUsage(shownConversation, chatPreferences[shownSession]?.usage);
  const showProjectTools = !!workspace && (!pendingChat || pendingChat.workspace === workspace);
  // The project on screen is where a switch is going, from the moment it starts: the IDE view
  // and the workbench follow it at once, while the chat catches up beside them.
  // The IDE view has a project of its own, kept between launches, so it works without a chat:
  // opening a project's chat moves it to that project, a general chat leaves it where it is, and
  // the switcher above the tree changes it without opening anything.
  const [ideProjectChoice, setIdeProjectChoice] = useState(() => { try { return localStorage.getItem('handwork.ideProject') ?? ''; } catch { return ''; } });
  const chooseIdeProject = (project: string) => {
    setIdeProjectChoice(project);
    try { localStorage.setItem('handwork.ideProject', project); } catch { /* storage is optional */ }
  };
  // Worktrees are places to work like projects are; `homeProject` is the project the open chat's folder belongs to.
  const worktreeMap = useMemo(() => new Map(worktrees.map(item => [item.path, item])), [worktrees]);
  const homeOf = (folder: string) => worktreeMap.get(folder)?.project ?? folder;
  const homeProject = homeOf(pendingChat ? pendingChat.workspace ?? '' : workspace);
  const chatProject = pendingChat ? pendingChat.workspace ?? '' : workspace;
  useEffect(() => { if (chatProject) chooseIdeProject(chatProject); }, [chatProject]);
  const ideProject = places.includes(ideProjectChoice) ? ideProjectChoice : chatProject || projects[0] || '';
  const ideAvailable = !!ideProject;
  const ideView = ideRequested && ideAvailable;
  // A collapsed sidebar leaves the window to the panel; its left edge, or the toggle, brings it back.
  const sidebarAway = narrowSidebar ? !narrowSidebarOpen : sidebarCollapsed;
  const peekable = sidebarAway && !settingsOpen;
  const contextKey = editorContext ? `${editorContext.path}:${editorContext.selection?.from ?? ''}-${editorContext.selection?.to ?? ''}` : '';
  const sharedContext = ideView && editorContext && contextKey !== contextSetAside ? editorContext : null;
  /** The shared file or selection as an attachment: its text as it is now, linked to where it lives. */
  const contextAttachments = (): Attachment[] => {
    if (!sharedContext || attachmentsRef.current.length >= 10) return [];
    const { path, absolute, selection } = sharedContext;
    const text = sharedContext.text();
    const size = new TextEncoder().encode(text).length;
    if (!text || size > 5 * 1024 * 1024) return [];
    const name = path.split('/').pop() || path;
    const lines = selection ? (selection.fromLine === selection.toLine ? `${selection.fromLine}` : `${selection.fromLine}-${selection.toLine}`) : '';
    return [{ name: lines ? `${name}:${lines}` : name, mimeType: 'text/plain', size, uri: `${fileUri(absolute)}${selection ? `#L${selection.fromLine}-L${selection.toLine}` : ''}`, text }];
  };
  const peek = (open: boolean) => {
    window.clearTimeout(peekTimer.current);
    if (open) { peekTimer.current = window.setTimeout(() => { setSidebarPeek(true); setSidebarFloat(true); }, 120); return; }
    const close = () => {
      // React can report a leave when the rail's contents are swapped under the pointer, so ask the page.
      // A menu from the tree, or a name being typed into it, keeps the sidebar out too.
      const sidebar = document.querySelector('.handwork-sidebar');
      if (sidebar?.matches(':hover') || document.querySelector('[role="menu"]') || (sidebar?.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement)) { peekTimer.current = window.setTimeout(close, 400); return; }
      setSidebarPeek(false);
    };
    peekTimer.current = window.setTimeout(close, 280);
  };
  useEffect(() => { if (!peekable) { window.clearTimeout(peekTimer.current); setSidebarPeek(false); } if (!sidebarAway) setSidebarFloat(false); }, [peekable, sidebarAway]);
  // The menu bar carries File, Go and Terminal menus while the IDE view shows.
  useEffect(() => { void api?.setMenuMode?.(ideView).catch(() => {}); }, [api, ideView]);
  const wasBusy = useRef(false);
  useEffect(() => { if (wasBusy.current && !busy) setReplies(count => count + 1); wasBusy.current = busy; }, [busy]);
  // Asking about the selection: the chat shows, takes focus, and carries the selection along.
  const askAboutSelection = () => {
    setContextSetAside(''); setIdeChat(true); setChangesOpen(false); setActivityOpen(false); setActivityRequested(false);
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]')?.focus());
  };
  // ⌘L asks too; it is caught before the editor, whose own ⌘L would select the line.
  useEffect(() => {
    if (!ideView) return;
    const ask = (event: KeyboardEvent) => {
      if (!(isMac ? event.metaKey : event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'l') return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault(); event.stopPropagation();
      askAboutSelection();
    };
    window.addEventListener('keydown', ask, true);
    return () => window.removeEventListener('keydown', ask, true);
  }, [ideView]);
  useEffect(() => {
    if (!ideAction) return;
    const { action } = ideAction;
    if (action === 'ide-view') { toggleIdeView(); return; }
    if (action === 'open-project') { openProject(); return; }
    if (!ideView) return;
    if (action === 'toggle-chat') toggleIdeChat();
    else if (action === 'toggle-sidebar') setSidebarCollapsed(collapsed => !collapsed);
    else if (action === 'terminal') setWorkbenchRequest({ kind: 'terminal', at: Date.now() });
    else {
      // Naming a new file or searching needs the tree, which lives in the sidebar.
      if (['new-file', 'new-folder', 'search'].includes(action)) setSidebarCollapsed(false);
      setWorkbenchRequest({ kind: 'command', command: action as WorkbenchCommand, at: Date.now() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideAction]);
  const unavailable = !api || !sessionId || !!pendingChat;
  useEffect(() => {
    if (!firstMessage) return;
    // Another chat was opened instead: the message goes back to the composer, unsent.
    if (pendingChat && pendingChat !== firstMessage.request) { setDraft(firstMessage.text); stageFiles(firstMessage.files); setFirstMessage(undefined); return; }
    if (pendingChat) return;
    if (!sessionId) { setDraft(firstMessage.text); stageFiles(firstMessage.files); setFirstMessage(undefined); return; }
    if (working || configuring || navigating) return;
    const { text, files, context } = firstMessage;
    setFirstMessage(undefined);
    void send(text, files, { context }).catch(() => setDraft(current => current || text));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstMessage, pendingChat, sessionId, working, configuring, navigating]);
  const blocked = working || configuring || picking || navigating || recoveringDraft || !!pendingChat;
  const tools = shownConversation.entries.filter(entry => entry.kind === "tool");
  // Source control follows the code on screen: the IDE view's project there, the chat's otherwise.
  const changesProject = ideView ? ideProject : workspace;
  const projectChangeState = useProjectChanges(api, changesProject);
  const changes = projectChangeState.snapshot?.files ?? [];
  const changesComplete = !projectChangeState.snapshot?.truncated && changes.every(file => file.complete && !file.binary);
  const addedLines = changes.reduce((total, file) => total + file.added, 0);
  const removedLines = changes.reduce((total, file) => total + file.removed, 0);
  useEffect(() => {
    if (!showProjectTools && !ideView) return;
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.key !== '`') return;
      event.preventDefault();
      // The IDE view always shows the workbench, so only the side panel's own view changes.
      if (!ideView) { setTerminalOpen(open => !open); return; }
      setWorkbenchRequest({ kind: 'terminal', at: Date.now() });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showProjectTools, ideView]);
  const closeReviewPanel = () => {
    document.getElementById(changesOpen ? 'handwork-changes-trigger' : 'handwork-more-trigger')?.focus();
    setFilesOpen(false); setChangesOpen(false); setActivityOpen(false); setActivityRequested(false); setToolPanel('');
  };
  // In the IDE view the column beside the code holds the chat, or source control or activity in its place.
  const ideSide = changesOpen ? 'changes' : activityOpen ? 'activity' : toolPanel ? 'tool' : ideChat ? 'chat' : 'none';
  const toggleIdeView = () => {
    if (!ideAvailable) return;
    setIdeRequested(!ideView);
    setFilesOpen(false);
    if (!ideView) setIdeChat(true);
  };
  const toggleIdeChat = () => {
    const showing = ideSide === 'chat';
    setIdeChat(!showing); setChangesOpen(false); setActivityOpen(false); setActivityRequested(false); setToolPanel('');
    if (!showing) requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]')?.focus());
  };
  // Where there is no room beside the chat (or the code), a side panel floats over it as a sheet;
  // the stylesheet marks that with --hw-overlay. Reaching back to what it covers puts it away.
  const sidePanelOpen = ideView ? ideSide !== 'none' : filesOpen || changesOpen || activityOpen || !!toolPanel;
  useEffect(() => {
    const body = workspaceBody.current;
    if (!sidePanelOpen || !body) return;
    const sheets = () => [...body.querySelectorAll<HTMLElement>(ideView ? ':scope > .handwork-ide-chat-head, :scope > .handwork-thread, :scope > .handwork-review-panel:not(.handwork-ide-main)' : ':scope > .handwork-review-panel')]
      .filter(element => getComputedStyle(element).getPropertyValue('--hw-overlay').trim() === '1');
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest || !body.contains(target)) return;
      const floating = sheets();
      if (!floating.length || floating.some(sheet => sheet.contains(target)) || target.closest('.handwork-review-resize, .handwork-ide-chat-reveal')) return;
      if (ideView && ideSide === 'chat') setIdeChat(false);
      else { setFilesOpen(false); setChangesOpen(false); setActivityOpen(false); setActivityRequested(false); setToolPanel(''); }
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [sidePanelOpen, ideView, ideSide]);
  const toolShown = !filesOpen && !changesOpen && !activityOpen ? toolPanel : '';
  // Files named in the chat open in the editor beside it, when they are in the project.
  const openFileTarget = (file: FileTarget) => {
    const root = (ideView ? ideProject : workspace).replace(/[\\/]+$/, '');
    const named = file.target && /^file:\/\//i.test(file.target) ? decodeURIComponent(file.target.replace(/^file:\/\/(localhost)?/i, '')).replace(/^\/([a-zA-Z]:)/, '$1') : file.target;
    const target = named?.replace(/\\/g, '/');
    const relative = target && !file.data && root && target.startsWith(`${root.replace(/\\/g, '/')}/`) ? target.slice(root.length + 1) : undefined;
    if (ideView && relative) setWorkbenchRequest({ kind: 'file', path: relative.replace(/#.*$/, ''), line: Number(/#L(\d+)/.exec(relative)?.[1]) || undefined, at: Date.now() });
    else setViewingFile(file);
  };
  const provider = options.find(option => option.id === "provider");
  const openProject = () => void sessionAction("open");
  /** A new chat in a project, or outside one. An untouched new chat moves there
   *  rather than being left behind; one with something typed keeps its tab, and its draft. */
  const chooseProject = (project = '') => {
    const left = sessionId;
    const untouched = !pendingChat && conversation.entries.length === 0 && !busy && queue.length === 0 && !draft.trim() && attachments.length === 0;
    // Already there: another empty one would be the same page.
    if (left && untouched && project === workspace && !error) { setNotice(''); focusComposer(); return; }
    openNewTab(project);
    if (left && untouched) setTabs(current => current.filter(tab => tab.id !== left));
  };
  /** Another project from the IDE view: its latest chat, or a new one there, brings its workbench with it. */
  const switchProject = (project: string) => {
    chooseIdeProject(project);
    // The code shows first; the project's latest chat, if it has one, opens just behind it.
    // A project without chats needs none to be worked on.
    const latest = recents.find(chat => chat.workspace === project && !chat.archived);
    if (latest) startTransition(() => openChat(latest));
  };
  // Merge saved activity into open tabs, then sort every sidebar group by recency.
  const recents: SavedSession[] = sortChatsByRecency(mergeSidebarChats(
    tabs.map(tab => isPlaceholderTitle(tab.label) ? { ...tab, label: sessions.find(session => session.id === tab.id)?.label ?? tab.label } : tab),
    // A side chat is listed once it has a tab of its own, or while it waits for an answer.
    sessions.filter(session => !chatPreferences[session.id]?.side || session.id === sessionId || !!permissionCache.current.get(session.id)?.length), places,
  ).map(chat => ({ ...chat, label: chatPreferences[chat.id]?.title || chatTitle(chat.label, (chat.id === sessionId ? conversation : chatCache.current.get(chat.id))?.entries.find(entry => entry.kind === 'user')?.text), pinned: chatPreferences[chat.id]?.pinned ?? chat.pinned ?? false, archived: chatPreferences[chat.id]?.archived ?? chat.archived ?? false })));
  // Unread marks set by hand are kept with the chat, so they outlast a restart.
  const unread = new Set([...unreadSessions, ...recents.filter(chat => chatPreferences[chat.id]?.unread && chat.id !== shownSession).map(chat => chat.id)]);
  const chatRows = collapseChatVersions(recents, chatPreferences, shownSession);
  // Versions of one chat share a scroller: they agree up to the edited turn, so the place you were reading stays put.
  const scrollKey = shownSession ? [...chatIds(shownSession)].sort()[0] ?? shownSession : '';
  useEffect(() => { if (!pendingChat) setVersionFrom(undefined); }, [pendingChat]);
  // The other versions of the open chat load in the background, so the switcher is instant.
  useEffect(() => {
    if (!shownSession || pendingChat) return;
    for (const id of chatIds(shownSession)) if (id !== shownSession) prefetchChat(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownSession, pendingChat, chatPreferences, recents.length]);
  // A new version eases in where the old one was rather than popping.
  useEffect(() => {
    if (!versionFade.current || pendingChat) return;
    versionFade.current = false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelector('.handwork-transcript')?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }, [shownSession, pendingChat]);
  // A chat being started greets with the project it starts in.
  const greetingProject = writable ? pendingChat?.workspace ?? '' : workspace;
  const workspaceName = projectName(homeOf(greetingProject));
  const landing = writable ? !firstMessage : !pendingChat && conversation.entries.length === 0 && !busy;
  // A project's landing says where the work happens: its folder, branch and uncommitted changes.
  const [landingBranch, setLandingBranch] = useState<{ workspace: string; branch: string | null }>();
  useEffect(() => {
    if (!landing || !greetingProject || !api?.gitState) return;
    let active = true;
    api.gitState(greetingProject).then(state => { if (active) setLandingBranch('head' in state ? { workspace: greetingProject, branch: state.head.detached ? 'detached' : state.head.branch } : undefined); }).catch(() => { if (active) setLandingBranch(undefined); });
    return () => { active = false; };
    // Git answers for the project a chat is connected to, so a new chat's branch shows once it connects.
  }, [api, landing, greetingProject, sessionId]);
  const landingChanges = projectChangeState.snapshot?.workspace === greetingProject && projectChangeState.snapshot.kind === 'repository' ? projectChangeState.snapshot.totalFiles : undefined;
  // First run: the page itself says what to do, so the same words need no notice.
  const noProvider = landing && !sessionId && (providersReady ? !providers.some(item => item.connected) : error === NO_PROVIDER && !working);
  // A project chat that did not open says why on its own page, beside the way back in.
  const failedOpen = landing && !sessionId && !writable && !working && !noProvider && !!workspace ? cleanError(error) : '';
  // A chat whose history has not arrived yet, with nothing of it to show.
  const readingChat = !!pendingChat?.id && !landing && shownConversation.entries.length === 0 && !shownConversation.recovery;
  const landingDirty = sessionId || writable ? landingChanges : undefined;
  // An unsent new chat is the page itself; it becomes a tab and a row with its first message.
  const freshChat = landing && !ideView && (startingChat || isPlaceholderTitle(chatPreferences[shownSession]?.title || tabs.find(tab => tab.id === shownSession)?.label || 'New chat'));
  // A new chat is for writing in: it has the caret as soon as it opens, unless something else holds focus.
  const freshPage = freshChat && !settingsOpen && !paletteOpen ? `new:${greetingProject}` : '';
  useEffect(() => {
    if (!freshPage) return;
    const timer = window.setTimeout(() => {
      const held = document.activeElement;
      if (document.querySelector('[role="dialog"], [data-slot="menu-popup"]') || held && held !== document.body && !held.closest('.handwork-sidebar, .handwork-tabs, .handwork-place')) return;
      document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]:not(:disabled)')?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [freshPage, sessionId]);
  const suggestionRoute = JSON.stringify(options.filter(option => ["provider", "model", "effort", "fast_mode"].includes(option.id)).map(option => [option.id, option.currentValue]));
  const suggestionKey = workspace + suggestionRoute;
  useEffect(() => {
    if (!api || !workspace || !sessionId || !landing || working || configuring || picking || lock.current || settingsOpen || preferences?.effective.suggestions === false) return;
    let current = true;
    setSuggestionState({ key: suggestionKey, items: [], status: "loading" });
    void api.projectSuggestions().then(items => {
      if (current) setSuggestionState({ key: suggestionKey, items, status: "ready" });
    }).catch(() => {
      if (current) setSuggestionState({ key: suggestionKey, items: [], status: "failed" });
    });
    return () => { current = false; };
  }, [api, sessionId, landing, working, configuring, picking, suggestionKey, suggestionRetry, preferences?.effective.suggestions, settingsOpen]);
  const projectSuggestions = suggestionState.key === suggestionKey ? suggestionState.items : [];
  const orphanDrafts = recoveredDrafts.filter(entry => !recents.some(chat => chat.id === entry.id));
  const draftRestored = restoredDraft?.session === sessionId && restoredDraft.key === draftKey(draft, attachments);
  useEffect(() => {
    if (restoredDraft && !draftRestored) setRestoredDraft(undefined);
  }, [restoredDraft, draftRestored]);
  // Drafts save shortly after typing stops, and immediately when the chat changes.
  const draftSession = sessionId && !pendingChat && !working ? sessionId : "";
  function flushDraft() {
    const pending = pendingDraft.current;
    pendingDraft.current = undefined;
    if (!pending || !api?.saveDraft) return;
    savedDrafts.current.set(pending.id, pending.key);
    return api.saveDraft(pending.id, pending.text, pending.files).then(result => {
      if (!result.saved || result.skipped) throw new Error('Draft storage is full.');
    }).catch(() => {
      if (savedDrafts.current.get(pending.id) === pending.key) savedDrafts.current.delete(pending.id);
      setNotice('Your draft could not be saved. Keep this chat open and remove attachments or free storage space.');
    });
  }
  useEffect(() => {
    if (!api?.saveDraft || !startupReady || !draftSession) return;
    if (pendingDraft.current && pendingDraft.current.id !== draftSession) flushDraft();
    const key = draftKey(draft, attachments);
    const previous = savedDrafts.current.get(draftSession) ?? draftKey("", []);
    if (key === previous) { pendingDraft.current = undefined; return; }
    const filesChanged = key.slice(key.indexOf("\u0000")) !== previous.slice(previous.indexOf("\u0000"));
    pendingDraft.current = { id: draftSession, text: draft, files: filesChanged ? attachments : null, key };
    const timer = setTimeout(flushDraft, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, startupReady, draftSession, draft, attachments]);
  useEffect(() => {
    const flush = () => flushDraft();
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  });
  async function recoverDraft(entry: SavedDraft) {
    if (!api?.moveDraft || !sessionId || blocked || lock.current || draft || attachments.length) return;
    lock.current = true; setRecoveringDraft(true);
    try {
      // Commit a just-cleared composer before refusing to replace its saved draft.
      await flushDraft();
      const result = await api.moveDraft(entry.id, sessionId);
      if (!result.saved) throw new Error('This draft could not be restored. Its original is still saved.');
      pendingDraft.current = undefined;
      savedDrafts.current.delete(entry.id);
      drafts.current.delete(entry.id);
      savedDrafts.current.set(sessionId, draftKey(entry.text, entry.files));
      drafts.current.set(sessionId, { text: entry.text, files: entry.files });
      setDraft(entry.text); setAttachments(entry.files);
      setRecoveredDrafts(current => current.filter(item => item.id !== entry.id));
      setRestoredDraft({ session: sessionId, key: draftKey(entry.text, entry.files) });
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { lock.current = false; setRecoveringDraft(false); }
  }
  // Restore one into an empty composer. Every other draft remains on disk and in the picker.
  useEffect(() => {
    if (!startupReady || !sessionId || working || draft || attachments.length) return;
    const restored = orphanDrafts[0];
    if (restored) void recoverDraft(restored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startupReady, sessionId, working]);
  // Clicking a notification opens the chat it is about.
  useEffect(() => {
    if (!chatRequest || !startupReady) return;
    const chat = recents.find(item => item.id === chatRequest) ?? tabs.find(item => item.id === chatRequest);
    setChatRequest(undefined);
    if (chat && chat.id !== shownSession) openChat({ ...chat, label: chatPreferences[chat.id]?.title || chat.label });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatRequest, startupReady]);
  // Queued follow-ups send one at a time once their chat's reply finishes, in that chat,
  // even while the person reads another one.
  const queue = queues[sessionId] ?? [];
  const queuePaused = pausedQueues.has(sessionId);
  const queuedCounts = queueCounts(queues);
  const queuedCommand = (item: QueuedMessage) => !item.files.length && !!parseSlashCommand(item.text);
  function editQueue(id: string, change: (items: QueuedMessage[]) => QueuedMessage[]) {
    setQueues(current => {
      const items = change(current[id] ?? []);
      const next = { ...current };
      if (items.length) next[id] = items; else delete next[id];
      return next;
    });
  }
  function resumeQueue(id: string) {
    setPausedQueues(current => { if (!current.has(id)) return current; const next = new Set(current); next.delete(id); return next; });
    setRestoredQueues(current => { if (!current.has(id)) return current; const next = new Set(current); next.delete(id); return next; });
  }
  function dispatchQueued(target: string, next: QueuedMessage) {
    interrupting.current.delete(target);
    if (removedChats.current.has(target)) return;
    editQueue(target, items => items.filter(item => item.id !== next.id));
    const command = queuedCommand(next) ? parseSlashCommand(next.text) : null;
    const task = command ? runCommand(command.name, command.args) : send(next.text, next.files, { session: target, queued: true });
    void task.catch(cause => {
      // Keep the message and stop sending the rest until the person decides.
      editQueue(target, items => [next, ...items.filter(item => item.id !== next.id)]);
      setPausedQueues(current => new Set(current).add(target));
      if (activeSession.current !== target) {
        setUnreadSessions(current => new Set(current).add(target));
        const label = chatPreferences[target]?.title || recents.find(chat => chat.id === target)?.label || "another chat";
        setNotice(`A queued message in “${label}” could not send, so its queue is paused. ${(cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")}`);
      }
    });
  }
  useEffect(() => {
    if (!api || lock.current || working || navigating) return;
    const ready = readyQueues({ queues, paused: pausedQueues, running: running.current, active: sessionId, activeBlocked: blocked || !sessionId, opening: pendingChat?.id, isCommand: queuedCommand });
    for (const { session, item } of ready) dispatchQueued(session, item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queues, pausedQueues, api, runningSessions, blocked, working, navigating, sessionId, pendingChat]);
  // An emptied queue forgets that it was paused, so the next follow-up sends normally.
  useEffect(() => {
    for (const id of new Set([...pausedQueues, ...restoredQueues])) if (!queues[id]?.length) resumeQueue(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queues]);
  // Every change to a queue is saved at once, so quitting never loses queued work.
  useEffect(() => {
    if (!api?.saveQueue || !queuesLoaded.current) return;
    for (const id of new Set([...Object.keys(queues), ...savedQueues.current.keys()])) {
      const items = queues[id] ?? [];
      const paused = pausedQueues.has(id);
      const key = queueKey(items, paused);
      if ((savedQueues.current.get(id) ?? "") === key) continue;
      if (key) savedQueues.current.set(id, key); else savedQueues.current.delete(id);
      void api.saveQueue(id, { paused, items }).catch(() => {
        savedQueues.current.delete(id);
        setNotice("Queued messages could not be saved. They still send while Handwork stays open.");
      });
    }
  }, [api, queues, pausedQueues]);
  // Queues saved before a restart need no notice: the queue's own header says they are paused.
  // Chats that need the person (approvals, failed or paused replies, paused queues), then working chats.
  const approvalCounts = new Map<string, number>();
  for (const [id, list] of permissionCache.current) if (id !== sessionId && list.length) approvalCounts.set(id, list.length);
  if (sessionId && permissions.length) approvalCounts.set(sessionId, permissions.length);
  const recoverable = new Set<string>([...chatCache.current].filter(([id, cached]) => id !== sessionId && cached.canContinue).map(([id]) => id));
  if (sessionId && conversation.canContinue) recoverable.add(sessionId);
  const attention = attentionItems({
    chats: [...recents, ...tabs], approvals: approvalCounts, issues: chatIssues, recoverable, running: runningSessions, queued: queuedCounts,
    pausedQueues: new Map([...pausedQueues].filter(id => queues[id]?.length).map(id => [id, queues[id].length])),
  });
  const attentionKinds = new Map(attention.map(item => [item.id, item.kind]));
  const chatAgo = (at?: string) => { const time = sidebarChatTime(at, Date.now()); return !time ? '' : time === 'now' ? 'just now' : `${time} ago`; };
  const resumeDetail = { approval: 'Needs approval', failed: 'Reply failed', interrupted: 'Reply paused', queue: 'Queue paused', running: 'Working' } as const;
  // What is waiting comes first, then this project's chats, then the rest, newest first.
  const resumeRank = (chat: SavedSession) => { const kind = attentionKinds.get(chat.id); return kind && kind !== 'running' ? 0 : unreadSessions.has(chat.id) ? 1 : kind ? 2 : greetingProject && chat.workspace === greetingProject ? 3 : 4; };
  const resume: ResumeItem[] = !landing ? [] : chatRows.filter(chat => chat.id !== shownSession && !chat.archived && !isPlaceholderTitle(chat.label))
    .map((chat, index) => ({ chat, index, rank: resumeRank(chat) })).sort((a, b) => a.rank - b.rank || (Date.parse(b.chat.updatedAt ?? '') || 0) - (Date.parse(a.chat.updatedAt ?? '') || 0) || a.index - b.index).slice(0, 3)
    .map(({ chat }) => { const kind = attentionKinds.get(chat.id) ?? (unreadSessions.has(chat.id) ? 'unread' as const : undefined); return { id: chat.id, label: chat.label, kind, detail: kind === 'unread' ? 'New reply' : kind ? resumeDetail[kind] : [chat.workspace === greetingProject ? '' : chat.workspace ? projectName(chat.workspace) : 'General', chatAgo(chat.updatedAt)].filter(Boolean).join(' · ') }; });
  function clearIssue(id: string) {
    setChatIssues(current => { if (!Object.hasOwn(current, id)) return current; const next = { ...current }; delete next[id]; return next; });
  }
  /** Opens the chat and puts focus on the control that resolves what it is waiting for. */
  function openAttention(item: AttentionItem) {
    setAttentionFocus({ id: item.id, kind: item.kind });
    if (item.id === shownSession) return;
    const chat = recents.find(entry => entry.id === item.id) ?? tabs.find(entry => entry.id === item.id) ?? { id: item.id, label: item.label, workspace: item.workspace };
    openChat({ ...chat, label: chatPreferences[chat.id]?.title || chat.label });
  }
  function goToNextAttention() {
    const next = nextAttention(attention, shownSession);
    if (next) openAttention(next);
    else setNotice("Nothing needs you right now.");
  }
  useEffect(() => {
    const target = attentionFocus;
    if (!target || pendingChat || working || navigating || sessionId !== target.id) return;
    setAttentionFocus(undefined);
    const issue = chatIssues[target.id];
    // A reason recorded while the chat was in the background is shown once it is open.
    if (target.kind === 'failed' && issue && !error) setError(issue.message);
    if (target.kind === 'interrupted' && issue && !conversation.canContinue) {
      setNotice(issue.message);
      setNoticeAction({ notice: issue.message, label: "Try again", run: () => { clearIssue(target.id); void latest.current.retryLast(); } });
    }
    const controls: Record<AttentionKind, string> = {
      approval: '[data-attention="approval"] [data-primary]:not([disabled])',
      failed: '[data-attention="queue"] [data-primary], [data-attention="error"] button:not([disabled])',
      interrupted: '[data-attention="recovery"] button:not([disabled]), [data-attention="notice"] button:not([disabled])',
      queue: '[data-attention="queue"] [data-primary]',
      running: '',
    };
    // Wait for the opened chat to render its controls.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const control = controls[target.kind] ? document.querySelector<HTMLElement>(controls[target.kind]) : null;
      if (!control) { focusComposer(); return; }
      control.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      control.focus();
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attentionFocus, pendingChat, working, navigating, sessionId]);
  /** Tab, chat, and attention actions from the keyboard or the app menu. */
  function runTabAction(action: TabAction) {
    // Native accelerators bypass the page's key handler and must obey its modal guard too.
    if (settingsOpen || recoveringDraft || (lock.current && !pendingChat) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
    // A shortcut can reach both the menu and the page; act on it once.
    const now = Date.now();
    if (lastTabAction.current.action === action && now - lastTabAction.current.at < 200) return;
    lastTabAction.current = { action, at: now };
    const open = (chat: SavedSession) => { if (chat.id !== shownSession) openChat({ ...chat, label: chatPreferences[chat.id]?.title || chat.label }); };
    switch (action) {
      case 'new': if (!picking && api) chooseProject(); break;
      case 'next': case 'previous': { const tab = adjacentTab(tabs, shownSession, action === 'next' ? 1 : -1); if (tab && !picking) open(tab); break; }
      case 'close': if (!picking && tabs.some(tab => tab.id === shownSession)) closeTab(shownSession); break;
      case 'reopen': {
        const { tab, rest } = reopenCandidate(closedTabs.current, tabs.map(item => item.id), id => recents.some(chat => chat.id === id));
        closedTabs.current = rest;
        if (!tab) { setNotice("There is no closed tab to reopen."); break; }
        setTabs(current => current.some(item => item.id === tab.id) ? current : [...current, tab]);
        open(tab);
        break;
      }
      case 'attention': goToNextAttention(); break;
      case 'details': setDetailsOpen(true); break;
      default: { const tab = numberedTab(tabs, Number(action)); if (tab && !picking) open(tab); }
    }
  }
  /** Shows one of the side tools, or puts it away when it is already there. */
  function openTool(panel: ToolPanel, toggle = false) {
    if (toggle && toolPanel === panel) { closeReviewPanel(); return; }
    setFilesOpen(false); setChangesOpen(false); setActivityOpen(false); setActivityRequested(false);
    setToolPanel(panel);
  }
  function openSide(question = '', send = false) { openTool('side'); setSideSeed({ text: question, at: Date.now(), send }); }
  /** Hands text to the chat's composer, for the person to read and send. */
  function insertDraft(body: string) {
    setDraft(current => current.trim() ? `${current.trimEnd()}\n\n${body}` : body);
    if (ideView && ideSide !== 'chat' && ideSide !== 'tool') { setIdeChat(true); setChangesOpen(false); setActivityOpen(false); }
    focusComposer();
  }
  /** A new chat in the same folder that carries this conversation along as a file. */
  async function forkChat(id: string, turn: number | null = null) {
    if (!api || !id) return;
    const from = recents.find(chat => chat.id === id);
    try {
      const { title, text: transcript } = await api.chatTranscript(id, turn);
      drafts.current.set('', { text: '', files: [textAttachment(`${title.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 60) || 'Chat'}.md`, transcript, 'text/markdown')] });
      openNewTab(from?.workspace ?? workspace);
      setNotice('The earlier conversation is attached. Say what to do next.');
      focusComposer();
    } catch (cause) { setError(cleanError(cause)); }
  }
  async function settleChat(chat: SavedSession, settled: boolean) {
    try {
      const saving = updateChatVersions(chat.id, { settledAt: settled ? Date.now() : null, ...(settled ? { unread: false } : {}) });
      if (settled) { markChatRead(chat.id); clearIssue(chat.id); if (chat.id !== shownSession) setTabs(current => current.filter(tab => tab.id !== chat.id)); }
      await saving;
    } catch (cause) { setError(cleanError(cause)); }
  }
  async function snoozeChat(chat: SavedSession, until: number | null) {
    const message = until ? `Snoozed “${chat.label}”.` : '';
    try {
      const saving = updateChatVersions(chat.id, { snoozedUntil: until, snoozedAt: until ? Date.now() : null });
      if (message) { setNotice(message); setNoticeAction({ notice: message, label: 'Undo', run: () => void snoozeChat(chat, null) }); }
      await saving;
    } catch (cause) { setError(cleanError(cause)); }
  }
  async function retitleChat(chat: SavedSession) {
    if (!api) return;
    setNotice('Writing a title…');
    try { const { title } = await api.regenerateTitle(chat.id); await updateChatVersions(chat.id, { title }); setNotice(`Renamed to “${title}”.`); }
    catch (cause) { setNotice(''); setError(cleanError(cause)); }
  }
  /** Runs a project's command in its own terminal, because the person clicked it. */
  function runAction(action: ProjectAction, folder = drawerProject) {
    if (!api || !folder) return;
    setTerminalOpen(true);
    setTerminalRun({ command: action.command, title: action.name, workspace: folder, at: Date.now() });
    if (!action.previewUrl) return;
    const url = action.previewUrl, until = Date.now() + 30_000;
    // The page opens once its server answers, or after a while anyway so its error can be seen.
    const open = async () => {
      const ready = await api.browserTargets().then(targets => targets.some(target => { try { return new URL(target.url).port === new URL(url).port; } catch { return false; } })).catch(() => false);
      if (!ready && Date.now() < until) { setTimeout(() => void open(), 1500); return; }
      openTool('browser');
      try {
        const page = (await api.browserState()).tabs.find(tab => tab.url.replace(/\/$/, '').startsWith(url.replace(/\/$/, '')));
        if (page) { await api.browserSelect(page.id); await api.browserAction('reload'); } else await api.browserOpen(url, true);
      } catch (cause) { setError(cleanError(cause)); }
    };
    setTimeout(() => void open(), 1000);
  }
  function saveStash(next: typeof stash) { setStash(next); try { localStorage.setItem(STASH_KEY, JSON.stringify(next)); } catch { setNotice('Drafts set aside can’t be saved right now. They last until Handwork closes.'); } }
  function useStash(id: string) {
    const item = stash.find(entry => entry.id === id);
    if (!item) return;
    // What was being written takes the place of what comes back.
    const rest = stash.filter(entry => entry.id !== id);
    saveStash(draft.trim() ? addToStash(rest, draft, Date.now(), crypto.randomUUID()) : rest);
    setDraft(item.text); focusComposer();
  }
  function stashDraft() {
    if (draft.trim()) { saveStash(addToStash(stash, draft, Date.now(), crypto.randomUUID())); setDraft(''); setNotice(`Set aside. Press ${shortcutLabel(bindingOf(KEY_COMMANDS.find(item => item.id === 'stash')!, preferences?.app.keybindings))} in an empty message to bring it back.`); }
    else if (stash.length) useStash(stash[0].id);
  }
  function goThroughHistory(by: 1 | -1) {
    const next = stepHistory(viewHistory.current, by, id => recents.some(chat => chat.id === id) || tabs.some(tab => tab.id === id));
    if (!next) return;
    viewHistory.current = next;
    const id = next.ids[next.index], chat = recents.find(item => item.id === id) ?? tabs.find(item => item.id === id);
    if (chat) openChat({ ...chat, label: chatPreferences[chat.id]?.title || chat.label });
  }
  useEffect(() => { viewHistory.current = visit(viewHistory.current, shownSession); }, [shownSession]);
  function jumpToTurn(by: 1 | -1) {
    const viewport = document.querySelector<HTMLElement>('.handwork-message-viewport');
    if (!viewport) return;
    const top = viewport.getBoundingClientRect().top + 24;
    const turns = [...viewport.querySelectorAll<HTMLElement>('.handwork-transcript > [data-from="user"]')];
    const target = by < 0 ? turns.findLast(turn => turn.getBoundingClientRect().top < top - 8) : turns.find(turn => turn.getBoundingClientRect().top > top + 8);
    if (target) viewport.scrollBy({ top: target.getBoundingClientRect().top - top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    else if (by > 0) viewport.scrollTo({ top: viewport.scrollHeight });
  }
  function runKeyCommand(id: string) {
    switch (id) {
      case 'palette': setPaletteOpen(open => !open); break;
      case 'new-chat': runTabAction('new'); break;
      case 'attention': case 'details': runTabAction(id); break;
      case 'next-tab': runTabAction('next'); break;
      case 'previous-tab': runTabAction('previous'); break;
      case 'reopen-tab': runTabAction('reopen'); break;
      case 'close-tab': runTabAction('close'); break;
      case 'shortcuts': setShortcutsOpen(true); break;
      case 'code-view': toggleIdeView(); break;
      case 'find': openFind(); break;
      case 'sidebar': if (narrowSidebar) setNarrowSidebarOpen(open => !open); else setSidebarCollapsed(value => !value); break;
      case 'back': goThroughHistory(-1); break;
      case 'forward': goThroughHistory(1); break;
      case 'terminal': if (workspace) setTerminalOpen(open => !open); else setNotice('Open a project to use its terminal.'); break;
      case 'changes': if (showProjectTools || ideView) { setChangesOpen(value => !value); setActivityOpen(false); setFilesOpen(false); } break;
      case 'browser': openTool('browser', true); break;
      case 'github': if (changesProject) openTool('github', true); else setNotice('Open a project to see its pull requests.'); break;
      case 'side-chat': openTool('side', true); break;
      case 'previous-turn': jumpToTurn(-1); break;
      case 'next-turn': jumpToTurn(1); break;
      case 'stash': stashDraft(); break;
    }
  }
  // Changed shortcuts are read before every other handler, so their old keys stop working too.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.isComposing || onboarding) return;
      const result = resolveKey(chordOf(event, isMac), preferences?.app.keybindings, { code: ideView });
      if (!result.run && !result.block) return;
      // Find uses these keys for the previous match while it is open.
      if (result.run === 'github' && find.open) return;
      if (result.run && result.run !== 'palette' && document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (result.run && settingsOpen && result.run !== 'shortcuts' && result.run !== 'palette') return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (result.run && !event.repeat) runKeyCommand(result.run);
    };
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  });
  // Files, Changes and Activity take the panel back when they are asked for.
  useEffect(() => { if (filesOpen || changesOpen || activityOpen) setToolPanel(''); }, [filesOpen, changesOpen, activityOpen]);
  const drawerProject = ideView ? ideProject : chatProject;
  useEffect(() => {
    if (!api?.listProjectActions || !drawerProject || (pendingChat && !ideView)) return;
    let active = true;
    void api.listProjectActions(drawerProject).then(result => { if (active) setProjectActions({ workspace: drawerProject, actions: result.actions }); }).catch(() => { if (active) setProjectActions({ workspace: drawerProject, actions: [] }); });
    return () => { active = false; };
    // A reply may have edited the project's own list of actions.
  }, [api, drawerProject, pendingChat, ideView, actionsVersion, replies]);
  const actions = projectActions.workspace === drawerProject ? projectActions.actions : [];
  useEffect(() => {
    if (!api?.listCheckpoints || !sessionId) return;
    let active = true;
    void api.listCheckpoints(sessionId).then(items => { if (active) setCheckpoints({ session: sessionId, items }); }).catch(() => {});
    return () => { active = false; };
  }, [api, sessionId, checkpointVersion]);
  const turnCheckpoints = useMemo(() => checkpoints.session === sessionId && !pendingChat ? matchCheckpoints(conversation.entries.filter(entry => entry.kind === 'user').map(entry => entry.rawText ?? entry.text), checkpoints.items) : undefined, [checkpoints, sessionId, pendingChat, conversation.entries]);
  function restored(result: { files: number; undo?: string }) {
    const target = sessionId;
    const message = result.files ? `Restored ${result.files} ${result.files === 1 ? 'file' : 'files'}.` : 'Those files were already as they were before.';
    setNotice(message); setReplies(value => value + 1); projectChangeState.refresh();
    if (result.undo && api) { const undo = result.undo; setNoticeAction({ notice: message, label: 'Undo', run: () => void api.restoreCheckpoint(target, undo, 'reply').then(() => { setNotice('Put back.'); setReplies(value => value + 1); projectChangeState.refresh(); }).catch(cause => setError(cleanError(cause))) }); }
  }
  // After a reply, one likely next message waits in the empty composer.
  useEffect(() => {
    if (!replies || !api?.suggestNextPrompt || !sessionId || busy || preferences?.app.nextPrompt !== true) return;
    let active = true;
    const target = sessionId;
    void api.suggestNextPrompt(target).then(result => { if (active) setNextPrompt({ session: target, text: result.text }); }).catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replies]);
  useEffect(() => { if (busy) setNextPrompt({ session: '', text: '' }); }, [busy]);
  // A link can fill in a new message but never sends it.
  useEffect(() => {
    if (!draftPrompt || !api || !startupReady || picking) return;
    const { text: body, project } = draftPrompt;
    setDraftPrompt(undefined);
    drafts.current.set('', { text: body, files: [] });
    openNewTab(places.includes(project) ? project : '');
    setNotice('This message came from a link. Read it before you send it.');
    focusComposer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftPrompt, api, startupReady, picking]);
  // Files, issues and pull requests load the first time they are asked for with @ or #.
  useEffect(() => {
    if (!api || !lookup || !chatProject || pendingChat) return;
    let active = true;
    if (lookup === 'mention') void api.indexProjectFiles(chatProject).then(result => { if (active) setProjectFiles({ workspace: chatProject, files: result.files }); }).catch(() => {});
    else if (references.workspace !== chatProject) void Promise.allSettled([api.listPullRequests(chatProject, 'open'), api.listIssues(chatProject, 'open')]).then(([pulls, issues]) => {
      if (active) setReferences({ workspace: chatProject, items: [...(pulls.status === 'fulfilled' ? pulls.value.map(item => ({ number: item.number, title: item.title, url: item.url, pull: true })) : []), ...(issues.status === 'fulfilled' ? issues.value.map(item => ({ number: item.number, title: item.title, url: item.url, pull: false })) : [])].sort((a, b) => b.number - a.number) });
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, lookup, chatProject, pendingChat]);
  const mentionItems = useMemo(() => {
    const query = lookupText, base = (file: string) => file.slice(file.lastIndexOf('/') + 1).toLowerCase();
    const files = projectFiles.workspace === chatProject ? projectFiles.files.filter(file => file.toLowerCase().includes(query)) : [];
    files.sort((a, b) => Number(base(b).startsWith(query)) - Number(base(a).startsWith(query)) || Number(base(b).includes(query)) - Number(base(a).includes(query)) || a.length - b.length);
    return [
      ...files.slice(0, 30).map(file => ({ id: `file:${file}`, label: file, icon: <FileCode aria-hidden /> })),
      ...recents.filter(chat => chat.id !== shownSession && !chat.archived && !isPlaceholderTitle(chat.label) && chat.label.toLowerCase().includes(query)).slice(0, 8).map(chat => ({ id: `chat:${chat.id}`, label: chat.label, description: 'Attach this chat', icon: <MessageSquare aria-hidden /> })),
      ...projects.filter(project => project !== homeProject && project.toLowerCase().includes(query)).slice(0, 5).map(project => ({ id: `project:${project}`, label: projectName(project), description: project, icon: <Folder aria-hidden /> })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectFiles, lookupText, chatProject, sessions, projects, shownSession]);
  const referenceItems = references.workspace === chatProject ? references.items.slice(0, 200).map(item => ({ id: `ref:${item.number}`, label: String(item.number), description: item.title, icon: item.pull ? <GitPullRequest aria-hidden /> : <CircleAlert aria-hidden /> })) : [];
  /** Swaps what a suggestion typed for what it stands for. */
  const replaceToken = (token: string, value: string) => setDraft(current => { const index = current.lastIndexOf(token); return index < 0 ? current : current.slice(0, index) + value + current.slice(index + token.length); });
  function useMention(id: string, label: string) {
    if (id.startsWith('project:')) { replaceToken(`@${label} `, `${id.slice(8)} `); return; }
    if (id.startsWith('ref:')) { const item = references.items.find(entry => `ref:${entry.number}` === id); if (item) replaceToken(`#${label} `, `#${item.number} (${item.url}) `); return; }
    if (!id.startsWith('chat:') || !api) return;
    replaceToken(`@${label} `, `“${label}” `);
    void api.chatTranscript(id.slice(5), null).then(result => stageFiles([textAttachment(`${result.title.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 60) || 'Chat'}.md`, result.text, 'text/markdown')])).catch(cause => setError(cleanError(cause)));
  }
  /** Up in an empty composer brings back what was sent before, like a shell; Alt+Up takes back the last queued message. */
  function composerKey(event: React.KeyboardEvent<HTMLTextAreaElement>): boolean {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'v') { plainPaste.current = Date.now(); return false; }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return false;
    if (event.altKey && event.key === 'ArrowUp' && !event.metaKey && !event.ctrlKey && queue.length) { editQueued(queue[queue.length - 1]); return true; }
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return false;
    const sent = shownConversation.entries.filter(entry => entry.kind === 'user' && entry.text.trim()).map(entry => entry.text);
    const browsing = recall.current.index >= 0 && draft === recall.current.text;
    if ((!browsing && draft) || (!browsing && event.key === 'ArrowDown') || !sent.length) return false;
    const index = browsing ? recall.current.index + (event.key === 'ArrowUp' ? -1 : 1) : sent.length - 1;
    if (index < 0) return true;
    const value = sent[index] ?? '';
    recall.current = value ? { index, text: value } : { index: -1, text: '' };
    setDraft(value);
    return true;
  }
  function editQueued(item: QueuedMessage) {
    editQueue(sessionId, items => items.filter(entry => entry.id !== item.id));
    setDraft(current => current.trim() ? `${current.trimEnd()}\n\n${item.text}` : item.text);
    stageFiles(item.files);
    focusComposer();
  }
  /** Stops this reply and sends one queued message in its place; the rest still follow in order. */
  async function interruptWith(item: QueuedMessage) {
    const target = sessionId;
    if (!api || !running.current.has(target)) return;
    interrupting.current.add(target);
    editQueue(target, items => [item, ...items.filter(entry => entry.id !== item.id)]);
    resumeQueue(target);
    try { await api.cancel(target); if (activeSession.current === target) setPermissions([]); }
    catch (cause) { interrupting.current.delete(target); setError(cleanError(cause)); }
  }
  const reviewNotes = useMemo(() => ({ notes, add: (note: Omit<DiffComment, 'id'>) => setNotes(current => [...current, { ...note, id: crypto.randomUUID() }]), remove: (id: string) => setNotes(current => current.filter(note => note.id !== id)) }), [notes]);
  /** Review notes go out with the message they were left for. */
  const withNotes = (body: string) => { if (!notes.length) return body; setNotes([]); return [body, reviewMessage(notes)].filter(Boolean).join('\n\n'); };
  useEffect(() => {
    if (!tabRequest) return;
    setTabRequest(undefined);
    runTabAction(tabRequest.action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabRequest]);
  // Quick entry prompts always start a fresh standalone chat.
  useEffect(() => {
    if (!quickPrompt || !api || blocked || lock.current) return;
    const prompt = quickPrompt;
    setQuickPrompt(undefined);
    void (async () => {
      await sessionAction("chat");
      if (activeSession.current) await send(prompt.text, prompt.attachments);
      else { setDraft(prompt.text); setAttachments(prompt.attachments); }
    })().catch(() => { /* send() already reports the failure and restores the draft. */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickPrompt, api, blocked]);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.altKey) return;
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
      const run = (action: TabAction) => { event.preventDefault(); runTabAction(action); };
      // Control+Tab switches tabs on every platform, as in browsers.
      if (event.ctrlKey && !event.metaKey && event.code === 'Tab') { if (!dialog) run(event.shiftKey ? 'previous' : 'next'); return; }
      if (!(isMac ? event.metaKey : event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (event.shiftKey) {
        if (dialog || event.repeat) return;
        if (event.code === 'BracketRight') run('next');
        else if (event.code === 'BracketLeft') run('previous');
        else if (key === 't') run('reopen');
        else if (key === 'a') run('attention');
        else if (key === 'e' && ideAvailable) { event.preventDefault(); toggleIdeView(); }
        return;
      }
      if (event.repeat) return;
      // Dialogs keep their own keyboard behaviour.
      if (dialog && key !== 'f') return;
      const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
      if (digit) run(digit as TabAction);
      else if (key === 'f' && !document.querySelector('[role="dialog"]')) { event.preventDefault(); openFind(); }
      else if (key === 'n') run('new');
      else if (key === 'w') run('close');
      else if (key === 'i') run('details');
      else if (key === 'j' && ideView) { event.preventDefault(); toggleIdeChat(); }
      else if (key === '/') { event.preventDefault(); setShortcutsOpen(true); }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  // Inside the Electron shell on macOS the system title bar is hidden; leave room for the traffic lights.
  const desktopMac = !!api && !fullscreen && typeof navigator !== "undefined" && /Macintosh/.test(navigator.userAgent);
  const desktopWindows = !!api && !fullscreen && typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent);

  const composerOptions = visibleProviderOptions(options.filter(option => workspace || option.id !== "mode"), providers);
  const activeChat = recents.find(chat => chat.id === sessionId);
  const viewedChat = recents.find(chat => chat.id === shownSession);
  const shortcuts = modelShortcuts(modelPreferences, composerOptions);
  // Versions are offered only between chats that can still be opened.
  const openableChats = new Set(recents.map(chat => chat.id));
  const versionFor = (turn: number): MessageVersion | undefined => {
    const position = versionPosition(chatPreferences, shownSession, turn, openableChats);
    if (!position) return undefined;
    const locked = blocked || busy;
    return { index: position.index, total: position.total, onPrevious: position.previous && !locked ? () => openVersion(position.previous!) : undefined, onNext: position.next && !locked ? () => openVersion(position.next!) : undefined };
  };
  const latestVersionTurn = activeChat ? versionTurns(chatPreferences, activeChat.id, openableChats).at(-1) : undefined;
  const latestVersion = activeChat && latestVersionTurn !== undefined ? versionPosition(chatPreferences, activeChat.id, latestVersionTurn, openableChats) : undefined;
  const currentModel = options.find(option => option.id === "model");
  const commandIcons: Record<string, ReactNode> = { model: <Gauge aria-hidden />, security: <Shield aria-hidden />, account: <Plug aria-hidden />, workspace: <FolderPlus aria-hidden />, session: <SquarePen aria-hidden />, general: <BookText aria-hidden /> };
  const slashItems = desktopSlashCommands.flatMap(command => [command.name, ...(command.showAliases ? command.aliases : [])].map(name => ({
    id: name, label: name, description: commands.find(item => item.name === command.name)?.description || command.description,
    hint: command.input, icon: commandIcons[command.category] || <SettingsIcon aria-hidden />,
  })));
  const keysFor = (id: string) => bindingOf(KEY_COMMANDS.find(item => item.id === id)!, preferences?.app.keybindings) || undefined;
  slashItems.push(...DESKTOP_COMMANDS.filter(command => !slashItems.some(item => item.label === command.name)).map(command => ({ id: command.name, label: command.name, description: command.description, hint: command.hint, icon: <MessagesSquare aria-hidden /> })));
  const paletteActions: PaletteAction[] = [
    ...desktopSlashCommands.map(command => ({ id: `slash:${command.name}`, label: `/${command.name}`, description: command.description, group: 'commands' as const, icon: commandIcons[command.category] || <SettingsIcon aria-hidden />, keywords: command.aliases.map(alias => `/${alias}`).join(' '), disabled: blocked || !api, run: () => { void runCommand(command.name, '').catch(cause => setError(String(cause))); } })),
    { id: "new-chat", label: "New chat", icon: <SquarePen aria-hidden />, shortcut: "Mod+N", keywords: "start conversation", disabled: blocked || !api, run: () => void sessionAction("chat") },
    ...(ideAvailable ? [{ id: "ide-view", label: ideView ? "Leave IDE view" : "IDE view", icon: <CodeXml aria-hidden />, shortcut: "Mod+Shift+E", keywords: "code editor layout workbench files", run: toggleIdeView }] : []),
    ...(ideView ? [{ id: "ide-chat", label: ideSide === "chat" ? "Hide chat" : "Show chat", icon: <MessageSquare aria-hidden />, shortcut: "Mod+J", keywords: "conversation column panel", run: toggleIdeChat }] : []),
    { id: "welcome", label: "Show welcome", icon: <Sparkles aria-hidden />, keywords: "onboarding tour setup first run intro", disabled: !api, run: () => setOnboarding(true) },
    { id: "open-project", label: "Open project…", icon: <FolderPlus aria-hidden />, keywords: "folder workspace add", disabled: blocked || !api, run: openProject },
    { id: "find", label: "Find in chat", icon: <TextSearch aria-hidden />, shortcut: "Mod+F", keywords: "search text conversation", disabled: !shownConversation.entries.length, run: () => openFind() },
    { id: 'slash-commands', label: 'Slash commands', icon: <SquareSlash aria-hidden />, keywords: 'slash commands help', run: () => { setPalettePage('commands'); setPaletteOpen(true); } },
    { id: "prompts", label: "Saved prompts", icon: <BookText aria-hidden />, keywords: "library snippets templates", disabled: !api, run: () => setLibrary({ open: true }) },
    ...(draft.trim() ? [{ id: "save-prompt", label: "Save draft as prompt", icon: <Bookmark aria-hidden />, keywords: "snippet template library", run: () => setLibrary({ open: true, draft }) }] : []),
    { id: "screenshot", label: "Take screenshot", icon: <SquareDashedMousePointer aria-hidden />, keywords: "capture screen window region image attach", disabled: !api?.captureScreen || blocked || capturing || attachments.length >= 10, run: () => void captureScreenshot() },
    { id: "attach", label: "Attach files…", icon: <Paperclip aria-hidden />, keywords: "upload file image", disabled: !api || blocked, run: () => void addFiles() },
    ...(activeChat && conversation.entries.length ? [{ id: "rename", label: "Rename chat…", icon: <Pencil aria-hidden />, keywords: "title", disabled: blocked, run: () => { setChatAction({ kind: "rename", chat: activeChat }); setChatName(activeChat.label); setChatActionError(""); } }] : []),
    ...(activeChat && conversation.entries.length ? [activeChat.archived
      ? { id: "restore", label: "Restore chat", icon: <ArchiveRestore aria-hidden />, keywords: "unarchive archived", run: () => void archiveChat(activeChat, false) }
      : { id: "archive", label: "Archive chat", icon: <Archive aria-hidden />, keywords: "hide finished done", disabled: busy, run: () => void archiveChat(activeChat, true) }] : []),
    ...(recents.some(chat => chat.archived) ? [{ id: "archived", label: "Archived chats", icon: <Archive aria-hidden />, keywords: "archive hidden finished restore filter", run: () => { setPalettePage("archived"); setPaletteOpen(true); } }] : []),
    ...(latestVersion?.previous ? [{ id: "previous-version", label: "Previous version", description: `Version ${latestVersion.index} of ${latestVersion.total}`, icon: <History aria-hidden />, keywords: "regenerate retry edit original branch", disabled: blocked || busy, run: () => openVersion(latestVersion.previous!) }] : []),
    ...(latestVersion?.next ? [{ id: "next-version", label: "Newer version", description: `Version ${latestVersion.index + 2} of ${latestVersion.total}`, icon: <History aria-hidden />, keywords: "regenerate retry edit new branch", disabled: blocked || busy, run: () => openVersion(latestVersion.next!) }] : []),
    ...(currentModel && api?.setModelFavorite ? [{ id: "favorite-model", label: shortcuts.favorite ? "Remove model from favorites" : "Add model to favorites", description: modelDisplayName(currentModel.options.find(choice => choice.value === currentModel.currentValue)?.name ?? currentModel.currentValue), icon: <Star aria-hidden />, keywords: "favorite star pin model", run: () => void favoriteModel(!shortcuts.favorite) }] : []),
    { id: "export-markdown", label: "Export chat as Markdown", icon: <Download aria-hidden />, keywords: "save download share md document", disabled: !api || working || !conversation.entries.length, run: () => void exportChat("current", "markdown") },
    { id: "export-json", label: "Export chat as JSON", icon: <Download aria-hidden />, keywords: "save download backup data", disabled: !api || working || !conversation.entries.length, run: () => void exportChat("current", "json") },
    { id: "chat-details", label: "Chat details", icon: <Info aria-hidden />, shortcut: "Mod+I", keywords: "model provider instructions agents context tokens folders permissions attachments", disabled: !api || !sessionId, run: () => setDetailsOpen(true) },
    ...(attention.some(item => item.kind !== "running") ? [{ id: "next-attention", label: "Next chat that needs you", description: attention.find(item => item.kind !== "running")?.label, icon: <Hand aria-hidden />, shortcut: "Mod+Shift+A", keywords: "approval failed paused blocked attention", run: goToNextAttention }] : []),
    ...(closedTabs.current.length ? [{ id: "reopen-tab", label: "Reopen closed tab", icon: <History aria-hidden />, shortcut: "Mod+Shift+T", keywords: "undo close tab restore", run: () => runTabAction("reopen") }] : []),
    { id: "browser", label: toolPanel === 'browser' ? "Hide browser" : "Browser", icon: <Globe aria-hidden />, group: "view", shortcut: keysFor('browser'), keywords: "web page preview localhost screenshot element", disabled: !api, run: () => openTool('browser', true) },
    { id: "side-chat", label: "Ask on the side", icon: <MessagesSquare aria-hidden />, shortcut: keysFor('side-chat'), keywords: "btw side chat question", disabled: !api || !sessionId, run: () => openSide() },
    ...(changesProject ? [{ id: "github", label: "Pull requests and issues", icon: <GitPullRequest aria-hidden />, group: "view" as const, shortcut: keysFor('github'), keywords: "github pr review merge checks bug", run: () => openTool('github', true) }] : []),
    ...(drawerProject ? [{ id: "terminal", label: terminalOpen ? "Hide terminal" : "Terminal", icon: <SquareTerminal aria-hidden />, group: "view" as const, shortcut: ideView ? 'Control+`' : keysFor('terminal'), keywords: "shell console command line", run: () => setTerminalOpen(open => !open) },
      { id: "add-action", label: "Add a project action…", icon: <CodeXml aria-hidden />, keywords: "script run command button", run: () => setEditingAction({}) }] : []),
    ...actions.map(action => { const { icon: ActionIcon } = ACTION_ICONS[action.icon]; return { id: `action-${action.id}`, label: action.name, description: action.command, icon: <ActionIcon aria-hidden />, keywords: 'run project action script', run: () => runAction(action) }; }),
    ...(homeProject && projects.includes(homeProject) ? [{ id: "new-worktree", label: "New worktree…", icon: <GitBranchPlus aria-hidden />, keywords: "branch parallel copy checkout", run: () => setWorktreeProject(homeProject) }] : []),
    { id: "clone", label: "Clone a repository…", icon: <Download aria-hidden />, keywords: "git github download project", disabled: !api, run: () => setCloning(true) },
    { id: "schedule", label: "Scheduled messages", icon: <CalendarClock aria-hidden />, keywords: "cron recurring automation task repeat", disabled: !api, run: () => { setSettingsSection('scheduled'); setSettingsOpen(true); } },
    { id: "usage", label: "Usage", icon: <Gauge aria-hidden />, keywords: "tokens cost statistics heatmap", disabled: !api, run: () => { setSettingsSection('usage'); setSettingsOpen(true); } },
    ...(activeChat && conversation.entries.length ? [
      { id: "fork", label: "Continue in a new chat", icon: <GitFork aria-hidden />, keywords: "fork branch copy conversation", disabled: blocked || busy, run: () => void forkChat(activeChat.id) },
      { id: "retitle", label: "Write a new title", icon: <Sparkles aria-hidden />, keywords: "rename generate regenerate name", disabled: busy, run: () => void retitleChat(activeChat) },
      { id: "copy-chat", label: "Copy chat as Markdown", icon: <BookText aria-hidden />, keywords: "clipboard transcript share", run: () => void api?.chatTranscript(activeChat.id, null).then(result => navigator.clipboard.writeText(result.text)).then(() => setNotice('Chat copied.')).catch(cause => setError(cleanError(cause))) }] : []),
    ...(draft.trim() || stash.length ? [{ id: "stash", label: draft.trim() ? "Set draft aside" : "Bring back a draft", icon: <Layers aria-hidden />, shortcut: keysFor('stash'), keywords: "stash save later message", run: stashDraft }] : []),
    { id: "settings", label: "Settings", icon: <SettingsIcon aria-hidden />, shortcut: "Mod+,", keywords: "preferences options", run: () => setSettingsOpen(true) },
    { id: "shortcuts", label: "Keyboard shortcuts", icon: <Keyboard aria-hidden />, shortcut: "Mod+/", keywords: "keys hotkeys keybindings help reference", run: () => setShortcutsOpen(true) },
    ...(showProjectTools ? [
      { id: "activity", label: activityOpen ? "Hide activity" : "Show activity", icon: <Activity aria-hidden />, group: "view" as const, keywords: "tools panel", run: () => { setActivityOpen(value => !value); setChangesOpen(false); } },
      { id: "changes", label: changesOpen ? "Hide changes" : "Review changes", icon: <GitCompare aria-hidden />, group: "view" as const, keywords: "diff git files panel", run: () => { setChangesOpen(value => !value); setActivityOpen(false); } },
    ] : []),
  ];
  const pageIcons: Record<string, ReactNode> = { model: <Cpu aria-hidden />, provider: <Plug aria-hidden />, effort: <Gauge aria-hidden />, mode: <Shield aria-hidden /> };
  const pageLabels: Record<string, string> = { model: "Switch model", provider: "Switch provider", effort: "Reasoning effort", mode: "Session mode" };
  const palettePages: PaletteChoicePage[] = [
    ...composerOptions.filter(option => option.id in pageLabels && option.options.length > 0).map(option => ({ id: option.id, label: pageLabels[option.id], icon: pageIcons[option.id], option, disabled: busy || working || picking || navigating || unavailable })),
    { id: "theme", label: "Theme", icon: <SunMoon aria-hidden />, option: { id: "theme", name: "Theme", currentValue: preferences?.app.theme ?? "system", options: [{ value: "system", name: "System" }, { value: "light", name: "Light" }, { value: "dark", name: "Dark" }] } },
  ];

  const composer = <div className="handwork-composer" onDragOver={event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDrop={event => {
    event.preventDefault(); if (!blocked) void stageDroppedFiles(Array.from(event.dataTransfer.files)).catch(cause => setError(String(cause)));
  }}>
    {(draftRestored || recoveringDraft || orphanDrafts.length > 0) && <div className="handwork-draft-recovery">
      {(draftRestored || recoveringDraft) && <span role="status" className="handwork-draft-recovery-status"><RotateCcw aria-hidden width={14} height={14} />{recoveringDraft ? 'Restoring draft…' : 'Draft restored'}</span>}
      {orphanDrafts.length > 0 && <Menu>
        <MenuTrigger render={<Button className="handwork-draft-recovery-trigger" size="xs" variant="ghost" disabled={blocked || !sessionId} />}><History aria-hidden width={14} height={14} />{orphanDrafts.length} saved {orphanDrafts.length === 1 ? 'draft' : 'drafts'}</MenuTrigger>
        <MenuPopup side="top" align="start" className="handwork-draft-recovery-menu" aria-label="Saved unsent messages">
          {(draft || attachments.length > 0) && <p className="handwork-draft-recovery-hint">Clear your message or open a new chat to restore another draft.</p>}
          {orphanDrafts.map(entry => <MenuItem key={entry.id} className="handwork-draft-recovery-item" disabled={!!draft || attachments.length > 0} onClick={() => void recoverDraft(entry)}><span>{entry.text.trim().slice(0, 80) || entry.files.map(file => file.name).join(', ').slice(0, 80) || 'Unsent message'}</span></MenuItem>)}
        </MenuPopup>
      </Menu>}
    </div>}
    {queue.length > 0 && !pendingChat && <HandworkQueue items={queue} paused={queuePaused} restored={restoredQueues.has(sessionId)} busy={busy}
      onResume={() => resumeQueue(sessionId)}
      onSendNow={() => resumeQueue(sessionId)}
      onEdit={editQueued} onMove={(item, by) => editQueue(sessionId, items => moveItem(items, item.id, by))} onInterrupt={item => void interruptWith(item)}
      onRemove={item => editQueue(sessionId, items => items.filter(entry => entry.id !== item.id))}
      onClear={() => {
        const target = sessionId; const removed = queue;
        editQueue(target, () => []);
        const message = `Removed ${removed.length} queued message${removed.length === 1 ? "" : "s"}.`;
        setNotice(message);
        setNoticeAction({ notice: message, label: "Undo", run: () => { editQueue(target, items => [...removed, ...items.filter(item => !removed.some(entry => entry.id === item.id))]); setPausedQueues(current => new Set(current).add(target)); } });
      }} />}
    {viewedChat?.archived && <div className="handwork-archived-banner" role="status"><Archive aria-hidden width={14} height={14} /><span>This chat is archived. Sending a message restores it.</span><Button size="xs" variant="outline" onClick={() => void archiveChat(viewedChat, false)}><ArchiveRestore aria-hidden width={12} height={12} />Restore</Button></div>}
    {landing && <HandworkProjectTab project={greetingProject} projects={projects} disabled={!api || picking} onChoose={chooseProject} onOpenProject={openProject}
      home={worktreeMap.get(greetingProject)?.project} onNewWorktree={projects.includes(homeOf(greetingProject)) ? () => setWorktreeProject(homeOf(greetingProject)) : undefined}
      branch={landingBranch?.workspace === greetingProject ? landingBranch.branch : undefined} changes={landingDirty} />}
    <PromptBar sendKey={preferences?.app.sendKey} value={draft} onValueChange={setDraft} hasExternalAttachments={attachments.length > 0 || notes.length > 0}
      mentions={mentionItems} references={referenceItems} onSuggestionQuery={query => { setLookup(query && query.kind !== 'command' ? query.kind : ''); setLookupText(query?.text ?? ''); }} onInputKey={composerKey}
      suggestedText={!busy && !blocked && nextPrompt.session === sessionId && !attachments.length ? nextPrompt.text || undefined : undefined} placeholder={busy && !pendingChat ? "Queue a follow-up…" : shownConversation.entries.length ? "Reply to Handwork…" : workspaceName ? "Describe a task or ask a question…" : "Ask Handwork…"}
      onQueue={busy && !pendingChat ? ({ text: queued }) => {
        dictation.cancel();
        // A side question doesn't wait for this reply.
        const aside = parseSlashCommand(queued);
        if (aside && (aside.name === 'side' || aside.name === 'btw')) { openSide(aside.args, true); return; }
        queued = aside && !attachments.length ? queued : withNotes(queued);
        const target = sessionId;
        editQueue(target, items => [...items, { id: crypto.randomUUID(), text: queued, files: attachments, queuedAt: Date.now() }]);
        setAttachments([]); setRejectedFiles([]);
      } : undefined}
      disabled={!api || picking || recoveringDraft || (!pendingChat && (working || navigating || !sessionId))} submitDisabled={writable ? !api || !!firstMessage : unavailable || blocked} onStop={busy && !pendingChat ? () => void cancel() : undefined}
      commands={pendingChat ? [] : [...slashItems, ...prompts.map(prompt => ({ id: `prompt:${prompt.id}`, label: promptSlug(prompt), description: prompt.title, icon: <BookText /> }))]}
      onItemSelect={(item, kind) => {
        if (kind !== 'command') { useMention(item.id, item.label); return; }
        const prompt = item.id.startsWith("prompt:") ? prompts.find(entry => `prompt:${entry.id}` === item.id) : undefined;
        if (!prompt) {
          // A menu selection is an action, not text that needs another press of Send.
          if (!/^\/[\w-]*$/.test(draft.trim())) return;
          setDraft('');
          void runCommand(item.label, '').catch(cause => setError(String(cause)));
          return;
        }
        // Swap the typed /name for the prompt itself.
        const token = `/${item.label} `;
        setDraft(current => { const index = current.lastIndexOf(token); return index < 0 ? current : current.slice(0, index) + current.slice(index + token.length); });
        usePrompt(prompt);
      }}
      onPaste={event => {
        if (blocked) return;
        const files = Array.from(event.clipboardData.files);
        const pasted = files.length ? '' : event.clipboardData.getData('text/plain');
        if (pasted && isLargePaste(pasted) && Date.now() - plainPaste.current > 1000 && attachmentsRef.current.length < 10) {
          event.preventDefault();
          stageFiles([textAttachment('Pasted text.txt', pasted)]);
          setNotice(`Long text added as a file. ${shortcutLabel('Mod+Shift+V')} pastes it into the message instead.`);
          return;
        }
        if (!files.length) return;
        event.preventDefault();
        void stageDroppedFiles(files).catch(cause => setError(String(cause)));
      }}
      onSubmit={({ text }) => {
        dictation.cancel();
        const typed = parseSlashCommand(text);
        // A side question leaves staged files where they are; other commands can't take any.
        const command = attachments.length && typed?.name !== 'side' && typed?.name !== 'btw' ? null : typed;
        if (command) { void runCommand(command.name, command.args).catch(cause => { setError(String(cause)); setDraft(current => current || text); }); return; }
        text = withNotes(text);
        if (writable && pendingChat) {
          setFirstMessage({ text, files: attachmentsRef.current, context: contextAttachments(), request: pendingChat });
          setDraft(''); setAttachments([]); attachmentsRef.current = []; setRejectedFiles([]);
          return;
        }
        const target = sessionId;
        void send(text, undefined, { context: contextAttachments() }).catch(() => { if (activeSession.current === target) setDraft(current => current || text); });
      }}
      attachmentPreview={(attachments.length > 0 || rejectedFiles.length > 0 || sharedContext || notes.length > 0) && <>{notes.length > 0 && <div className="handwork-editor-context">
        <HoverTooltip content={notes.map(note => `${note.path}:${note.line} ${note.text}`).join('\n')}><span className="handwork-editor-context-chip"><GitCompare aria-hidden width={13} height={13} /><span className="handwork-editor-context-name">{notes.length} review {notes.length === 1 ? 'note' : 'notes'}</span></span></HoverTooltip>
        <button type="button" className="handwork-editor-context-remove" aria-label="Remove review notes" title="Remove review notes" onClick={() => setNotes([])}><IconClose size={12} /></button>
      </div>}{sharedContext && <div className="handwork-editor-context">
        <HoverTooltip content={`${sharedContext.selection ? 'The selection' : 'This file'} goes with your message${sharedContext.selection ? '' : `. Select lines, or press ${shortcutLabel("Mod+L")}, to send just those`}.`}>
          <span className="handwork-editor-context-chip">{sharedContext.selection ? <TextSelect aria-hidden width={13} height={13} /> : <FileCode aria-hidden width={13} height={13} />}
            <span className="handwork-editor-context-name">{sharedContext.path.split('/').pop()}</span>
            {sharedContext.selection && <span className="handwork-editor-context-lines">{sharedContext.selection.fromLine === sharedContext.selection.toLine ? `line ${sharedContext.selection.fromLine}` : `lines ${sharedContext.selection.fromLine}–${sharedContext.selection.toLine}`}</span>}
          </span>
        </HoverTooltip>
        <button type="button" className="handwork-editor-context-remove" aria-label={`Don’t send ${sharedContext.path.split('/').pop()}`} title="Don’t send this" onClick={() => setContextSetAside(contextKey)}><IconClose size={12} /></button>
      </div>}{(attachments.length > 0 || rejectedFiles.length > 0) && <HandworkAttachmentTray files={attachments} rejected={rejectedFiles} onRemove={index => setAttachments(current => current.filter((_, i) => i !== index))} onDismissRejected={() => setRejectedFiles([])} />}</>}
      leadingActions={<Menu>
        <MenuTrigger render={<Button className="handwork-attach" size="icon" variant="ghost" aria-label="Add files, screenshots, and prompts" title="Add files, screenshots, and prompts" disabled={!api || blocked || capturing} />}><IconPlus size={18} /></MenuTrigger>
        <MenuPopup side="top" align="start" sideOffset={10} className="handwork-composer-menu" aria-label="Add to message">
          <MenuItem onClick={() => void addFiles()}><Paperclip aria-hidden />Attach files…</MenuItem>
          <MenuItem disabled={!api?.captureScreen || attachments.length >= 10} onClick={() => void captureScreenshot()}><SquareDashedMousePointer aria-hidden />Take screenshot</MenuItem>
          <MenuSeparator />
          <MenuItem onClick={() => setLibrary({ open: true })}><BookText aria-hidden />Saved prompts…<MenuShortcut>/</MenuShortcut></MenuItem>
          <MenuItem disabled={!draft.trim()} onClick={() => setLibrary({ open: true, draft })}><Bookmark aria-hidden />Save as prompt…</MenuItem>
          <MenuSeparator />
          <MenuItem disabled={!draft.trim()} onClick={stashDraft}><Layers aria-hidden />Set draft aside{keysFor('stash') && <MenuShortcut>{shortcutLabel(keysFor('stash')!)}</MenuShortcut>}</MenuItem>
          {stash.slice(0, 6).map(item => <MenuItem key={item.id} className="handwork-draft-recovery-item" title={item.text.slice(0, 400)} onClick={() => useStash(item.id)}><Undo2 aria-hidden /><span>{item.text.trim().slice(0, 60)}</span></MenuItem>)}
        </MenuPopup>
      </Menu>}
      actions={<>
        <ComposerOptions options={composerOptions} browsingOnly={!sessionId && composerOptions.length > 0} disabled={busy || working || picking || navigating || unavailable} syncing={configuring} onChange={(id, value) => void configure(id, value)}
          shortcuts={shortcuts} onChooseModel={model => void chooseModel(model)} onFavorite={api?.setModelFavorite ? favorite => void favoriteModel(favorite) : undefined} />
        {dictation.status.available && (dictation.phase === 'idle'
          ? <Button size="icon-sm" variant="ghost" aria-label="Dictate offline" title="Dictate offline · English" disabled={unavailable || blocked} onClick={() => void dictation.toggle()}><IconMic size={16} /></Button>
          : <HandworkDictation phase={dictation.phase} level={dictation.level} startedAt={dictation.startedAt} onStop={() => void dictation.toggle()} onCancel={dictation.cancel} />)}
      </>} />
  </div>;
  // Open chats and their details; in the IDE view they head the chat column instead of the title row.
  // A chat being started has its tab at once, until its session takes its place.
  const openTabs = startingChat ? [...tabs, { id: STARTING_TAB, label: 'New chat', workspace: pendingChat?.workspace }] : tabs;
  const chatTabs = <HandworkTabs tabs={freshChat ? openTabs.filter(tab => tab.id !== (startingChat ? STARTING_TAB : shownSession)) : openTabs} activeId={startingChat ? STARTING_TAB : shownSession} titleOf={tab => chatPreferences[tab.id]?.title || tab.label} running={runningSessions} unread={unread} attention={attentionKinds}
    selectDisabled={picking || !api} closeDisabled={picking || !api} newDisabled={picking || !api}
    onSelect={tab => { if (tab.id !== STARTING_TAB) openChat({ ...tab, label: chatPreferences[tab.id]?.title || tab.label }); }} onClose={id => { if (id !== STARTING_TAB) closeTab(id); }}
    onNew={() => chooseProject(workspace)} />;
  // With the engine or session gone, the error itself offers the way back.
  const canReconnect = !!api && !sessionId && !working && !pendingChat && (!!workspace || shownConversation.entries.length > 0);
  const detailsButton = <Button className="handwork-details-trigger" size="icon-sm" variant="ghost" aria-label="Chat details" title={`Chat details (${shortcutLabel("Mod+I")})`} aria-haspopup="dialog" disabled={!api || !sessionId || !!pendingChat} onClick={() => setDetailsOpen(true)}><Info aria-hidden width={15} height={15} /></Button>;
  return <main className={`handwork-app ${desktopWindows ? 'handwork-windows' : ''} ${desktopMac ? "handwork-mac" : ""}`} data-narrow={narrowSidebar || undefined} data-docking={docking || undefined}>
    {desktopMac && <div aria-hidden className="app-drag handwork-titlebar" />}
    {desktopWindows && api && <HandworkWindowControls api={api} maximized={maximized} onState={state => { setFullscreen(state.fullscreen); setMaximized(state.maximized); }} />}
    <Dialog open={!!projectToDelete} onOpenChange={open => { if (!open) setProjectToDelete(undefined); }}>
      <DialogPopup className="handwork-chat-dialog" data-tone="danger" initialFocus={() => document.getElementById("handwork-project-cancel")} finalFocus={() => document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]')}>
        <form onSubmit={event => { event.preventDefault(); void deleteProject(); }}>
          <DialogHeader><HandworkDialogCloth /><DialogTitle>Delete project?</DialogTitle><DialogDescription>It leaves Projects. Files on disk and chats will not be deleted, and you can add the folder again later.</DialogDescription></DialogHeader>
          <DialogBody><div className="handwork-dialog-slip"><strong>{projectToDelete?.split('/').filter(Boolean).pop()}</strong><code>{projectToDelete}</code></div></DialogBody>
          <DialogFooter><Button id="handwork-project-cancel" type="button" variant="ghost" onClick={() => setProjectToDelete(undefined)}>Cancel</Button><Button type="submit" variant="destructive" data-dangerous="">Delete project</Button></DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
    <Dialog open={!!chatAction} onOpenChange={open => { if (!open && !savingChat) setChatAction(undefined); }}>
      <DialogPopup className="handwork-chat-dialog" data-tone={chatAction?.kind === "delete" ? "danger" : undefined} showCloseButton={!savingChat} initialFocus={() => document.getElementById(chatAction?.kind === "rename" ? "handwork-chat-name" : "handwork-chat-cancel")} finalFocus={() => document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]')}>
        <form onSubmit={event => { event.preventDefault(); void saveChatAction(); }}>
          <DialogHeader><HandworkDialogCloth /><DialogTitle>{chatAction?.kind === "rename" ? "Rename chat" : "Delete chat?"}</DialogTitle><DialogDescription>{chatAction?.kind === "rename" ? "Choose a name you’ll recognize in your sidebar." : "It will be permanently deleted. This cannot be undone."}</DialogDescription></DialogHeader>
          {chatAction?.kind === "rename" && <DialogBody><label className="sr-only" htmlFor="handwork-chat-name">Chat name</label><Input id="handwork-chat-name" value={chatName} onFocus={event => event.target.select()} onChange={event => setChatName(event.target.value)} maxLength={200} placeholder="Name this chat" required disabled={savingChat} /></DialogBody>}
          {chatAction?.kind === "delete" && <DialogBody><div className="handwork-dialog-slip"><strong>{chatAction.chat.label}</strong>{chatAction.chat.workspace && <code>{projectName(chatAction.chat.workspace)}</code>}</div></DialogBody>}
          {chatActionError && <p role="alert" className="handwork-chat-action-error">{chatActionError}</p>}
          <DialogFooter><Button id="handwork-chat-cancel" type="button" variant="ghost" disabled={savingChat} onClick={() => setChatAction(undefined)}>Cancel</Button><Button type="submit" variant={chatAction?.kind === "delete" ? "destructive" : "default"} data-dangerous={chatAction?.kind === "delete" ? "" : undefined} disabled={savingChat || (chatAction?.kind === "rename" && !chatName.trim())}>{savingChat ? "Saving…" : chatAction?.kind === "rename" ? "Save" : "Delete"}</Button></DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
    <HandworkCommandPalette open={paletteOpen} initialPage={palettePage} onOpenChange={open => { setPaletteOpen(open); if (!open) setPalettePage(''); }} api={api} chats={chatRows} projects={projects} prompts={prompts} actions={paletteActions} pages={palettePages}
      models={shortcuts} onChooseModel={model => void chooseModel(model)}
      onOpenChat={(chat, query) => { openChat(chat); if (query) openFind(query); }} onNewProjectChat={project => chooseProject(project)}
      onUsePrompt={usePrompt} onChoose={(id, value) => { if (id === "theme") void chooseTheme(value as "system" | "light" | "dark"); else void configure(id, value); }} />
    <HandworkPromptLibrary open={library.open} newDraft={library.draft} onOpenChange={open => setLibrary({ open })} api={api} prompts={prompts} onPromptsChange={setPrompts} onUse={usePrompt} />
    <PromptFillDialog prompt={fillingPrompt} onCancel={() => setFillingPrompt(undefined)} onInsert={insertPrompt} />
    <HandworkFileViewer file={viewingFile} api={api} onClose={() => setViewingFile(undefined)} />
    <HandworkCommandReport command={reportCommand} api={api} onClose={() => setReportCommand(undefined)} />
    <HandworkChatDetails open={detailsOpen} onOpenChange={setDetailsOpen} api={api} title={activeChat?.label || conversation.title || "New chat"} chatId={sessionId || undefined} options={options} conversation={withSavedUsage(conversation, chatPreferences[sessionId]?.usage)} onOpenSettings={() => setSettingsOpen(true)} onOpenFile={setViewingFile} />
    <HandworkShortcuts open={shortcutsOpen} onOpenChange={setShortcutsOpen} preferences={preferences?.app} desktop={!!api} />
    <SidebarNav collapsed={sidebarAway && !(peekable && sidebarPeek)}
      // The toggle in a floating sidebar keeps it open.
      onCollapsedChange={collapsed => { if (narrowSidebar) { setNarrowSidebarOpen(peekable || !collapsed); setSidebarPeek(false); } else if (peekable) { window.clearTimeout(peekTimer.current); setDocking(sidebarPeek); setSidebarCollapsed(false); setSidebarPeek(false); } else setSidebarCollapsed(collapsed); }}
      data-peek={peekable && sidebarPeek ? "" : undefined} data-ide-rail={sidebarAway && !sidebarPeek ? "" : undefined} data-float={sidebarAway && sidebarFloat ? "" : undefined} onPointerEnter={peekable ? () => peek(true) : undefined} onPointerLeave={peekable ? () => peek(false) : undefined} collapsedFooter={peekable ? <span className="handwork-sidebar-edge" aria-hidden><i /></span> : undefined} className="handwork-sidebar" header={<div className="handwork-sidebar-heading"><span className="handwork-mark-tile" aria-hidden><HandworkMark /></span><h1 data-slot="handwork-brand" className="handwork-brand">Handwork</h1></div>}
      items={settingsOpen || ideView ? [] : [{ id: 'search', label: 'Search chats', icon: <Search aria-hidden width={16} height={16} />, badge: keysFor('palette') ? shortcutLabel(keysFor('palette')!) : undefined }]} onNavigate={() => { setNarrowSidebarOpen(false); setPaletteOpen(true); }} threads={[]} onThreadSelect={() => {}}
      newChatDetail={workspaceName || 'General'} newChatShortcut={shortcutLabel('Mod+N')}
      onNewChat={settingsOpen || ideView ? undefined : () => { setNarrowSidebarOpen(false); chooseProject(workspace); }}
      content={settingsOpen ? <div className="handwork-settings-rail" ref={setSettingsNavHost} /> : ideView ? <div className="handwork-ide-tree" ref={setIdeTreeHost} /> : <HandworkSidebarContent layout={preferences?.app.sidebarLayout} attention={attentionKinds} projects={projects} sessions={freshChat ? chatRows.filter(chat => chat.id !== shownSession) : chatRows} activeSession={shownSession} runningSession={sessionId} runningSessions={runningSessions} unreadSessions={unread} queuedSessions={queuedCounts} busy={busy} connecting={working || navigating} disabled={picking || !api} chatDisabled={picking || !api}
        preferences={chatPreferences} worktrees={worktreeMap} settleDays={preferences?.app.autoSettleDays} onSettle={(chat, settled) => void settleChat(chat, settled)} onSnooze={(chat, until) => void snoozeChat(chat, until)} onUnread={chat => void updateChatVersions(chat.id, { unread: true }).catch(cause => setError(cleanError(cause)))}
        onRetitle={chat => void retitleChat(chat)} onFork={chat => void forkChat(chat.id)} onNewWorktree={setWorktreeProject} onRemoveWorktree={setRemovingWorktree} onClone={() => setCloning(true)}
        onDismissIssue={clearIssue} onDeleteProject={project => setProjectToDelete(project)}
        onAdd={openProject} onNewProjectChat={project => chooseProject(project)} onChat={chat => { setNarrowSidebarOpen(false); const item = attention.find(item => item.id === chat.id); if (item) openAttention(item); else openChat(chat); }} openSessions={tabs.map(tab => tab.id)} onClose={closeTab} onPin={chat => void pinChat(chat)} onArchive={(chat, archived) => void archiveChat(chat, archived)}
        onRename={chat => { setChatAction({ kind: "rename", chat }); setChatName(chat.label); setChatActionError(""); }} onDelete={chat => { setChatAction({ kind: "delete", chat }); setChatActionError(""); }} />}
      footer={<div className="handwork-sidebar-footer-stack"><HandworkProviderUpdates api={api} ready={providersReady} providers={providers.filter(provider => provider.connected).map(provider => provider.id)} /><HandworkUpdate api={api} busy={busy || working || configuring || !!busyProvider} prepareRestart={prepareUpdateRestart} /><div className="handwork-sidebar-footer"><Button variant="ghost" size="sm" aria-label="Settings" title="Settings" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(true)}><IconSettings size={16} /><span data-sidebar-fade>Settings</span></Button><div className="handwork-provider-usage-icons"><Button variant="ghost" size="icon-sm" aria-label="Scheduled messages" title="Scheduled messages" onClick={() => { setNarrowSidebarOpen(false); setSettingsSection('scheduled'); setSettingsOpen(true); }}><CalendarClock aria-hidden width={16} height={16} /></Button>{providers.filter(provider => provider.connected && ['codex', 'claude'].includes(provider.id)).map(provider => <HandworkSubscriptionUsage key={provider.id} api={api} active provider={provider.id === 'claude' ? 'claude' : 'codex'} compact />)}</div></div></div>} />
    {/* The floating sidebar arrives as whole cloth, which comes apart to show it. */}
    {peekable && sidebarPeek && <div className="handwork-peek-cloth" aria-hidden><i /><i /><i /></div>}
    <section className="handwork-workspace" aria-label="Conversation workspace" hidden={settingsOpen} data-landing={(landing && !ideView) || undefined} data-fresh={freshChat || undefined}>
      <header className="handwork-header" aria-label="Conversation toolbar">
        {(sidebarAway || narrowSidebar) && !ideView && <div className="handwork-header-nav">
          <Button size="icon-sm" variant="ghost" aria-label="New chat" title={`New chat (${shortcutLabel('Mod+N')})`} disabled={picking || !api} onClick={() => chooseProject(workspace)}><SquarePen aria-hidden width={16} height={16} /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Search chats" title={`Search chats (${shortcutLabel('Mod+K')})`} onClick={() => setPaletteOpen(true)}><Search aria-hidden width={16} height={16} /></Button>
          <HandworkUpdate api={api} busy={busy || working || configuring || !!busyProvider} compact prepareRestart={prepareUpdateRestart} />
        </div>}
        {sidebarAway && ideView && <Button className="handwork-ide-settings" size="icon-sm" variant="ghost" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}><IconSettings size={16} /></Button>}
        {ideView ? <div className="handwork-ide-file-tabs" ref={setIdeTabsHost} /> : chatTabs}
        <div className="handwork-header-drag" aria-hidden />
        {!ideView && !(showProjectTools || ideAvailable) && detailsButton}
        {(showProjectTools || ideAvailable) && <div className="handwork-header-actions">
          {ideView && <div className="handwork-ide-pane-actions" ref={setIdeActionsHost} />}
          {/* Three controls: the Changes tab (the panel people reach for most,
              with its live count), a labelled way into the code view, and one
              More menu for everything else, so nothing up here is a riddle. */}
          <ProjectActionsButton actions={actions} workspace={drawerProject} onRun={runAction} onEdit={action => setEditingAction({ action })} />
          {(showProjectTools || ideView) && <div className="handwork-header-segments" role="group" aria-label="Side panels">
          {ideView && <Button id="handwork-chat-trigger" size="xs" variant="ghost" aria-pressed={ideSide === "chat"} title={`${ideSide === "chat" ? "Hide chat" : "Show chat"} (${shortcutLabel("Mod+J")})`} onClick={toggleIdeChat}>Chat</Button>}
          <ChangesTrigger open={changesOpen} fileCount={projectChangeState.snapshot?.totalFiles ?? 0} added={changesComplete ? addedLines : undefined} removed={changesComplete ? removedLines : undefined} onClick={() => { setChangesOpen(value => !value); setActivityOpen(false); setFilesOpen(false); }} />
          </div>}
          <Button id="handwork-ide-trigger" size="xs" variant="ghost" aria-pressed={ideView} title={`${ideView ? "Leave code view" : "Open code view"} (${shortcutLabel("Mod+Shift+E")})`} onClick={toggleIdeView}><CodeXml aria-hidden width={14} height={14} />Code</Button>
          <Menu>
            <MenuTrigger render={<Button id="handwork-more-trigger" className="handwork-header-more" size="icon-sm" variant="ghost" aria-label="More" title="More" />}><Ellipsis aria-hidden width={16} height={16} /></MenuTrigger>
            <MenuPopup align="end" sideOffset={6} className="handwork-header-menu" aria-label="More">
              {!ideView && showProjectTools && <MenuItem onClick={() => { setFilesOpen(value => !value); setChangesOpen(false); setActivityOpen(false); }}><FolderTree aria-hidden />Files{filesOpen && <Check aria-hidden className="handwork-header-menu-on" />}</MenuItem>}
              {(showProjectTools || ideView) && <MenuItem onClick={() => { setActivityOpen(value => !value || filesOpen || changesOpen); setChangesOpen(false); setFilesOpen(false); }}><Activity aria-hidden />Activity{activityOpen && !filesOpen && !changesOpen && <Check aria-hidden className="handwork-header-menu-on" />}</MenuItem>}
              <MenuSeparator />
              {(['browser', 'github', 'side'] as const).map(panel => <MenuItem key={panel} disabled={panel === 'side' ? !sessionId : panel === 'github' && !changesProject} onClick={() => openTool(panel, true)}>{panel === 'browser' ? <Globe aria-hidden /> : panel === 'github' ? <GitPullRequest aria-hidden /> : <MessagesSquare aria-hidden />}{TOOL_TITLES[panel]}{toolPanel === panel ? <Check aria-hidden className="handwork-header-menu-on" /> : keysFor(panel === 'side' ? 'side-chat' : panel) && !(ideView && panel === 'github') && <MenuShortcut>{shortcutLabel(keysFor(panel === 'side' ? 'side-chat' : panel)!)}</MenuShortcut>}</MenuItem>)}
              {drawerProject && !ideView && <MenuItem onClick={() => setTerminalOpen(open => !open)}><SquareTerminal aria-hidden />Terminal{terminalOpen ? <Check aria-hidden className="handwork-header-menu-on" /> : keysFor('terminal') && <MenuShortcut>{shortcutLabel(keysFor('terminal')!)}</MenuShortcut>}</MenuItem>}
              {drawerProject && !actions.length && <MenuItem onClick={() => setEditingAction({})}><IconPlus size={16} />Add a project action…</MenuItem>}
              {!ideView && <>{<MenuSeparator />}<MenuItem disabled={!api || !sessionId || !!pendingChat} onClick={() => setDetailsOpen(true)}><Info aria-hidden />Chat details<MenuShortcut>{shortcutLabel("Mod+I")}</MenuShortcut></MenuItem></>}
            </MenuPopup>
          </Menu>
        </div>}
      </header>
      {!api && <p className="handwork-notice">Open the Electron app with npm run desktop:dev to use local Handwork. This browser preview cannot access your files or run commands.</p>}
      <div ref={workspaceBody} className="handwork-workspace-body" data-switching={loadingVersion || undefined} data-layout={ideView ? "ide" : undefined} data-side={ideView ? ideSide : undefined} style={ideView && ideSideWidth ? { "--handwork-ide-side-width": `${ideSideWidth}px` } as CSSProperties : undefined}>
      {ideView && <><aside className="handwork-review-panel handwork-ide-main" data-panel="files" aria-label="Code"><div className="handwork-panel-content"><HandworkWorkbench api={api} workspace={ideProject} request={workbenchRequest} treeHost={ideTreeHost} tabsHost={ideTabsHost ?? undefined} actionsHost={ideActionsHost ?? undefined} onContext={setEditorContext} onAsk={askAboutSelection} refresh={replies}
          projects={{ list: projects, onSwitch: switchProject, onOpen: openProject }} /></div></aside>
        {ideSide === "chat" && <div className="handwork-ide-chat-head" role="group" aria-label="Chats">{chatTabs}{detailsButton}</div>}
        {/* With the column closed, a tab on the code's edge says where the chat went. */}
        {ideSide === "none" && <button type="button" className="handwork-ide-chat-reveal" title={`Show chat (${shortcutLabel("Mod+J")})`} onClick={toggleIdeChat}><MessageSquare aria-hidden width={14} height={14} /><span>Chat</span></button>}
        {ideSide !== "none" && <ResizeHandle className="handwork-review-resize" orientation="vertical" direction={-1} label={ideSide === "chat" ? "Resize chat" : "Resize panel"} min={300}
          max={() => (workspaceBody.current?.clientWidth ?? 1200) - 420}
          measure={() => (ideSide === "chat" ? workspaceBody.current?.querySelector(":scope > .handwork-thread") : reviewPanel.current)?.getBoundingClientRect().width} onResize={setIdeSideWidth} />}</>}
      <HandworkConversation landing={landing} sessionKey={scrollKey} busy={busy || working || !!pendingChat}
        overlay={<HandworkFindBar open={find.open && !landing} focusSignal={find.focus} query={find.query} sessionKey={shownSession} onQueryChange={query => setFind(current => ({ ...current, query }))} onClose={() => { setFind(current => ({ ...current, open: false })); focusComposer(); }} />}
        footer={<>{/* Errors and notices float just above the composer, where the eye already is, instead of pushing the card down under the tabs. */}
        <div className="handwork-toasts" aria-live="polite">
          {error && !noProvider && !failedOpen && !(shownConversation.canContinue && failedPrompt?.session === sessionId && failedPrompt.error === error) && <div role="alert" className="handwork-toast" data-attention="error"><CircleAlert aria-hidden width={15} height={15} /><span>{error.replace(/^Error invoking remote method '[^']+': (Error: )?/, "")}</span>{failedPrompt?.session === sessionId && failedPrompt.error === error && !busy && <Button className="handwork-toast-action" size="xs" variant="outline" disabled={blocked} onClick={() => void retryLast()}><RotateCcw aria-hidden width={12} height={12} />Try again</Button>}{canReconnect && !landing && <Button className="handwork-toast-action" data-primary size="xs" disabled={blocked} onClick={() => void sessionAction(workspace ? "connect" : "chat")}><RotateCcw aria-hidden width={12} height={12} />Reconnect</Button>}<button type="button" className="handwork-toast-close" aria-label="Dismiss error" onClick={() => setError("")}><X aria-hidden width={13} height={13} /></button></div>}
          {/* A plain confirmation is a small pill that leaves on its own; one with an action keeps it and a close. */}
          {notice && (noticeAction?.notice === notice
            ? <div role="status" className="handwork-toast" data-attention="notice"><span>{notice}</span><Button className="handwork-toast-action" size="xs" variant="outline" disabled={blocked} onClick={() => { const action = noticeAction; setNotice(""); setNoticeAction(undefined); action.run(); }}>{noticeAction.label}</Button><button type="button" className="handwork-toast-close" aria-label="Dismiss" onClick={() => { setNotice(""); setNoticeAction(undefined); }}><X aria-hidden width={13} height={13} /></button></div>
            : <div role="status" className="handwork-toast" data-attention="notice" data-variant="pill"><span>{notice}</span></div>)}
        </div>{noProvider ? <HandworkWelcome providers={providers} ready={providersReady} busy={busyProvider} error={providerError} disabled={!api} onSignIn={id => void providerAction('signIn', id)} onKey={(id, key) => void providerAction('connect', id, key)} onRefresh={() => { setProviderError(''); if (api) void refreshProviders(api); }} onSettings={() => { setSettingsSection('models'); setSettingsOpen(true); }} /> : composer}{landing && !writable && workspace && sessionId && preferences?.effective.suggestions !== false && <div className="handwork-suggestions" aria-label="Suggested prompts">{projectSuggestions.map(({ label, prompt }) => <Button key={label} variant="ghost" size="sm" disabled={unavailable || blocked} onClick={() => {
        setDraft(prompt);
        requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-slot="prompt-bar-input"]')?.focus());
      }}><span>{label}</span></Button>)}
        {suggestionState.key === suggestionKey && suggestionState.status === "loading" && <span role="status" className="handwork-suggestion-status"><span className="handwork-sr-only">Finding useful next steps…</span><i aria-hidden /><i aria-hidden /><i aria-hidden /></span>}
        {suggestionState.key === suggestionKey && suggestionState.status === "failed" && <Button variant="ghost" size="sm" disabled={blocked} onClick={() => setSuggestionRetry(value => value + 1)}>Retry suggestions</Button>}
      </div>}
      {landing && !ideView && <HandworkResume items={resume} disabled={picking || !api} onOpen={id => { const item = attention.find(entry => entry.id === id); const chat = recents.find(entry => entry.id === id); if (item) openAttention(item); else if (chat) openChat(chat); }} />}</>}>
        {(writable ? !firstMessage : !pendingChat && conversation.entries.length === 0) && <div className="handwork-empty" data-kind={workspaceName ? 'project' : 'general'}>
          <HandworkHeadline page={noProvider ? 'connect' : failedOpen ? `failed ${greetingProject}` : greetingProject} ready={noProvider || !!failedOpen || !greetingProject || landingDirty !== undefined}
            line={noProvider ? 'Connect a model to begin.' : failedOpen ? 'That didn’t open.' : landingLine({ project: greetingProject ? projectName(homeOf(greetingProject)) : '', changes: landingDirty, attention: attention.filter(item => item.id !== shownSession), unread: [...unreadSessions].filter(id => id !== shownSession).length })} />
          {!sessionId && !writable && !noProvider && <>{working ? <p role="status">{workspaceName ? "Connecting to your project…" : "Starting your chat…"}</p> : <><p>{failedOpen ? failedOpen : workspaceName ? "Reconnect to continue working with your code." : "Ask a question or attach a file to get started."}</p><Button disabled={!api || blocked} variant="outline" size="sm" onClick={() => void sessionAction(workspace ? "connect" : "chat")}>{workspace ? "Reconnect" : "New chat"}</Button></>}</>}
        </div>}
        {readingChat && <div className="handwork-reading" role="status"><span className="sr-only">Opening chat…</span><i data-side="user" /><i /><i /><i /><i data-side="user" /><i /><i /></div>}
        {(shownConversation.entries.length > 0 || shownConversation.recovery) && <HandworkTranscript entries={shownConversation.entries} busy={busy || working || !!pendingChat} onSend={send} onEdit={editMessage}
          recovery={shownConversation.recovery} display={preferences?.app.toolDisplay} checkpoints={turnCheckpoints} onCheckpoint={api && !pendingChat ? setCheckpointRequest : undefined} onFork={api && !pendingChat && sessionId ? turn => void forkChat(sessionId, turn) : undefined} canContinue={shownConversation.canContinue} onContinue={() => void continueResponse()} continuationDisabled={blocked || !api || !sessionId || !!pendingChat}
          onRetry={canRegenerate && !pendingChat && !blocked ? () => void retryLast() : undefined} versionFor={versionFor}
          workspace={showProjectTools ? workspace : undefined} onOpenFile={openFileTarget} onRevealFile={target => void api?.revealFile(target).catch(cause => setError((cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "")))} />}
        {(pendingChat ? [] : permissions).map(permission => <div key={permission.id} data-attention="approval"><HandworkApproval permission={permission} answering={answering}
          onAnswer={optionId => { if (!answering) void answerPermission(permission.id, optionId).catch(() => {}); }} /></div>)}
        {writable && firstMessage && <div className="handwork-loading"><LoadingState label="Starting chat…" /></div>}
        {busy && !pendingChat && <div className="handwork-loading"><HandworkLoom key={shownSession} entries={shownConversation.entries.slice(shownConversation.entries.findLastIndex(entry => entry.kind === 'user') + 1)} project={activeChat?.workspace ?? workspace} waiting={permissions.length > 0} label={permissions.length ? 'Waiting for your approval' : undefined} /></div>}
      </HandworkConversation>
      {(showProjectTools || activityRequested || toolShown) && (ideView ? changesOpen || activityOpen || toolShown : toolShown || filesOpen || changesOpen || activityOpen && (tools.length > 0 || activityRequested)) && <>{!ideView && <ResizeHandle className="handwork-review-resize" orientation="vertical" direction={-1} label="Resize panel" min={300}
          max={() => (reviewPanel.current?.parentElement?.clientWidth ?? 1200) - 360}
          measure={() => reviewPanel.current?.getBoundingClientRect().width} onResize={setReviewWidth} />}
      <aside id="handwork-review-panel" ref={reviewPanel} tabIndex={-1} className="handwork-review-panel" data-panel={toolShown || (filesOpen && !ideView ? "files" : changesOpen ? "changes" : "activity")} data-sized={reviewWidth && !ideView ? "" : undefined} style={reviewWidth && !ideView ? { "--handwork-review-width": `${reviewWidth}px` } as CSSProperties : undefined} aria-label={toolShown ? TOOL_TITLES[toolShown] : changesOpen ? "Changes" : "Activity"} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeReviewPanel(); } }}>
        {(!filesOpen || ideView) && <div className="handwork-panel-header"><h2>{toolShown ? TOOL_TITLES[toolShown] : changesOpen ? "Changes" : "Activity"}</h2><div className="handwork-panel-actions">{changesOpen && !!workspace && <Button size="icon-sm" variant="link" aria-label="Refresh project changes" title="Refresh project changes" disabled={projectChangeState.loading} onClick={projectChangeState.refresh}><RefreshCw size={14} aria-hidden /></Button>}<Button size="icon-sm" variant="ghost" aria-label="Close panel" title="Close panel (Escape)" onClick={closeReviewPanel}><IconClose size={16} /></Button></div></div>}
        <ReviewNotes.Provider value={reviewNotes}><div className="handwork-panel-content">{toolShown === 'browser' && api ? <HandworkBrowser api={api} state={browser} hidden={settingsOpen || onboarding || paletteOpen} onAttach={file => stageFiles([file])} onInsert={insertDraft} />
          : toolShown === 'github' && api ? changesProject ? <HandworkGitHub key={changesProject} api={api} workspace={changesProject} branch={landingBranch?.workspace === changesProject ? landingBranch.branch : undefined} onAsk={insertDraft} onNotice={setNotice} /> : <p className="handwork-changes-empty" data-page="">Open a project to see its pull requests and issues.</p>
          : toolShown === 'side' && api ? <HandworkSideChat key={shownSession} api={api} parent={sessionId} seed={sideSeed} disabled={!sessionId || !!pendingChat} onTurn={(id, question) => followBackground(api, id, question !== null, question ?? '', '', true)} onOpenChat={id => { closeReviewPanel(); void updateChatVersions(id, { side: false }).catch(() => {}); openChat({ id, label: chatPreferences[id]?.title || 'Side chat', workspace }); }} />
          : filesOpen && !ideView ? <HandworkWorkbench api={api} workspace={chatProject} request={workbenchRequest} onClose={closeReviewPanel} refresh={replies} /> : changesOpen ? <HandworkChanges modelLabel={currentModel ? modelDisplayName(currentModel.options.find(choice => choice.value === currentModel.currentValue)?.name ?? currentModel.currentValue) : undefined} modelPending={configuring || navigating} onWrite={api ? async () => { await configTail.current; return api.gitCommitMessage(changesProject); } : undefined} key={changesProject} api={api} workspace={changesProject} snapshot={projectChangeState.snapshot} loading={projectChangeState.loading} error={projectChangeState.error} onChanged={projectChangeState.refresh} /> : <HandworkActivity entries={shownConversation.entries} workspaceName={workspaceName} used={shownUsage.used} capacity={shownUsage.capacity} />}</div></ReviewNotes.Provider>
      </aside></>}
      </div>
      {terminalOpen && api && drawerProject && <HandworkTerminalDrawer key={drawerProject} api={api} workspace={drawerProject} request={terminalRun} onClose={() => setTerminalOpen(false)} onError={message => setError(message)} />}
      {/* Last, so the header stays the panel's first child; it paints behind everything. */}
      <HandworkCloth open={landing && !ideView} project={ideView ? ideProject : landing ? greetingProject : activeChat?.workspace ?? workspace} written={draft.length} attached={attachments.length} busy={busy || working && !!firstMessage} header={ideView ? IDE_CLOTH : undefined} />
    </section>
    <SettingsModal navHost={settingsNavHost} initialSection={settingsSection} api={api} preferences={preferences} onPreferences={receivePreferences} workspace={workspace} busy={busy || working || configuring} hasMessages={conversation.entries.length > 0} onReconnect={async () => {
      const previous = activeSession.current;
      await sessionAction('connect', workspace);
      if (!activeSession.current) throw new Error('Could not reconnect. Try opening the project again.');
      const temporary = activeSession.current;
      if (previous && conversation.entries.length) { await sessionAction('load', previous); if (activeSession.current === previous) setTabs(current => current.filter(tab => tab.id !== temporary)); }
    }} open={settingsOpen} onClose={() => { setSettingsOpen(false); setSettingsSection(undefined); }} providers={providers} providersReady={providersReady} busyProvider={busyProvider} error={providerError}
      onConnect={(id, key) => providerAction("connect", id, key)} onSignIn={id => providerAction("signIn", id)} onDisconnect={id => providerAction("disconnect", id)} onUse={id => void useProvider(id)} currentProvider={provider?.currentValue} onShowShortcuts={() => setShortcutsOpen(true)} projects={projects} onOpenChat={id => { setSettingsOpen(false); setSettingsSection(undefined); setChatRequest(id); }} onRemoveWorktree={setRemovingWorktree} onRestored={result => void afterRestore(result)} />
    {api && <>
      <HandworkSelectionMenu onQuote={value => insertDraft(quoteText(value))} onAside={sessionId ? value => openSide(quoteText(value)) : undefined} />
      <ProjectActionDialog api={api} workspace={drawerProject} editing={editingAction} onClose={() => setEditingAction(undefined)} onSaved={() => setActionsVersion(value => value + 1)} />
      <NewWorktreeDialog api={api} project={worktreeProject} onClose={() => setWorktreeProject(undefined)} onCreated={(worktree, setup) => {
        setWorktrees(current => [...current.filter(item => item.path !== worktree.path), worktree]);
        openNewTab(worktree.path); setNotice(`Working on ${worktree.branch}.`); focusComposer();
        if (setup.length) { setTerminalOpen(true); setTerminalRun({ command: setup.map(action => action.command).join(' && '), title: setup.length === 1 ? setup[0].name : 'Set up', workspace: worktree.path, at: Date.now() }); }
      }} />
      <RemoveWorktreeDialog api={api} worktree={removingWorktree} onClose={() => setRemovingWorktree(undefined)} onRemoved={(worktree, kept) => {
        setWorktrees(current => current.filter(item => item.path !== worktree.path));
        setTabs(current => current.filter(tab => tab.workspace !== worktree.path || tab.id === shownSession));
        if (workspace === worktree.path) openNewTab(worktree.project);
        setNotice(kept ?? `Removed the ${worktree.branch} worktree.`);
      }} />
      <CloneDialog api={api} open={cloning} step={cloneStep} onClose={() => { setCloning(false); setCloneStep(''); }} onCloned={path => { void api.listProjects().then(setProjects).catch(() => {}); openNewTab(path); }} />
      <HandworkCheckpointDialog api={api} session={sessionId} request={checkpointRequest} onClose={() => setCheckpointRequest(undefined)} onRestored={restored} onMode={mode => setCheckpointRequest(current => current && { ...current, mode })} />
    </>}
    {/* Last in the page on purpose: Electron settles drag regions in document order, so this keeps
        every later drag area (the panel header above all) from swallowing the sidebar toggle's hover and clicks. */}
    {api && <div className="handwork-toggle-shield" aria-hidden />}
    {onboarding && <HandworkOnboarding api={api} preferences={preferences} providers={providers} providersReady={providersReady} busyProvider={busyProvider} providerError={providerError}
      onSignIn={id => void providerAction('signIn', id)} onKey={(id, key) => void providerAction('connect', id, key)} onRefresh={() => { setProviderError(''); if (api) void refreshProviders(api); }}
      onPreferences={receivePreferences} onFinish={async ({ project, tour }) => {
        setOnboarding(false);
        if (project && api) { setProjects(await api.listProjects().catch(() => projects)); chooseProject(project); }
        if (tour) setDraft('Give me a tour of this codebase: what it does, how it is laid out, and where I would start.');
        focusComposer();
      }} />}
  </main>;
}
