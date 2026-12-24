/** Every shortcut a person can change, with the keys it starts with. */
export type KeyCommand = { id: string; label: string; group: string; keys: string; detail?: string;
  /** Handled by the page's own key handler while its keys are unchanged. */
  builtIn?: boolean;
  /** Only outside the code view, where the editor uses the same keys. */
  chatOnly?: boolean };

export const KEY_COMMANDS: KeyCommand[] = [
  { id: 'palette', label: 'Search chats and commands', group: 'General', keys: 'Mod+K', builtIn: true },
  { id: 'new-chat', label: 'New chat', group: 'General', keys: 'Mod+N', builtIn: true },
  { id: 'attention', label: 'Next chat that needs you', group: 'General', keys: 'Mod+Shift+A', builtIn: true },
  { id: 'details', label: 'Chat details', group: 'General', keys: 'Mod+I', builtIn: true },
  { id: 'shortcuts', label: 'Keyboard shortcuts', group: 'General', keys: 'Mod+/', builtIn: true },
  { id: 'sidebar', label: 'Show or hide the sidebar', group: 'General', keys: 'Mod+B', chatOnly: true },
  { id: 'back', label: 'Previous chat you viewed', group: 'General', keys: 'Mod+[', chatOnly: true },
  { id: 'forward', label: 'Next chat you viewed', group: 'General', keys: 'Mod+]', chatOnly: true },
  { id: 'next-tab', label: 'Next tab', group: 'Tabs', keys: 'Mod+Shift+]', builtIn: true },
  { id: 'previous-tab', label: 'Previous tab', group: 'Tabs', keys: 'Mod+Shift+[', builtIn: true },
  { id: 'reopen-tab', label: 'Reopen closed tab', group: 'Tabs', keys: 'Mod+Shift+T', builtIn: true },
  { id: 'close-tab', label: 'Close tab', group: 'Tabs', keys: 'Mod+W', builtIn: true },
  { id: 'code-view', label: 'Code view', group: 'Panels', keys: 'Mod+Shift+E', builtIn: true },
  { id: 'terminal', label: 'Terminal', group: 'Panels', keys: 'Mod+J', chatOnly: true, detail: 'Beside the chat. Control+` works everywhere.' },
  { id: 'changes', label: 'Changes', group: 'Panels', keys: 'Mod+Shift+D' },
  { id: 'browser', label: 'Browser', group: 'Panels', keys: 'Mod+Shift+B' },
  { id: 'github', label: 'Pull requests and issues', group: 'Panels', keys: 'Mod+Shift+G', chatOnly: true, detail: 'While Find is open, these keys go to the previous match.' },
  { id: 'side-chat', label: 'Side chat', group: 'Panels', keys: 'Mod+Shift+S' },
  { id: 'find', label: 'Find in chat', group: 'Conversation', keys: 'Mod+F', builtIn: true },
  { id: 'previous-turn', label: 'Previous message', group: 'Conversation', keys: 'Mod+Alt+ArrowUp', chatOnly: true },
  { id: 'next-turn', label: 'Next message', group: 'Conversation', keys: 'Mod+Alt+ArrowDown', chatOnly: true },
  { id: 'stash', label: 'Set the draft aside, or bring one back', group: 'Composer', keys: 'Mod+S', chatOnly: true },
];

const codes: Record<string, string> = {
  BracketLeft: '[', BracketRight: ']', Slash: '/', Backslash: '\\', Comma: ',', Period: '.', Minus: 'Minus', Equal: '=',
  Semicolon: ';', Quote: "'", Backquote: '`', Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
};
export type KeyPress = { key: string; code: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean };

/** The keys of an event as "Mod+Shift+K", or nothing while only modifiers are held. */
export function chordOf(event: KeyPress, mac: boolean): string {
  // The letter follows the keyboard layout; Option on a Mac types other characters, so then its position is used.
  const key = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase()
    : /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : /^Digit\d$/.test(event.code) ? event.code.slice(5)
    : /^F\d{1,2}$/.test(event.code) ? event.code : codes[event.code];
  if (!key) return '';
  const mod = mac ? event.metaKey : event.ctrlKey, control = mac && event.ctrlKey;
  return [mod && 'Mod', control && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift', key].filter(Boolean).join('+');
}
/** One spelling per combination, so "Mod+Shift+Alt+K" and "Mod+Alt+Shift+K" compare equal. */
function normalizeChord(keys: string): string {
  const parts = keys.split('+');
  const key = parts.pop() ?? '';
  return [...['Mod', 'Control', 'Alt', 'Shift'].filter(name => parts.includes(name)), key].join('+');
}
export const bindingOf = (command: KeyCommand, overrides: Record<string, string> = {}) => normalizeChord(overrides[command.id] ?? command.keys);

/**
 * What a key press does. `run` names the command to run here; `block` means these keys belonged
 * to a command that has since moved, so nothing should happen; nothing means the press goes on as usual.
 */
export function resolveKey(chord: string, overrides: Record<string, string> = {}, view: { code: boolean } = { code: false }): { run?: string; block?: boolean } {
  if (!chord) return {};
  const usable = KEY_COMMANDS.filter(command => !(command.chatOnly && view.code));
  const owner = usable.find(command => bindingOf(command, overrides) === chord);
  if (owner) return owner.builtIn && bindingOf(owner, overrides) === normalizeChord(owner.keys) ? {} : { run: owner.id };
  if (usable.some(command => command.builtIn && normalizeChord(command.keys) === chord)) return { block: true };
  return {};
}

const SYSTEM = ['Mod+C', 'Mod+V', 'Mod+X', 'Mod+A', 'Mod+Z', 'Mod+Shift+Z', 'Mod+Shift+V', 'Mod+Q', 'Mod+H', 'Mod+M', 'Mod+,', 'Mod+Shift+W', 'Mod+0', 'Mod+Minus', 'Mod+=', 'Mod+Shift+F', 'Mod+P', 'Mod+L', 'Mod+G'];
/** Why a combination can't be used for a command, or an empty string when it can. */
export function chordProblem(chord: string, id: string, overrides: Record<string, string> = {}): string {
  if (!/(^|\+)(Mod|Control|Alt)\+/.test(chord) && !/(^|\+)F\d{1,2}$/.test(chord)) return 'Include a modifier key, so typing still works.';
  if (SYSTEM.includes(chord) || /^Mod\+[1-9]$/.test(chord)) return 'Handwork or your system already uses this.';
  const taken = KEY_COMMANDS.find(command => command.id !== id && bindingOf(command, overrides) === chord);
  return taken ? `Already used for “${taken.label}”.` : '';
}
