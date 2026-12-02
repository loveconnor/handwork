import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Easing, useDerivedValue, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

// The app opens once. Whatever screen it opens on carries the splash screen's
// mark on from where the system left it; anything shown later starts afresh.
let opening = true;

/** Whether this is the screen the app opened on. */
export function useOpening() {
  return useState(() => opening)[0];
}

/** Called once the opening has been played. */
export function opened() {
  opening = false;
}

/** The mark's size on the splash screen: its 504 units in app.json's 76 points. */
export const SPLASH_SIZE = (76 * 520) / 504;
/** The splash screen's colour, whichever cloth the app is laid with. */
export const SPLASH_SEA = "#2563ff";

/** Milliseconds: the mark held as the splash had it, woven, then left to hang. */
export const OPEN_HOLD = 120;
export const OPEN_WEAVE = 780;

/** Frames in a row, this short in milliseconds, before there is anything to see. */
const SMOOTH = 6;
const SMOOTH_FRAME = 40;
/** However busy the phone is, the longest to wait for them. */
const PATIENCE = 900;

/**
 * Takes the splash screen away from what has been drawn under it, and says
 * when an animation would be seen from its start: the splash gone, and the app
 * behind it done mounting. Held until `ready`.
 */
export function useUncovered(ready: boolean) {
  const [uncovered, setUncovered] = useState(false);
  const smooth = useSharedValue(0);
  const waited = useSharedValue(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => SplashScreen.hide());
    return () => cancelAnimationFrame(frame);
  }, []);
  const watch = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (timeSincePreviousFrame === null) return;
    waited.set(waited.get() + timeSincePreviousFrame);
    smooth.set(timeSincePreviousFrame < SMOOTH_FRAME ? smooth.get() + 1 : 0);
    if (smooth.get() >= SMOOTH || waited.get() > PATIENCE) scheduleOnRN(setUncovered, true);
  }, false);
  useEffect(() => watch.setActive(ready && !uncovered), [watch, ready, uncovered]);
  return uncovered;
}

/** How long the threads take to drop, starting a little before the last row. */
const DROP = 640;
const DROP_EARLY = 220;

const part = (at: number, from: number, length: number) => {
  "worklet";
  return Math.max(0, Math.min(1, (at - from) / length));
};

/**
 * The opening's own time, in milliseconds from `begun` until `length`. It
 * counts frames as they are drawn, so if the phone is busy for a moment it
 * waits instead of skipping what would have been seen.
 */
export function useOpeningClock(begun: boolean, length: number) {
  const clock = useSharedValue(0);
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (clock.get() < length) clock.set(clock.get() + Math.min(timeSincePreviousFrame ?? 0, 34));
  }, false);
  useEffect(() => frame.setActive(begun), [frame, begun]);
  // How much of the splash's mark is cloth, and how far its threads have dropped.
  const woven = useDerivedValue(() => Easing.inOut(Easing.quad)(part(clock.get(), OPEN_HOLD, OPEN_WEAVE)));
  const hung = useDerivedValue(() =>
    Easing.out(Easing.back(2.2))(part(clock.get(), OPEN_HOLD + OPEN_WEAVE - DROP_EARLY, DROP)),
  );
  return { clock, woven, hung };
}
