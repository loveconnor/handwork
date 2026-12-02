import type { AttentionItem } from './attention';

const numbers = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const count = (value: number) => numbers[value] ?? String(value);

/**
 * What a new chat opens with: the most useful true thing Handwork knows. Work
 * that needs the person comes first, then replies they have not read, then the
 * project's own state. It stays a plain question when there is nothing to say.
 */
export function landingLine({ project, changes, attention, unread }: {
  /** The project's name; empty for a general chat. */
  project: string;
  /** Files with uncommitted changes, when known. */
  changes?: number;
  /** Other chats that are waiting on the person. */
  attention: Pick<AttentionItem, 'kind'>[];
  /** Other chats with a reply that has not been read. */
  unread: number;
}): string {
  const approvals = attention.filter(item => item.kind === 'approval').length;
  if (approvals) return approvals === 1 ? 'One chat needs your approval' : `${count(approvals)} chats need your approval`;
  const stopped = attention.filter(item => item.kind !== 'running').length;
  if (stopped) return stopped === 1 ? 'One chat stopped early' : `${count(stopped)} chats stopped early`;
  if (unread) return unread === 1 ? 'A reply is ready to read' : `${count(unread)} replies are ready`;
  if (!project) return 'What are we making?';
  if (changes === undefined) return `Let’s work on ${project}`;
  return changes === 0 ? `What’s next in ${project}?` : `${count(changes)} ${changes === 1 ? 'change' : 'changes'} left in ${project}`;
}
