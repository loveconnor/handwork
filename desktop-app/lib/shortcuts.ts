import type { DesktopPreferences, QuickEntryShortcut } from './desktop-api';
import { bindingOf, KEY_COMMANDS } from './keybindings.ts';

/** One action and the key combinations that run it. Each combination is "Mod+K" style. */
export type ShortcutItem = { label: string; keys: string[]; detail?: string };
export type ShortcutGroup = { title: string; items: ShortcutItem[] };

const quickEntryKeys: Record<Exclude<QuickEntryShortcut, 'off'>, string> = {
  'Alt+Space': 'Alt+Space', 'Control+Alt+Space': 'Control+Alt+Space', 'CommandOrControl+Shift+Space': 'Mod+Shift+Space',
};

/**
 * Every keyboard shortcut Handwork handles, as shown in the shortcut reference.
 * Keep this list in step with the key handlers it describes.
 */
export function shortcutGroups({ sendKey = 'enter', quickEntryShortcut = 'off', desktop = true, mac = false, keybindings = {} }: Partial<Pick<DesktopPreferences, 'sendKey' | 'quickEntryShortcut' | 'keybindings'>> & { desktop?: boolean; mac?: boolean } = {}): ShortcutGroup[] {
  const send = sendKey === 'enter' ? 'Enter' : 'Mod+Enter';
  /** A command's own keys: as listed until changed in Settings, and no row once turned off. */
  const own = (id: string, extra: Partial<ShortcutItem> = {}): ShortcutItem[] => {
    const command = KEY_COMMANDS.find(item => item.id === id)!, keys = bindingOf(command, keybindings);
    return keys ? [{ label: command.label, detail: command.detail, ...extra, keys: keys === bindingOf(command) && extra.keys ? extra.keys : [keys] }] : [];
  };
  return [
    { title: 'General', items: [
      ...own('palette'), ...own('new-chat'),
      ...own('attention', { detail: 'Approvals, failed or paused replies, and paused queues.' }),
      ...own('details'), ...own('sidebar'), ...own('back'), ...own('forward'),
      ...(desktop ? [{ label: 'Settings', keys: ['Mod+,'] }] : []),
      ...own('shortcuts'),
      ...(desktop && quickEntryShortcut !== 'off' ? [{ label: 'Quick entry from any app', keys: [quickEntryKeys[quickEntryShortcut]], detail: 'Change it in Settings › General.' }] : []),
    ] },
    ...(desktop ? [{ title: 'Tabs', items: [
      ...own('next-tab', { keys: ['Control+Tab', 'Mod+Shift+]'] }),
      ...own('previous-tab', { keys: ['Control+Shift+Tab', 'Mod+Shift+['] }),
      { label: 'Go to tab 1 to 8', keys: ['Mod+1'], detail: 'Use the number of the tab.' },
      { label: 'Go to the last tab', keys: ['Mod+9'] },
      ...own('reopen-tab'), ...own('close-tab', { detail: 'The chat stays in the sidebar.' }),
    ] }] : []),
    ...(desktop ? [{ title: 'Panels', items: [...own('terminal'), ...own('changes'), ...own('browser'), ...own('github'), ...own('side-chat')] }] : []),
    ...(desktop ? [{ title: 'Code', items: [
      ...own('code-view', { label: 'IDE view', detail: 'The project’s code first, with the chat beside it.' }),
      { label: 'Show or hide the chat', keys: ['Mod+J'], detail: 'In the IDE view.' },
      { label: 'Ask about the selection', keys: ['Mod+L'], detail: 'Shows the chat with the selected lines attached.' },
      { label: 'Go to file', keys: ['Mod+P'] },
      { label: 'Search in files', keys: ['Mod+Shift+F'] },
      { label: 'Terminal', keys: ['Control+`'] },
      { label: 'Go to definition', keys: ['F12'], detail: mac ? 'Or ⌘-click a name.' : 'Or Ctrl-click a name.' },
      { label: 'Find references', keys: ['Shift+F12'] },
      { label: 'Rename symbol', keys: ['F2'] },
      { label: 'Format document', keys: ['Shift+Alt+F'] },
      { label: 'Save file', keys: ['Mod+S'] },
    ] }] : []),
    { title: 'Composer', items: [
      { label: 'Send message', keys: [send], detail: sendKey === 'enter' ? undefined : 'Enter adds a new line.' },
      { label: 'New line', keys: sendKey === 'enter' ? ['Shift+Enter'] : ['Enter', 'Shift+Enter'] },
      { label: 'Slash commands and saved prompts', keys: ['/'] },
      { label: 'Move through suggestions', keys: ['ArrowUp+ArrowDown'] },
      { label: 'Choose a suggestion', keys: ['Enter', 'Tab'] },
      { label: 'Dismiss suggestions', keys: ['Escape'] },
      { label: 'Mention a file, chat or project', keys: ['@'] },
      { label: 'Mention a pull request or issue', keys: ['#'] },
      { label: 'Bring back an earlier message', keys: ['ArrowUp'], detail: 'When the message is empty.' },
      { label: 'Edit the last queued message', keys: ['Alt+ArrowUp'] },
      { label: 'Paste long text as it is', keys: ['Mod+Shift+V'], detail: 'Otherwise it becomes an attachment.' },
      ...(desktop ? own('stash') : []),
    ] },
    { title: 'Conversation', items: [
      ...own('find'), ...own('previous-turn'), ...own('next-turn'),
      { label: 'Next match', keys: ['Enter', 'Mod+G'] },
      { label: 'Previous match', keys: ['Shift+Enter', 'Mod+Shift+G'] },
      { label: 'Save an edited message and regenerate', keys: ['Enter'] },
      { label: 'Close find, an edit, or the side panel', keys: ['Escape'] },
    ] },
    { title: 'Command palette', items: [
      { label: 'Move through results', keys: ['ArrowUp+ArrowDown'] },
      { label: 'Open or choose', keys: ['Enter'] },
      { label: 'Back to all commands', keys: ['Backspace'], detail: 'When the filter is empty.' },
      { label: 'Close', keys: ['Escape'] },
    ] },
    ...(desktop ? [{ title: 'Window', items: [
      { label: 'Zoom in', keys: ['Mod+Plus'] },
      { label: 'Zoom out', keys: ['Mod+Minus'] },
      { label: 'Actual size', keys: ['Mod+0'] },
      { label: 'Full screen', keys: [mac ? 'Control+Mod+F' : 'F11'] },
      { label: 'Close window', keys: ['Mod+Shift+W'] },
      ...(mac ? [{ label: 'Quit Handwork', keys: ['Mod+Q'] }] : []),
    ] }] : []),
  ];
}
