import { isPairingLink, pairingURL, receivePairingLink } from "@/features/connection/incomingLink";

/**
 * Links that open the app from outside it. A pairing code scanned with the
 * Camera arrives as `handwork://pair?i=…`, which is not a screen: it is handed
 * to the connection to pair with, and the app opens where it would anyway.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (isPairingLink(path)) {
      receivePairingLink(pairingURL(path));
      return "/";
    }
    return path;
  } catch {
    return "/";
  }
}
