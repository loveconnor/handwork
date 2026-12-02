import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { MONO } from "@/features/changes/diffTheme";
import { Icon } from "@/ui/Icon";
import { gloss } from "@/ui/Tray";
import { themedStyles, useColors, withAlpha } from "@/ui/theme";

import { formatElapsed } from "./dictation";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const BUTTON = 36;
/** The woven voice, over the buttons' row. */
const WAVE = 50;
const GAP = 12;
/** How much taller than a row of buttons the panel is. */
export const DICTATION_EXTRA = WAVE + GAP;

/** Readings kept for the voice, newest last: more than fit across a phone. */
export const HISTORY = 72;
/** How often the meter is read: each reading is a column of stitches. */
export const METER_INTERVAL = 80;

const COLUMN = 6;
const ROW = 5.4;
/** Stitches above and below the thread the voice is woven round. */
const REACH = 4;
/** The newest columns, still lit. */
const FRESH = 5;
/** Readings without a word before it says so, and how loud a word is. */
const QUIET_READINGS = 38;
const HEARD = 0.07;
/** Seconds left at which the time turns. */
const LAST = 20;

export type DictationPhase = "preparing" | "recording" | "transcribing";

/**
 * Dictation in the composer's card: what is said, woven into a strip of cloth
 * as it is heard, over cancel, how long it has been, and done. A light is
 * thrown along it while it is read into words.
 */
export function DictationPanel({
  phase,
  levels,
  ticks,
  seconds,
  limit,
  quiet,
  onCancel,
  onFinish,
}: {
  phase: DictationPhase;
  /** The last HISTORY readings, 0 to 1. */
  levels: SharedValue<number[]>;
  /** How many readings there have been. */
  ticks: SharedValue<number>;
  seconds: number;
  limit: number;
  /** Nothing heard for a while. */
  quiet: boolean;
  onCancel: () => void;
  onFinish: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const recording = phase === "recording";
  const last = recording && limit - seconds <= LAST;
  const label =
    phase === "preparing"
      ? "Getting ready"
      : phase === "transcribing"
        ? "Finding the words"
        : quiet
          ? "Can’t hear you"
          : "Listening";
  return (
    <View style={styles.panel}>
      <WovenVoice phase={phase} levels={levels} ticks={ticks} />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel dictation"
          hitSlop={4}
          onPress={onCancel}
          style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
        >
          <Icon name="close" size={18} color={colors.content} />
        </Pressable>

        <View style={styles.middle} accessibilityLiveRegion="polite">
          <Beat on={recording && !quiet} color={last ? colors.caution : colors.accent} />
          <Animated.Text
            key={label}
            entering={FadeIn.duration(200)}
            style={[styles.label, recording && quiet && { color: colors.caution }]}
            numberOfLines={1}
          >
            {label}
          </Animated.Text>
          {recording ? (
            <Animated.Text
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(120)}
              style={[styles.time, last && { color: colors.caution }]}
            >
              {last ? `${Math.max(0, limit - seconds)}s left` : formatElapsed(seconds * 1000)}
            </Animated.Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Finish dictation"
          accessibilityState={{ disabled: !recording, busy: !recording }}
          hitSlop={4}
          disabled={!recording}
          onPress={onFinish}
          style={({ pressed }) => [styles.done, recording && styles.doneReady, pressed && styles.pressed]}
        >
          {recording ? (
            <Animated.View entering={ZoomIn.springify().damping(13).stiffness(200)}>
              <Icon name="check" size={18} color={colors.onSea} strokeWidth={2.2} />
            </Animated.View>
          ) : (
            <ActivityIndicator size="small" color={colors.muted} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

/** Whether there has been nothing to hear in the last few seconds. */
export function isQuiet(levels: number[], readings: number) {
  return readings >= QUIET_READINGS && levels.slice(-QUIET_READINGS).every((level) => level < HEARD);
}

/** A light that beats while it listens. */
function Beat({ on, color }: { on: boolean; color: string }) {
  const still = useReducedMotion();
  const styles = useStyles();
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.set(
      on && !still
        ? withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true)
        : withTiming(0),
    );
  }, [on, still, beat]);
  const halo = useAnimatedStyle(() => ({
    opacity: on ? 0.16 + beat.get() * 0.24 : 0,
    transform: [{ scale: 0.8 + beat.get() * 0.9 }],
  }));
  return (
    <View style={styles.beat}>
      <Animated.View style={[styles.halo, { backgroundColor: color }, halo]} />
      <View style={[styles.dot, { backgroundColor: color, opacity: on ? 1 : 0.4 }]} />
    </View>
  );
}

/** One over-or-under stitch of plain weave. */
function stitch(x: number, y: number, over: boolean) {
  "worklet";
  return over
    ? `M${(x - 1.9).toFixed(1)} ${y.toFixed(1)}h3.8`
    : `M${x.toFixed(1)} ${(y - 1.5).toFixed(1)}v3`;
}

function WovenVoice({
  phase,
  levels,
  ticks,
}: {
  phase: DictationPhase;
  levels: SharedValue<number[]>;
  ticks: SharedValue<number>;
}) {
  const colors = useColors();
  const styles = useStyles();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  // Along by a column between readings, so it runs on rather than stepping.
  const slide = useSharedValue(0);
  const sweep = useSharedValue(0);
  const recording = phase === "recording";
  useEffect(() => {
    if (still || recording) return;
    sweep.set(0);
    sweep.set(withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }), -1));
  }, [still, recording, sweep]);
  const seen = useSharedValue(-1);
  const columns = Math.ceil(width / COLUMN) + 1;
  const middle = WAVE / 2;

  /** The stitches of the columns `wanted` picks out, by how near the newest they are. */
  const weave = (wanted: "rest" | "cloth" | "lit", all: number[], tick: number, swept: number) => {
    "worklet";
    const from = all.length - columns;
    const at = recording || still ? -1 : swept * (columns + 14) - 7;
    let d = "";
    for (let i = 0; i < columns; i++) {
      const age = columns - 1 - i;
      const x = width - COLUMN / 2 - age * COLUMN;
      const column = tick - age;
      if (wanted === "rest") {
        d += stitch(x, middle, (column & 1) === 0);
        continue;
      }
      const lit = recording ? age < FRESH : Math.abs(i - at) < 5;
      if (lit !== (wanted === "lit")) continue;
      const level = Math.min(1, (all[from + i] ?? 0) * 1.9);
      const rows = Math.round(level * REACH);
      // A thread runs through even where nothing was said, once it is lit.
      if (!rows && wanted === "lit" && !recording) d += stitch(x, middle, (column & 1) === 0);
      if (!rows) continue;
      // Uneven above and below, the same each time a column is drawn.
      const uneven = rows > 1 ? Math.abs(Math.sin(column * 12.9898) * 43758.5453) % 1 : 0.5;
      const up = rows - (uneven < 0.34 ? 1 : 0);
      const down = rows - (uneven > 0.66 ? 1 : 0);
      for (let row = -up; row <= down; row++) d += stitch(x, middle + row * ROW, ((column + row) & 1) === 0);
    }
    return d || "M0 0";
  };
  // Read here, not in there: a worklet follows only the values it holds itself.
  const rest = useAnimatedProps(() => ({ d: weave("rest", levels.get(), ticks.get(), 0) }));
  const cloth = useAnimatedProps(() => ({ d: weave("cloth", levels.get(), ticks.get(), sweep.get()) }));
  const lit = useAnimatedProps(() => ({ d: weave("lit", levels.get(), ticks.get(), sweep.get()) }));
  const run = useAnimatedStyle(() => {
    if (still || !recording) return { transform: [{ translateX: 0 }] };
    if (seen.get() !== ticks.get()) {
      seen.set(ticks.get());
      slide.set(COLUMN);
      slide.set(withTiming(0, { duration: METER_INTERVAL * 1.15, easing: Easing.linear }));
    }
    return { transform: [{ translateX: slide.get() }] };
  });
  return (
    <View
      style={styles.wave}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {width ? (
        <Animated.View style={[StyleSheet.absoluteFill, run]}>
          <Svg width={width} height={WAVE}>
            <AnimatedPath animatedProps={rest} stroke={withAlpha(colors.onInk, 0.2)} strokeWidth={2.1} strokeLinecap="round" fill="none" />
            <AnimatedPath animatedProps={cloth} stroke={colors.accent} strokeWidth={2.3} strokeLinecap="round" fill="none" />
            <AnimatedPath animatedProps={lit} stroke={colors.onInk} strokeWidth={2.5} strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>
      ) : null}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.ink, withAlpha(colors.ink, 0)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.fade}
      />
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  panel: {
    flex: 1,
    gap: GAP,
  },
  wave: {
    height: WAVE,
    marginHorizontal: 10,
    overflow: "hidden",
  },
  fade: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 70,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: BUTTON,
  },
  cancel: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
  middle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  beat: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  halo: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    color: colors.content,
    fontSize: 15,
    fontWeight: "500",
  },
  time: {
    minWidth: 34,
    color: colors.muted,
    fontFamily: MONO,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  done: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
  doneReady: {
    ...gloss(colors.sea),
  },
  pressed: {
    opacity: 0.6,
  },
}));
