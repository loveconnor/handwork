import type { ChatBranch } from './chat-versions';
export type AccentColor = 'ink' | 'blue' | 'violet' | 'green' | 'amber' | 'rose';
export type LightPalette = 'sand' | 'paper' | 'mist';
export type DarkPalette = 'graphite' | 'slate' | 'black';
/** A live shader behind the window frame; 'none' keeps the frame flat. */
export type Backdrop = 'none' | 'weave' | 'stitch' | 'tide';
export type BackdropStrength = 'subtle' | 'balanced' | 'vivid';
export type DesktopPreferences = {
  theme: 'system' | 'light' | 'dark'; uiFontSize: number; codeFontSize: number;
  /** The color of primary actions, focus and selection. `ink` keeps the app colorless. */
  accent: AccentColor; lightPalette: LightPalette; darkPalette: DarkPalette; backdrop: Backdrop; backdropStrength: BackdropStrength;
  sendKey: 'enter' | 'modifier-enter'; restoreChats: boolean;
  /** `status` groups chats by what they need (working, waiting on you…) behind tabs, then by project. */
  sidebarLayout: 'projects' | 'status'; preferredEditor: 'system' | 'vscode' | 'cursor' | 'zed';
  defaultProvider: string; defaultModel: string; defaultMode: 'ask' | 'code'; suggestions: boolean;
  notifyComplete: boolean; notifyApproval: boolean; notifyError: boolean; notificationSound: boolean; notificationsBackgroundOnly: boolean;
  quickEntryShortcut: QuickEntryShortcut;
  /** Closing the window hides it; only Quit stops Handwork. */
  keepRunning: boolean;
  /** The editor may run language servers for go-to-definition, hover and type errors. */
  languageServers: boolean;
  /** Record the project's files around each reply, so its edits can be reviewed and undone. */
  checkpoints: boolean;
  /** Offer a likely next message after a reply. Uses the chat's model. */
  nextPrompt: boolean;
  /** Keep the computer awake while a reply is running. */
  keepAwake: boolean;
  toolDisplay: ToolDisplay;
  /** Quiet chats settle after this many days; 0 never settles them. */
  autoSettleDays: number;
  /** Changed shortcuts by command; an empty string turns one off. */
  keybindings: Record<string, string>;
  /** The first-run welcome has been seen, finished or skipped. */
  onboarded: boolean;
};
export type QuickEntryShortcut = 'off' | 'Alt+Space' | 'Control+Alt+Space' | 'CommandOrControl+Shift+Space';
export type SavedPrompt = { id: string; title: string; folder: string; text: string; createdAt: number; updatedAt: number };
export type SavedPromptInput = { id?: string; title: string; folder?: string; text: string };
export type SavedDraft = { id: string; text: string; files: Attachment[]; updatedAt: number };
export type QueuedMessage = { id: string; text: string; files: Attachment[]; queuedAt?: number };
export type SavedQueue = { sessionId: string; paused: boolean; items: QueuedMessage[]; updatedAt: number };
export type BackupResult = { cancelled?: boolean; path?: string; chats?: number; files?: number; bytes?: number };
export type BackupPreview = {
  token: string; fileName: string; size: number; createdAt: number; appVersion: string;
  chats: { total: number; new: number }; attachments: number; prompts: { total: number; new: number };
  projects: { total: number; available: number }; unsent: { drafts: number; queued: number }; preferences: boolean;
};
export type RestoreCategory = 'chats' | 'prompts' | 'preferences' | 'unsent';
export type RestoreResult = { chats: number; skippedChats: number; skippedDrafts: number; skippedQueued: number; attachments: number; prompts: number; projects: number; drafts: number; queued: number; preferences: boolean };
export type ChatDetails = {
  workspace: string; standalone: boolean; sessionId: string;
  /** The home folder, so paths can be shown as ~/…. Older desktop builds omit it. */
  home?: string;
  /** Instruction files the engine reads for this project, broadest first. */
  instructions: { scope: 'app' | 'ancestor' | 'project'; path: string; bytes: number }[];
  directories: string[];
  permissions: { global: Record<string, unknown>; project: Record<string, unknown> };
};
export type FilePreview = { name: string; path: string; size: number; kind: 'image' | 'text' | 'other'; mimeType?: string; data?: string; text?: string; truncated?: boolean; allowed: boolean; canOpen: boolean; canReveal: boolean };
export type ChatSearchResult = { sessionId: string; title: string; role: 'user' | 'assistant'; messageIndex: number; matches: number; updatedAt: number; snippet: string };
export type SubscriptionUsageWindow = { id: string; label: string; usedPercent: number | null; resetsAt: number | null; windowMinutes: number | null };
export type SubscriptionUsage = { plan: string | null; windows: SubscriptionUsageWindow[]; observedAt?: number | null; source?: 'sdk-events'; /** False when plan limits don't apply to the sign-in (API key, cloud provider). */ available?: boolean };
/** A banked reward that clears Codex usage windows once. `expiresAt` is Unix ms. */
export type CodexResetCredit = { id: string; title: string | null; description: string | null; expiresAt: number | null };
/** `email` is the Codex sign-in the resets belong to, which can differ from Handwork's. */
export type CodexResets = { email: string | null; availableCount: number; credits: CodexResetCredit[] };
export type ProjectFileEntry = { name: string; path: string; kind: 'file' | 'directory'; /** Matched by the project's .gitignore, such as build output. */ ignored?: boolean };
export type ProjectDirectory = { path: string; entries: ProjectFileEntry[]; truncated: boolean };
/** `text` is null for binary or oversized files; `revision` guards saves against changes on disk. */
export type ProjectFile = { path: string; size: number; binary?: boolean; tooLarge: boolean; revision: string | null; text: string | null };
/** One occurrence found by project search; `column` is 1-based, `offset` is where it starts in `preview`. */
export type ProjectSearchMatch = { path: string; line: number; column: number; length: number; preview: string; offset: number };
export type ProjectSearchOptions = { caseSensitive: boolean; wholeWord: boolean; regex: boolean };
export type CodexResetOutcome = 'reset' | 'nothingToReset' | 'noCredit' | 'alreadyRedeemed';
/** Local software behind a provider that is behind its latest release. `installed` is null when it no longer runs. */
export type ProviderUpdate = { provider: string; name: string; installed: string | null; latest: string; action: 'update' | 'reinstall' | 'download' };
export type SettingsScope = 'app' | 'project';
export type UpdateState = { status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error' | 'unavailable'; message: string; version?: string; progress?: number };
export type UpdateDraft = { id: string; text: string; files: Attachment[] };
export type SettingsSnapshot = { app: DesktopPreferences; project: Partial<DesktopPreferences>; effective: DesktopPreferences; workspace: string; initialized: boolean };
export type InstructionsFile = { text: string; revision: string; path: string };
export type StartupState = { tabs: { id: string; label: string; workspace: string }[]; active: string };
export type SettingsInfo = { appVersion: string; engineVersion: string; platform: string; architecture: string; historyPath: string; updatesConfigured: boolean; attachments: { count: number; bytes: number; path: string }; enginePreferences: { global: Record<string, unknown>; project: Record<string, unknown>; directories: string[]; path: string } };
export type LanguageServerKind = 'typescript' | 'python' | 'rust' | 'go' | 'c' | 'swift';
export type EngineEvent = { method: string; id?: string | number; params?: unknown };
export type SessionResult = { sessionId: string; configOptions?: unknown; availableCommands?: unknown[]; historyReplayed?: boolean; branch?: ChatBranch };
/** A file attached to a prompt: raw bytes as base64, or valid UTF-8 text. */
export type Attachment = { name: string; mimeType: string; size: number; uri?: string; data?: string; text?: string };
export type VoiceStatus = { available: boolean; name?: string; language?: string; reason?: string };
export type ProjectSuggestion = { label: string; prompt: string };
/** The context window as last reported for a chat: tokens used and the model's limit. */
export type ChatUsage = { used: number; size?: number; at: number };
export type ChatPreference = { title?: string; pinned?: boolean; archived?: boolean; unread?: boolean;
  /** Asked beside another chat, so it stays out of the sidebar until opened as its own. */
  side?: boolean; settledAt?: number | null; snoozedUntil?: number | null; snoozedAt?: number | null; branch?: ChatBranch; usage?: ChatUsage };
/** A model on a provider, with the name the provider gave it. */
export type ModelReference = { provider: string; model: string; name: string };
export type ModelUsage = ModelReference & { count: number; lastUsed: number };
export type ModelPreferences = { favorites: ModelReference[]; usage: ModelUsage[] };
export type ProjectChangeFile = { path: string; status: string; staged: boolean; unstaged: boolean; untracked: boolean; added: number; removed: number; complete: boolean; binary: boolean };
export type ProjectChangesSnapshot = { workspace: string; kind: 'repository' | 'no-project' | 'not-repository'; files: ProjectChangeFile[]; totalFiles: number; truncated: boolean; checkedAt: number };
export type ProjectFileDiff = { workspace: string; path: string; context?: number; area?: 'staged' | 'unstaged'; oid?: string; sections: { label: string; patch?: string; text?: string; note?: string }[] };
export type GitChange = { path: string; status: string; added: number; removed: number; binary: boolean; complete: boolean; inProject: boolean; partial?: boolean; untracked?: boolean; conflict?: boolean };
export type GitAction = 'retry' | 'terminal' | 'pull' | 'fetch' | 'publish' | 'refresh' | 'branch';
export type GitFailure = { code: string; title: string; message: string; actions: GitAction[]; detail?: string };
export type GitOperation = 'stage' | 'unstage' | 'commit' | 'push' | 'publish' | 'fetch' | 'pull' | 'switch' | 'branch';
export type GitRepositoryState = { workspace: string; kind: 'no-project' | 'not-repository'; checkedAt: number } | {
  workspace: string; kind: 'repository'; project: string; repository: string; name: string;
  /** The selected project's folder inside the repository; empty at the root. */
  scope: string;
  head: { branch: string | null; oid: string | null; detached: boolean; unborn: boolean };
  upstream: { name: string; remote: string; branch: string; gone: boolean } | null;
  ahead: number | null; behind: number | null;
  /** Where Push sends this branch, as Git resolves it. */
  push: { remote: string; branch: string; ref: string; exists: boolean; outgoing: number } | null;
  /** Present when the branch needs publishing before it can be pushed. */
  publish: { reason: 'no-upstream' | 'mismatch'; branch: string; outgoing: number; defaultRemote: string } | null;
  remotes: { name: string; url: string }[];
  fetchedAt: number | null; operation: 'merge' | 'rebase' | 'cherry-pick' | 'revert' | null;
  identity: { name: string; email: string } | null;
  staged: GitChange[]; unstaged: GitChange[]; conflicts: GitChange[]; totalFiles: number; truncated: boolean;
  /** Fingerprint of what a commit would record. */
  index: string;
  /** GitHub workflows that run when the push destination branch is pushed. */
  workflows: string[];
  busy: GitOperation | null; checkedAt: number;
};
export type GitResult = { ok: boolean; error?: GitFailure; changed?: boolean; state?: GitRepositoryState; commit?: { oid: string; short: string; summary: string }; destination?: string; branch?: string };
export type GitCommitSummary = { oid: string; short: string; author: string; email: string; date: number; parents: string[]; subject: string; body: string; local?: boolean };
export type GitLog = { workspace: string; commits: GitCommitSummary[]; incoming: GitCommitSummary[]; upstream?: string | null };
export type GitCommitDetails = GitCommitSummary & { workspace: string; files: Omit<GitChange, 'inProject'>[] };
export type GitBranch = { name: string; oid: string; upstream: string | null; track: string; date: number; subject: string; current: boolean };
export type GitEvent = { repository: string; operation: GitOperation; phase: 'start' | 'end' | 'progress'; ok?: boolean; step?: string; percent?: number };
export type MobileStatus = { enabled: boolean; listening: boolean; remoteAddress: string; error?: string; devices: { id: string; name: string }[]; addresses: { host: string; port: number }[] };
export type Worktree = { path: string; root: string; project: string; repository: string; branch: string; base: string; createdAt: number; missing?: boolean; changes?: number; ahead?: number };
export type Checkpoint = { id: string; at: number; kind: 'reply' | 'restore'; text: string; repository: string; files: number; added: number; removed: number };
export type CheckpointFile = { path: string; status: string; added: number; removed: number; binary: boolean };
export type PullRequestState = 'open' | 'draft' | 'closed' | 'merged';
export type PullRequestSummary = { number: number; title: string; url: string; state: PullRequestState; author: string; branch: string; base: string; updatedAt: string; review: string; added: number; removed: number; checks: { passed: number; failed: number; pending: number } };
export type GitHubActivity = { kind: 'comment' | 'review'; state?: string; author: string; body: string; at: string };
export type PullRequestDetails = PullRequestSummary & { body: string; createdAt: string; mergeable: string; mergeState: string; labels: string[]; checkList: { name: string; workflow: string; state: 'passed' | 'failed' | 'pending' | 'skipped'; url: string }[]; activity: GitHubActivity[]; commits: { oid: string; subject: string; author: string }[] };
export type PullRequestFile = { path: string; status: string; added: number; removed: number; binary: boolean; patch: string };
export type PullRequestThread = { id: number; replyTo: number | null; author: string; body: string; path: string; line: number | null; outdated: boolean; at: string; url: string };
export type PullRequestFilter = 'open' | 'mine' | 'review' | 'closed' | 'merged';
export type IssueFilter = 'open' | 'mine' | 'closed';
export type IssueSummary = { number: number; title: string; url: string; state: 'open' | 'closed'; author: string; updatedAt: string; labels: string[]; assignees: string[] };
export type IssueDetails = IssueSummary & { body: string; createdAt: string; activity: GitHubActivity[] };
export type ActionIcon = 'play' | 'test' | 'lint' | 'configure' | 'build' | 'debug';
/** `setup` actions are offered when a worktree is made. `source` is the project file they came from, or `local`. */
export type ProjectAction = { id: string; name: string; command: string; icon: ActionIcon; setup: boolean; previewUrl?: string; source: string };
export type TaskSchedule = { kind: 'once'; at: number } | { kind: 'interval'; minutes: number } | { kind: 'daily' | 'weekdays'; time: string } | { kind: 'weekly'; time: string; days: number[] };
export type TaskRun = { at: number; status: 'running' | 'done' | 'failed' | 'stopped' | 'missed'; sessionId?: string; finishedAt?: number; error?: string };
export type ScheduledTaskInput = { id?: string; title: string; prompt: string; project: string; schedule: TaskSchedule; enabled: boolean };
export type ScheduledTask = ScheduledTaskInput & { id: string; createdAt: number; next: number | null; runs: TaskRun[]; running: boolean };
export type UsageTotals = { replies: number; ms: number; input: number; output: number; cached: number };
export type UsageSummary = { totals: UsageTotals; unreported: number; first: number | null; days: (UsageTotals & { day: string })[]; models: (UsageTotals & { provider: string; model: string })[]; projects: (UsageTotals & { project: string })[] };
type ConnectionValue = { name: string; value: string | null };
export type ConnectionInput = { id?: string; name: string; enabled: boolean } & ({ type: 'stdio'; command: string; args: string[]; env: ConnectionValue[] } | { type: 'http' | 'sse'; url: string; headers: ConnectionValue[] });
/** Saved secrets come back as null; sending null keeps them. */
export type Connection = ConnectionInput & { id: string; resolved: boolean; secure: boolean };
export type RunningWork = { chats: { sessionId: string; workspace: string; title: string; working: boolean; open: boolean }[]; terminals: { id: string; cwd: string; pid: number | null }[] };
export type BrowserTab = { id: string; url: string; title: string; loading: boolean; back: boolean; forward: boolean; error?: string };
export type BrowserState = { active: string | null; tabs: BrowserTab[] };
export type PickedElement = { url: string; title: string; selector: string; tag: string; text: string; html: string; style?: { color: string; background: string; font: string }; image: Attachment | null };
export type ToolDisplay = 'all' | 'problems' | 'none' | 'zen';
export interface DesktopAPI {
  /** Separate checkouts Handwork made, across the person's projects. */
  listWorktrees(): Promise<Worktree[]>;
  createWorktree(project: string, options: { branch?: string; base?: string }): Promise<Worktree>;
  /** Uncommitted changes are only discarded with `force`; a branch is only deleted once merged. */
  removeWorktree(path: string, options: { force: boolean; deleteBranch: boolean }): Promise<{ removed: boolean; branchKept?: string }>;
  listCheckpoints(sessionId: string): Promise<Checkpoint[]>;
  checkpointDetails(sessionId: string, id: string): Promise<Checkpoint & { changes: CheckpointFile[] }>;
  checkpointFileDiff(sessionId: string, id: string, file: string, context: number): Promise<ProjectFileDiff>;
  /** `reply` undoes one reply's edits; `before` returns every file to how it was before it. `undo` names the checkpoint that reverses it. */
  restoreCheckpoint(sessionId: string, id: string, mode: 'reply' | 'before'): Promise<{ files: number; undo?: string }>;
  pullRequest(workspace: string): Promise<PullRequestSummary | null>;
  listPullRequests(workspace: string, filter: PullRequestFilter): Promise<PullRequestSummary[]>;
  pullRequestDetails(workspace: string, number: number): Promise<PullRequestDetails>;
  pullRequestDiff(workspace: string, number: number): Promise<PullRequestFile[]>;
  pullRequestThreads(workspace: string, number: number): Promise<PullRequestThread[]>;
  commentPullRequest(workspace: string, number: number, body: string): Promise<{ ok: true }>;
  reviewPullRequest(workspace: string, number: number, action: 'approve' | 'changes' | 'comment', body: string): Promise<{ ok: true }>;
  mergePullRequest(workspace: string, number: number, method: 'merge' | 'squash' | 'rebase'): Promise<{ ok: true }>;
  setPullRequestState(workspace: string, number: number, state: 'ready' | 'draft' | 'close' | 'reopen'): Promise<{ ok: true }>;
  checkoutPullRequest(workspace: string, number: number): Promise<{ ok: true }>;
  pullRequestBase(workspace: string): Promise<string>;
  pullRequestText(workspace: string, base: string): Promise<{ title: string; body: string }>;
  createPullRequest(workspace: string, input: { title: string; body: string; base: string; draft: boolean }): Promise<{ url: string; number: number }>;
  listIssues(workspace: string, filter: IssueFilter): Promise<IssueSummary[]>;
  issueDetails(workspace: string, number: number): Promise<IssueDetails>;
  commentIssue(workspace: string, number: number, body: string): Promise<{ ok: true }>;
  setIssueState(workspace: string, number: number, state: 'close' | 'reopen'): Promise<{ ok: true }>;
  createIssue(workspace: string, title: string, body: string): Promise<{ url: string; number: number }>;
  listProjectActions(workspace: string): Promise<{ actions: ProjectAction[]; error?: string }>;
  saveProjectAction(workspace: string, action: { id?: string; name: string; command: string; icon: ActionIcon; setup: boolean; previewUrl?: string }): Promise<ProjectAction>;
  deleteProjectAction(workspace: string, id: string): Promise<void>;
  /** Null when the person cancels the folder picker. Progress arrives as `desktop/clone` events. */
  cloneProject(address: string): Promise<{ path: string } | null>;
  listScheduledTasks(): Promise<ScheduledTask[]>;
  saveScheduledTask(task: ScheduledTaskInput): Promise<ScheduledTask>;
  deleteScheduledTask(id: string): Promise<void>;
  runScheduledTaskNow(id: string): Promise<{ sessionId: string }>;
  /** The chat as Markdown another chat can read, up to the reply to user turn `turn`. */
  chatTranscript(sessionId: string, turn: number | null): Promise<{ title: string; text: string }>;
  regenerateTitle(sessionId: string): Promise<{ title: string }>;
  suggestNextPrompt(sessionId: string): Promise<{ text: string }>;
  startSideChat(sessionId: string, text: string): Promise<SessionResult>;
  usageSummary(since: number): Promise<UsageSummary>;
  clearUsage(): Promise<void>;
  listConnections(): Promise<Connection[]>;
  saveConnection(server: ConnectionInput): Promise<Connection[]>;
  setConnectionEnabled(id: string, enabled: boolean): Promise<Connection[]>;
  deleteConnection(id: string): Promise<Connection[]>;
  runningWork(): Promise<RunningWork>;
  releaseChat(sessionId: string): Promise<void>;
  /** The browser panel's pages are drawn by the app over the space `browserPlace` names; null hides them. */
  browserState(): Promise<BrowserState>;
  browserOpen(url: string, newTab: boolean): Promise<BrowserState>;
  browserSelect(id: string): Promise<BrowserState>;
  browserClose(id: string): Promise<BrowserState>;
  browserAction(action: 'back' | 'forward' | 'reload' | 'stop' | 'devtools' | 'external'): Promise<void>;
  browserPlace(bounds: { x: number; y: number; width: number; height: number } | null): Promise<void>;
  browserCapture(): Promise<Attachment>;
  browserPick(): Promise<PickedElement | null>;
  browserCancelPick(): Promise<void>;
  browserTargets(): Promise<{ url: string; label: string }[]>;
  browserClearData(): Promise<void>;
  mobileStatus?: () => Promise<MobileStatus>;
  mobileConfigure?: (options: { enabled: boolean; remoteAddress: string }) => Promise<MobileStatus>;
  mobileInvite?: () => Promise<{ url: string; expires: number }>;
  mobileCancelInvite?: () => Promise<void>;
  mobileRevoke?: (id: string) => Promise<MobileStatus>;
  geocodePlace(query: string): Promise<{ lat: number; lon: number; label: string } | null>;
  getSettings(): Promise<SettingsSnapshot>;
  updateSettings(scope: SettingsScope, patch: Partial<DesktopPreferences>): Promise<SettingsSnapshot>;
  resetProjectSettings(): Promise<SettingsSnapshot>;
  getStartup(): Promise<StartupState>;
  saveStartup(state: StartupState): Promise<void>;
  settingsInfo(): Promise<SettingsInfo>;
  getInstructions(scope: SettingsScope): Promise<InstructionsFile>;
  saveInstructions(scope: SettingsScope, text: string, revision: string): Promise<InstructionsFile>;
  openSettingsTarget(target: 'history' | 'attachments' | 'engineSettings' | 'appInstructions' | 'projectInstructions' | 'help' | 'releases'): Promise<void>;
  clearSuggestionCache(): Promise<unknown>;
  clearAttachments(): Promise<{ removed: number }>;
  diagnostics(): Promise<string>;
  commandReport(command: 'status' | 'usage' | 'doctor' | 'version'): Promise<{ command: string; data: unknown; exitCode: number }>;
  checkUpdates(): Promise<{ message: string }>;
  getUpdateState(): Promise<UpdateState>;
  downloadUpdate(): Promise<UpdateState>;
  installUpdate(drafts: UpdateDraft[]): Promise<UpdateState>;
  getUpdateDrafts(): Promise<UpdateDraft[]>;
  testNotification(): Promise<void>;
  setToolPermission(scope: SettingsScope, category: string, action: string): Promise<SettingsInfo>;
  addProjectFolder(): Promise<SettingsInfo | null>;
  removeProjectFolder(folder: string): Promise<SettingsInfo>;
  providerModels(provider: string): Promise<{ configOptions: unknown }>;
  testProvider(provider: string): Promise<{ message: string }>;
  providerUsage(provider: 'codex' | 'claude'): Promise<SubscriptionUsage>;
  /** Null when Codex is not installed or not signed in. */
  codexResets(): Promise<CodexResets | null>;
  /** Spends one reset; null lets Codex choose which. */
  useCodexReset(creditId: string | null): Promise<CodexResetOutcome>;
  /** Checked once per launch for the connected providers given. */
  providerUpdates(providers: string[]): Promise<ProviderUpdate[]>;
  /** Project-relative paths with forward slashes; '' is the project root. */
  listProjectFiles(workspace: string, directory: string): Promise<ProjectDirectory>;
  readProjectFile(workspace: string, file: string): Promise<ProjectFile>;
  /** `revision` is the one the file was read at (null for a new file); a mismatch rejects as changed on disk. */
  writeProjectFile(workspace: string, file: string, text: string, revision: string | null): Promise<{ path: string; revision: string; size: number }>;
  /** Missing parent folders are made too; an existing path is never replaced. */
  createProjectPath(workspace: string, file: string, kind: 'file' | 'directory'): Promise<{ path: string; kind: 'file' | 'directory' }>;
  renameProjectPath(workspace: string, from: string, to: string): Promise<{ path: string }>;
  /** Moves the file or folder to the system trash. */
  deleteProjectPath(workspace: string, file: string): Promise<{ path: string }>;
  /** Every file in the project that git does not ignore, for quick open. */
  indexProjectFiles(workspace: string): Promise<{ files: string[]; truncated: boolean }>;
  searchProjectFiles(workspace: string, query: string, options: ProjectSearchOptions): Promise<{ matches: ProjectSearchMatch[]; truncated: boolean }>;
  /** The file as last staged in git, or null when git does not track it. */
  projectFileBase(workspace: string, file: string): Promise<{ path: string; text: string | null }>;
  /** Starts the language server for `kind` in the project. Its messages arrive as `desktop/lsp-message` events, its end as `desktop/lsp-exit`. */
  lspStart(workspace: string, kind: LanguageServerKind): Promise<{ id: string; name: string }>;
  /** One JSON-RPC message, without LSP headers. */
  lspSend(id: string, message: string): Promise<void>;
  lspStop(id: string): Promise<void>;
  /** Starts the person's shell in the project folder. Output arrives as `desktop/terminal-data` events, the end as `desktop/terminal-exit`. */
  openTerminal(workspace: string, cols: number, rows: number): Promise<{ id: string; shell: string }>;
  writeTerminal(id: string, data: string): Promise<void>;
  resizeTerminal(id: string, cols: number, rows: number): Promise<void>;
  closeTerminal(id: string): Promise<void>;
  /** Recent output, for a view reopened on a running terminal; null once it has closed. */
  terminalHistory(id: string): Promise<string | null>;
  /** Runs the provider's updater, or opens its download page; resolves with the new version. */
  updateProvider(provider: string): Promise<{ version?: string; opened?: boolean }>;
  exportChats(scope: 'current' | 'all', format: 'markdown' | 'json'): Promise<{ cancelled?: boolean; count?: number; path?: string }>;
  /** `files` of null keeps the attachments already saved for this chat. */
  saveDraft(id: string, text: string, files: Attachment[] | null): Promise<{ saved: boolean; skipped: number }>;
  listDrafts(): Promise<SavedDraft[]>;
  /** Atomically transfers a saved draft without eviction or attachment re-encoding. */
  moveDraft(source: string, target: string): Promise<{ saved: boolean; skipped: number }>;
  removeDrafts(ids: string[]): Promise<{ removed: number }>;
  listQueues(): Promise<SavedQueue[]>;
  saveQueue(sessionId: string, queue: { paused: boolean; items: QueuedMessage[] }): Promise<{ saved: boolean; skipped: number }>;
  createBackup(): Promise<BackupResult>;
  /** Asks for a backup file, verifies it, and describes what restoring would add. */
  previewBackup(): Promise<BackupPreview | { cancelled: true }>;
  restoreBackup(token: string, categories: Partial<Record<RestoreCategory, boolean>>): Promise<RestoreResult>;
  previewFile(target: string): Promise<FilePreview>;
  openFile(target: string): Promise<void>;
  revealFile(target: string): Promise<void>;
  searchChats(query: string): Promise<{ terms: string[]; results: ChatSearchResult[] }>;
  listPrompts(): Promise<SavedPrompt[]>;
  savePrompt(prompt: SavedPromptInput): Promise<SavedPrompt>;
  deletePrompt(id: string): Promise<{ removed: boolean }>;
  /** Resolves to null when the person cancels the capture. */
  captureScreen(): Promise<Attachment | null>;
  quickSubmit(text: string, attachments: Attachment[]): Promise<void>;
  quickDismiss(): Promise<void>;
  quickCapture(): Promise<Attachment | null>;
  quickResize(height: number): Promise<void>;

  updateChat(id: string, changes: Omit<ChatPreference, 'branch' | 'usage'>): Promise<ChatPreference>;
  getModelPreferences(): Promise<ModelPreferences>;
  setModelFavorite(provider: string, model: string, name: string, favorite: boolean): Promise<ModelPreferences>;
  projectSuggestions(): Promise<ProjectSuggestion[]>;
  /** Without a workspace, the project the chat is connected to. */
  projectChanges(workspace?: string): Promise<ProjectChangesSnapshot>;
  projectFileDiff(workspace: string, path: string, context: number): Promise<ProjectFileDiff>;
  gitState(workspace: string): Promise<GitRepositoryState>;
  gitFileDiff(workspace: string, path: string, area: 'staged' | 'unstaged', context: number): Promise<ProjectFileDiff>;
  gitStage(workspace: string, paths: string[]): Promise<GitResult>;
  gitUnstage(workspace: string, paths: string[]): Promise<GitResult>;
  gitStageAll(workspace: string): Promise<GitResult>;
  gitUnstageAll(workspace: string): Promise<GitResult>;
  gitCommit(workspace: string, message: { summary: string; description: string }, reviewed: { repository: string; branch: string | null; head: string | null; index: string }): Promise<GitResult>;
  gitCommitMessage(workspace: string): Promise<{ summary: string; description: string; head: string | null; index: string }>;
  gitPush(workspace: string, destination: { remote: string; branch: string }): Promise<GitResult>;
  gitPublish(workspace: string, remote: string): Promise<GitResult>;
  gitFetch(workspace: string): Promise<GitResult>;
  gitPull(workspace: string): Promise<GitResult>;
  gitBranches(workspace: string): Promise<{ workspace: string; current: string | null; branches: GitBranch[] }>;
  gitSwitchBranch(workspace: string, name: string): Promise<GitResult>;
  gitCreateBranch(workspace: string, name: string): Promise<GitResult>;
  gitLog(workspace: string, limit: number): Promise<GitLog>;
  gitCommitDetails(workspace: string, oid: string): Promise<GitCommitDetails>;
  gitCommitFileDiff(workspace: string, oid: string, path: string, context: number): Promise<ProjectFileDiff>;
  gitOpenTerminal(workspace: string): Promise<void>;
  listProjects(): Promise<string[]>;
  removeProject(path: string): Promise<string[]>;
  selectProject(path: string): Promise<{ path: string }>;
  windowAction(action: 'minimize' | 'toggle-maximize' | 'close' | 'state'): Promise<{ fullscreen: boolean; maximized: boolean } | undefined>;
  /** The IDE view's menus (File, Go, Terminal) are in the menu bar only while it shows. */
  setMenuMode?(ide: boolean): Promise<void>;
  /** Cut, copy or paste in the focused field, as the Edit menu does; the page itself may not read the clipboard. */
  editAction?(action: 'cut' | 'copy' | 'paste'): Promise<void>;
  chooseWorkspace(): Promise<{ path: string } | null>;
  /** Reads up to `room` picked files; the rest, and any that cannot be attached, come back with reasons. */
  chooseFiles(room?: number): Promise<{ files: Attachment[]; rejected: { name: string; reason: string }[] }>;
  chatDetails(): Promise<ChatDetails>;
  voiceStatus(): Promise<VoiceStatus>;
  transcribeVoice(audio: Uint8Array): Promise<{ text: string }>;
  cancelVoice(): Promise<void>;
  connect(): Promise<SessionResult>;
  prompt(text: string, attachments: Attachment[], sessionId?: string): Promise<unknown>;
  cancel(sessionId?: string): Promise<void>;
  continueResponse(sessionId?: string): Promise<unknown>;
  newSession(): Promise<SessionResult>;
  newChat(): Promise<SessionResult>;
  selectChat(): Promise<{ path: string }>;
  listSessions(): Promise<unknown>;
  rewindSession(turnIndex: number, expectedText: string): Promise<SessionResult>;
  loadSession(id: string): Promise<SessionResult>;
  readSession(id: string): Promise<{ sessionId: string; title: string; updates: unknown[] }>;
  deleteSession(id: string): Promise<unknown>;
  listProviders(): Promise<unknown>;
  connectProvider(provider: string, apiKey: string): Promise<unknown>;
  disconnectProvider(provider: string): Promise<unknown>;
  signInProvider(provider: string): Promise<unknown>;
  setConfig(configId: string, value: string): Promise<unknown>;
  respondPermission(requestId: string | number, optionId: string | null, sessionId?: string): Promise<void>;
  onEvent(listener: (event: EngineEvent) => void): () => void;
}
declare global {
  interface Window { handwork?: DesktopAPI }
}
