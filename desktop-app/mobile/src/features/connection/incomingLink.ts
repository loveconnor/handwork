/**
 * A pairing link the phone opened the app with, from the Camera or another
 * app, waiting for the connection to be ready to take it. The router sees the
 * link first and cannot pair; the connection can, once it has restored.
 */
let pending: string | null = null;
const listeners = new Set<() => void>();

/** `handwork://pair?i=…`, however the system spelled it. */
export function isPairingLink(path: string) {
  return /^handwork:\/\/\/?pair\b/i.test(path.trim()) || /^\/?pair\?(.*&)?i=/i.test(path.trim());
}

/** The link as `parseInvitation` reads it, whether the router passed the whole URL or only its path. */
export function pairingURL(path: string) {
  const trimmed = path.trim();
  if (/^handwork:/i.test(trimmed)) return trimmed.replace(/^handwork:\/\/\/pair/i, "handwork://pair");
  return `handwork://${trimmed.replace(/^\//, "")}`;
}

export function receivePairingLink(url: string) {
  pending = url;
  for (const listener of listeners) listener();
}

/** Takes the waiting link, so it is used once. */
export function takePairingLink() {
  const url = pending;
  pending = null;
  return url;
}

export function onPairingLink(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
