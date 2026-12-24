import type { Checkpoint } from './desktop-api';

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 300);

/**
 * Which checkpoint each user turn made, by turn number. Both lists run oldest to newest, and
 * a reply that changed nothing still records one, so pairing them from the newest end keeps
 * repeated prompts ("continue") on their own turns. Turns from before checkpoints were on,
 * or past the number kept, have none.
 */
export function matchCheckpoints(turns: string[], checkpoints: Checkpoint[]): Map<number, Checkpoint> {
  const matched = new Map<number, Checkpoint>();
  let turn = turns.length - 1;
  for (const checkpoint of checkpoints.filter(item => item.kind === 'reply').reverse()) {
    let found = turn;
    while (found >= 0 && normalize(turns[found]) !== checkpoint.text) found--;
    // A prompt that is no longer in this version of the chat has no turn to show on.
    if (found < 0) continue;
    matched.set(found, checkpoint);
    turn = found - 1;
  }
  return matched;
}
