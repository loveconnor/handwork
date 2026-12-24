import type { ChatPreference } from './desktop-api';

/** Snoozed until the chat has something new, rather than until a time. */
export const UNTIL_ACTIVITY = -1;

/** When a snoozed chat can come back: later today, tomorrow, next week, or when it does something. */
export function snoozeChoices(now: number): { label: string; until: number }[] {
  const at = (days: number, hour: number) => { const date = new Date(now); date.setDate(date.getDate() + days); date.setHours(hour, 0, 0, 0); return date.getTime(); };
  const day = new Date(now).getDay();
  const monday = ((8 - day) % 7) || 7;
  return [
    { label: 'For an hour', until: now + 60 * 60_000 },
    ...(new Date(now).getHours() < 17 ? [{ label: 'This evening', until: at(0, 18) }] : []),
    { label: 'Tomorrow morning', until: at(1, 9) },
    ...(monday > 1 ? [{ label: 'Monday morning', until: at(monday, 9) }] : []),
    { label: 'Until it replies', until: UNTIL_ACTIVITY },
  ];
}

/** A snooze ends at its time, or as soon as the chat does something after it was set. */
export function isSnoozed(preference: ChatPreference | undefined, updatedAt: string | undefined, now: number): boolean {
  const until = preference?.snoozedUntil;
  if (!until) return false;
  const updated = Date.parse(updatedAt ?? '');
  if (Number.isFinite(updated) && updated > (preference?.snoozedAt ?? 0)) return false;
  return until === UNTIL_ACTIVITY || until > now;
}

/** Settled by hand, until the chat does something new. */
export function isSettled(preference: ChatPreference | undefined, updatedAt: string | undefined): boolean {
  if (!preference?.settledAt) return false;
  const updated = Date.parse(updatedAt ?? '');
  return !Number.isFinite(updated) || updated <= preference.settledAt;
}
