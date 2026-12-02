import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type DerivedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Fray, HEM, HEM_HEIGHT } from "@/ui/Cloth";
import { useColors, withAlpha } from "@/ui/theme";

import { useConnection } from "./ConnectionProvider";
import { OPEN_HOLD, OPEN_WEAVE, opened, SPLASH_SIZE, useOpening, useOpeningClock, useUncovered } from "./launch";
import { Undyed } from "./Undyed";
import { ClothGround, useSway, WovenMark } from "./WovenMark";

/** How long the cloth takes to be drawn up off the app. */
const LIFT = 820;
/** And when it starts to be, once it is all woven. */
const AWAY = OPEN_HOLD + OPEN_WEAVE + 90;
const HEAVE = Easing.bezierFn(0.6, 0, 0.16, 1);
/** Picks of light across the screen as it is woven: where, when, and which way. */
const PICKS = [
  { y: 0.5, at: 0.0, back: false },
  { y: 0.38, at: 0.1, back: true },
  { y: 0.63, at: 0.17, back: false },
  { y: 0.26, at: 0.27, back: false },
  { y: 0.76, at: 0.33, back: true },
  { y: 0.14, at: 0.43, back: true },
  { y: 0.88, at: 0.5, back: false },
  { y: 0.44, at: 0.56, back: true },
  { y: 0.57, at: 0.62, back: false },
];

/**
 * The app opening. The splash screen's mark is turned to cloth where it stands
 * as light is thrown across the screen, weaving the whole sheet; its threads
 * drop, and the sheet is drawn up like a curtain, its hem fraying, off the app
 * that has been getting ready under it. On a phone not yet paired, the start
 * screen takes the mark on instead.
 */
export function Opening() {
  const opening = useOpening();
  const { restoring, pairing } = useConnection();
  const [done, setDone] = useState(!opening);
  // Not paired: the start screen opens instead, and pairing later isn't an opening.
  const elsewhere = !restoring && !pairing;
  if (elsewhere && !done) setDone(true);
  if (done || elsewhere) return null;
  return <Curtain ready={!restoring} onDone={() => setDone(true)} />;
}

function Curtain({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const colors = useColors();
  const still = useReducedMotion();
  const uncovered = useUncovered(ready);
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(width * 0.52, 240));
  const sway = useSway();
  const { clock, woven, hung } = useOpeningClock(uncovered && !still, AWAY + LIFT);
  const thrown = useDerivedValue(() => interpolate(clock.get(), [OPEN_HOLD, OPEN_HOLD + OPEN_WEAVE], [0, 1], "clamp"));
  const grown = useDerivedValue(() =>
    Easing.out(Easing.back(1.1))(interpolate(clock.get(), [OPEN_HOLD, OPEN_HOLD + 760], [0, 1], "clamp")),
  );
  const fade = useSharedValue(0);
  const lift = useDerivedValue(() =>
    still ? fade.get() : HEAVE(interpolate(clock.get(), [AWAY, AWAY + LIFT], [0, 1], "clamp")),
  );
  const finish = () => {
    opened();
    onDone();
  };
  const tap = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  useAnimatedReaction(
    () => [clock.get() >= AWAY + 120, lift.get() >= 1],
    ([heaved, gone], before) => {
      if (heaved && before && !before[0]) scheduleOnRN(tap);
      if (gone && before && !before[1]) scheduleOnRN(finish);
    },
  );
  useEffect(() => {
    if (still && uncovered) fade.set(withDelay(OPEN_HOLD, withTiming(1, { duration: 320 })));
  }, [still, uncovered, fade]);

  const sheet = useAnimatedStyle(() =>
    still
      ? { opacity: 1 - lift.get() }
      : { transform: [{ translateY: -lift.get() * (height + HEM_HEIGHT) }] },
  );
  // Gone again as it lifts, so its edge doesn't show over a cloth left below.
  const ground = useAnimatedStyle(() => ({
    opacity: interpolate(thrown.get(), [0.1, 0.9], [0, 1], "clamp") * interpolate(lift.get(), [0, 0.35], [1, 0], "clamp"),
  }));
  // The hem hangs longer as the sheet is pulled, and settles.
  const hem = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + 0.5 * Math.sin(Math.min(1, lift.get()) * Math.PI) }],
  }));
  // Drawn up a little behind the sheet, as if it were heavy.
  const mark = useAnimatedStyle(() => ({
    transform: [
      { translateY: lift.get() * height * 0.1 },
      { scale: interpolate(grown.get(), [0, 1], [SPLASH_SIZE / size, 1]) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sheet]}>
      <View style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: colors.sea }]}>
        <Undyed woven={woven} mark={size} />
        <Animated.View style={[StyleSheet.absoluteFill, ground]}>
          <ClothGround />
        </Animated.View>
        {still ? null : PICKS.map((pick) => <Pick key={pick.y} {...pick} width={width} height={height} thrown={thrown} color={colors.onSea} />)}
        <View style={styles.centre}>
          <Animated.View style={mark}>
            <WovenMark size={size} sway={sway} weave={{ woven, hung }} solid />
          </Animated.View>
        </View>
      </View>
      {still ? null : (
        <Animated.View style={[styles.hem, { top: height - 1 }, hem]}>
          <Fray source={HEM} height={HEM_HEIGHT} color={colors.sea} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** One throw of the shuttle, right across the screen. */
function Pick({
  y,
  at,
  back,
  width,
  height,
  thrown,
  color,
}: (typeof PICKS)[number] & { width: number; height: number; thrown: DerivedValue<number>; color: string }) {
  const long = width * 0.8;
  const style = useAnimatedStyle(() => {
    const t = interpolate(thrown.get(), [at, at + 0.36], [0, 1], "clamp");
    const along = t * t * (3 - 2 * t);
    const x = -long + along * (width + long * 2);
    return {
      opacity: t > 0 && t < 1 ? 1 : 0,
      transform: [{ translateX: back ? width - long - x : x }, { scaleX: back ? -1 : 1 }],
    };
  });
  return (
    <Animated.View style={[styles.pick, { top: Math.round((y * height) / 12) * 12, width: long }, style]}>
      <LinearGradient
        colors={[withAlpha(color, 0), withAlpha(color, 0.75)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: "hidden",
  },
  centre: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  pick: {
    position: "absolute",
    left: 0,
    height: 2,
    borderRadius: 1,
    overflow: "hidden",
  },
  hem: {
    position: "absolute",
    left: 0,
    right: 0,
    height: HEM_HEIGHT,
    transformOrigin: "top",
  },
});
