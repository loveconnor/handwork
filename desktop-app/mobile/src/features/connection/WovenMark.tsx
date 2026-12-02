import { Accelerometer } from "expo-sensors";
import { memo, useEffect } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type DerivedValue,
  type SharedValue,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";

import { useColors, withAlpha } from "@/ui/theme";

const MARK = require("../../../assets/images/woven-mark.png");
const GROUND = require("../../../assets/images/cloth-ground.png");
const AnimatedPath = Animated.createAnimatedComponent(Path);

// As scripts/build-mobile-cloth.mjs weaves it: 52 stitches across the mark's
// 520 units, its posts' threads 10 apart.
const UNITS = 520;
const ROWS = 52;
const THREAD = 3.4;
const POSTS = [
  Array.from({ length: 15 }, (_, i) => 15 + i * 10),
  Array.from({ length: 15 }, (_, i) => 365 + i * 10),
];
/** The right post's thread that runs on to the button. */
const LONG = 8;
/** How far the longest loose thread hangs, in the mark's units. */
const TAIL = 104;
/** Room at each side of the threads for them to sway into. */
const SWAY = 60;

/** How long it takes to weave, and when the threads are let down. */
const WEAVE_MS = 1500;
const WEAVE_DELAY = 220;
export const WOVEN_MS = WEAVE_DELAY + WEAVE_MS;

/** Where the long thread leaves the mark, from its left edge and as wide as it is. */
export const longThreadX = (size: number) => (POSTS[1][LONG] / UNITS) * size;
export const threadWidth = (size: number) => (THREAD / UNITS) * size;

/** Uneven lengths, the same each time: shorter toward a post's middle. */
const length = (post: number, i: number) => {
  const jitter = Math.abs(Math.sin((post * 15 + i + 1) * 12.9898) * 43758.5453) % 1;
  return TAIL * (0.34 + 0.2 * Math.abs(i - 7) / 7 + 0.46 * jitter * jitter);
};

export type Weave = { woven: DerivedValue<number>; hung: DerivedValue<number> };

const post = (x: number) =>
  `M${x + 43} 8H${x + 103}a43 43 0 0 1 43 43V469a43 43 0 0 1 -43 43H${x + 43}a43 43 0 0 1 -43 -43V51a43 43 0 0 1 43 -43Z`;
/** The mark as it is everywhere else, whole. */
const SOLID = `${post(12)}${post(362)}M138 164C193 164 226 160 266 181C311 204 316 246 329 270C340 291 349 298 382 298L382 367C329 367 293 349 270 313C244 273 235 231 194 231C171 231 153 238 138 251Z`;

/** The faint plain weave of the sheet the mark is part of. */
export function ClothGround() {
  const { onSea } = useColors();
  return (
    // Laid in a view of its own, so a parent's padding doesn't cut it short.
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        source={GROUND}
        resizeMode="repeat"
        tintColor={onSea}
        accessibilityIgnoresInvertColors
        style={styles.ground}
      />
    </View>
  );
}

/** Time in seconds and the phone's tilt, -1 to 1, for the threads to sway by. */
export function useSway() {
  const still = useReducedMotion();
  const time = useSharedValue(0);
  const tilt = useSharedValue(0);
  const target = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    let subscription: { remove: () => void } | null = null;
    let cancelled = false;
    void Accelerometer.isAvailableAsync().then((available) => {
      if (!available || cancelled) return;
      Accelerometer.setUpdateInterval(32);
      subscription = Accelerometer.addListener(({ x }) => {
        // Android reports the push against gravity, iOS gravity itself.
        target.set(Math.max(-1, Math.min(1, Platform.OS === "android" ? -x : x)));
      });
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [still, target]);
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    const dt = Math.min((timeSincePreviousFrame ?? 16) / 1000, 1 / 20);
    time.set(time.get() + dt);
    tilt.set(tilt.get() + (target.get() - tilt.get()) * Math.min(1, dt * 5));
  }, !still);
  useEffect(() => frame.setActive(!still), [frame, still]);
  return { time, tilt };
}

export type Sway = ReturnType<typeof useSway>;

/**
 * The Handwork mark as cloth: woven in row by row as it appears, its feet
 * unpicked into loose threads that hang and sway. While `busy`, a light runs
 * through it.
 */
export const WovenMark = memo(function WovenMark({
  size,
  sway,
  busy = false,
  weave,
  solid = false,
}: {
  size: number;
  sway: Sway;
  busy?: boolean;
  /** Where its weaving has got to, when something else leads it. */
  weave?: Weave;
  /** Whole and white to begin with, as on the splash screen, and turned to cloth as it is woven. */
  solid?: boolean;
}) {
  const { onSea } = useColors();
  const still = useReducedMotion();
  const ownWoven = useSharedValue(still ? 1 : 0);
  const ownHung = useSharedValue(still ? 1 : 0);
  const woven: DerivedValue<number> = weave?.woven ?? ownWoven;
  const hung: DerivedValue<number> = weave?.hung ?? ownHung;
  const led = weave !== undefined;
  const glow = useSharedValue(0);
  useEffect(() => {
    if (still || led) return;
    ownWoven.set(
      withDelay(WEAVE_DELAY, withTiming(1, { duration: WEAVE_MS, easing: Easing.inOut(Easing.quad) })),
    );
    ownHung.set(withDelay(WOVEN_MS - 160, withSpring(1, { damping: 13, stiffness: 70 })));
  }, [still, led, ownWoven, ownHung]);
  useEffect(() => {
    glow.set(
      busy && !still
        ? withRepeat(withTiming(0.55, { duration: 620, easing: Easing.inOut(Easing.sin) }), -1, true)
        : withTiming(0, { duration: 240 }),
    );
  }, [busy, still, glow]);
  // A whole row at a time, as a loom does.
  const cloth = useAnimatedStyle(() => ({
    height: (Math.floor(woven.get() * ROWS) / ROWS) * size,
    opacity: 1 - glow.get(),
  }));
  // What is still whole, under the last row woven.
  const rest = useAnimatedStyle(() => {
    const at = Math.floor(woven.get() * ROWS) / ROWS;
    return { top: at * size, height: (1 - at) * size };
  });
  const restInner = useAnimatedStyle(() => ({
    transform: [{ translateY: (-Math.floor(woven.get() * ROWS) / ROWS) * size }],
  }));
  // The shuttle, thrown across for each few rows.
  const shuttle = useAnimatedStyle(() => {
    const at = woven.get();
    const pass = at * 13;
    const along = pass % 1;
    const back = Math.floor(pass) % 2 === 1;
    return {
      opacity: at > 0 && at < 0.97 ? 1 : 0,
      transform: [
        { translateX: (back ? 1 - along : along) * (size + 120) - 120 },
        { translateY: (Math.floor(at * ROWS) / ROWS) * size - 1 },
        { scaleX: back ? -1 : 1 },
      ],
    };
  });
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Handwork"
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.cloth, cloth]}>
        <Image
          source={MARK}
          tintColor={onSea}
          accessibilityIgnoresInvertColors
          style={{ width: size, height: size }}
        />
      </Animated.View>
      {solid ? (
        <Animated.View style={[styles.rest, rest]}>
          <Animated.View style={[{ width: size, height: size }, restInner]}>
            <Svg width={size} height={size} viewBox="0 0 520 520">
              <Path d={SOLID} fill="#fff" />
            </Svg>
          </Animated.View>
        </Animated.View>
      ) : null}
      <Animated.View style={[styles.shuttle, shuttle]}>
        <LinearGradient
          colors={[withAlpha(onSea, 0), withAlpha(onSea, 0.9)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Svg
        style={[styles.tails, { top: size - 0.5 }]}
        width={size + SWAY * 2}
        height={((TAIL + 24) / UNITS) * size}
        viewBox={`${-(SWAY * UNITS) / size} 0 ${((size + SWAY * 2) * UNITS) / size} ${TAIL + 24}`}
      >
        {POSTS.map((threads, post) => (
          <Tails
            key={post}
            threads={threads.map((x, i) => ({ x, length: length(post, i) })).filter((_, i) => !(post === 1 && i === LONG))}
            phase={post * 1.7}
            hung={hung}
            sway={sway}
            color={onSea}
          />
        ))}
      </Svg>
    </View>
  );
});

/** One post's loose threads, as one path. Each swings a beat after the last. */
function Tails({
  threads,
  phase,
  hung,
  sway: { time, tilt },
  color,
}: {
  threads: { x: number; length: number }[];
  phase: number;
  hung: DerivedValue<number>;
  sway: Sway;
  color: string;
}) {
  const animated = useAnimatedProps(() => {
    const t = time.get();
    const lean = tilt.get();
    const down = Math.max(0, hung.get());
    let d = "";
    for (let i = 0; i < threads.length; i++) {
      const { x, length: whole } = threads[i];
      const l = whole * down;
      const bend =
        l * (Math.sin(t * 1.15 - i * 0.22 - phase) * 0.1 + Math.sin(t * 0.6 + i * 0.9 + phase) * 0.06 + lean * 0.62);
      const curl = l * Math.sin(t * 0.9 + i * 1.3) * 0.05;
      const drop = l - (bend * bend) / (l * 2.4 + 1);
      d += `M${x} -1C${x} ${(l * 0.38).toFixed(1)} ${(x + bend * 0.32 + curl).toFixed(1)} ${(drop * 0.72).toFixed(1)} ${(x + bend).toFixed(1)} ${drop.toFixed(1)}`;
    }
    // A round end would show as a dot before there is any thread.
    return { d, strokeOpacity: down > 0.01 ? 0.92 : 0 };
  });
  return (
    <AnimatedPath
      animatedProps={animated}
      stroke={color}
      strokeWidth={THREAD}
      strokeLinecap="round"
      fill="none"
    />
  );
}

/**
 * The one long thread, from the mark's foot down to the button it sews. Drawn
 * down once the mark is woven; `taut` (0 to 1) pulls its slack out.
 */
export const LongThread = memo(function LongThread({
  after = WOVEN_MS,
  from,
  to,
  width,
  taut,
  sway: { time, tilt },
}: {
  /** Milliseconds until the mark is woven. */
  after?: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  width: number;
  taut: SharedValue<number>;
  sway: Sway;
}) {
  const { onSea } = useColors();
  const still = useReducedMotion();
  const drawn = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    drawn.set(withDelay(after - 60, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) })));
  }, [still, after, drawn]);
  const height = to.y - from.y;
  const animated = useAnimatedProps(() => {
    const t = time.get();
    const loose = 1 - taut.get();
    const slack = height * 0.2 * loose;
    const breeze = (Math.sin(t * 0.9) * 0.28 + Math.sin(t * 0.47 + 1) * 0.2 + tilt.get() * 0.9) * slack;
    const x1 = from.x + breeze * 0.5 - slack * 0.15;
    const x2 = to.x + slack * 0.95 + breeze;
    return {
      d: `M${from.x} ${from.y - 1}C${x1.toFixed(1)} ${(from.y + height * 0.42).toFixed(1)} ${x2.toFixed(1)} ${(from.y + height * 0.5).toFixed(1)} ${to.x} ${to.y}`,
      strokeDashoffset: height * 1.4 * (1 - drawn.get()),
      strokeOpacity: drawn.get() > 0.01 ? 0.92 : 0,
    };
  });
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
      <AnimatedPath
        animatedProps={animated}
        stroke={onSea}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={[height * 1.4, height * 1.4]}
        fill="none"
      />
    </Svg>
  );
});

const styles = StyleSheet.create({
  ground: {
    width: "100%",
    height: "100%",
    opacity: 0.06,
  },
  cloth: {
    overflow: "hidden",
  },
  shuttle: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 120,
    height: 2.5,
    borderRadius: 2,
    overflow: "hidden",
  },
  rest: {
    position: "absolute",
    left: 0,
    overflow: "hidden",
  },
  tails: {
    position: "absolute",
    left: -SWAY,
  },
});
