/** Chats viewed, oldest first, and where the person is among them, like a browser's history. */
export type ViewHistory = { ids: string[]; index: number };

export function visit(history: ViewHistory, id: string): ViewHistory {
  if (!id || history.ids[history.index] === id) return history;
  const ids = [...history.ids.slice(0, history.index + 1), id].slice(-50);
  return { ids, index: ids.length - 1 };
}
/** The nearest chat in that direction that can still be opened. */
export function step(history: ViewHistory, by: 1 | -1, exists: (id: string) => boolean): ViewHistory | undefined {
  for (let index = history.index + by; index >= 0 && index < history.ids.length; index += by) {
    if (exists(history.ids[index]) && history.ids[index] !== history.ids[history.index]) return { ids: history.ids, index };
  }
}
