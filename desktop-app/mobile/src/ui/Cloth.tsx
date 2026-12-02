import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useEffect, useState, type ReactNode } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { shade, useColors, withAlpha } from "./theme";

export const FRINGE: ImageSourcePropType = require("../../assets/images/cloth-fringe.png");
export const HEM: ImageSourcePropType = require("../../assets/images/cloth-hem.png");

/** How far a header's fringe hangs below it, its last loose stitches. */
export const FRINGE_HEIGHT = 40;
/** How far it hangs before it is more page than cloth: what rests below clears this. */
export const FRINGE_REACH = 24;
/** The landing's frayed edge. */
export const HEM_HEIGHT = 150;

/** A frayed edge in a colour, repeating across whatever width it is given. */
export function Fray({ source, height, color }: { source: ImageSourcePropType; height: number; color: string }) {
  return (
    // Clipped a hair short, so its top row never comes round again at its foot.
    <View style={[styles.fray, { height: height - 1 }]}>
      <Image
        source={source}
        resizeMode="repeat"
        tintColor={color}
        accessibilityIgnoresInvertColors
        style={{ width: "100%", height }}
      />
    </View>
  );
}

/**
 * The cloth under a header, from the top of the screen to `height` and
 * fraying just past it. Content scrolls away under it, so it is drawn solid.
 * While `busy`, a thread of light runs through the fringe, as a row is woven.
 * Memoized: its props are plain values.
 */
export const ClothHeader = memo(function ClothHeader({
  height,
  busy = false,
}: {
  height: number;
  busy?: boolean;
}) {
  const { sea } = useColors();
  return (
    <View pointerEvents="none" style={[styles.top, { height: height + FRINGE_HEIGHT }]}>
      <View style={{ height, backgroundColor: sea }} />
      <Fray source={FRINGE} height={FRINGE_HEIGHT} color={sea} />
      {busy ? (
        <View style={[styles.weaving, { top: height - 2 }]}>
          <Shuttle />
        </View>
      ) : null}
    </View>
  );
});

/** Light drawn through the fringe again and again, masked by its threads. */
function Shuttle() {
  const { sea } = useColors();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const at = useSharedValue(0);
  useEffect(() => {
    if (still || !width) return;
    at.set(0);
    at.set(withRepeat(withTiming(1, { duration: 2100, easing: Easing.inOut(Easing.quad) }), -1));
  }, [still, width, at]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: -190 + at.get() * (width + 190) }],
  }));
  const light = shade(sea, 0.72);
  return (
    <MaskedView
      style={StyleSheet.absoluteFill}
      maskElement={<Fray source={FRINGE} height={FRINGE_HEIGHT} color="#000000" />}
    >
      <View style={{ flex: 1 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <Animated.View style={[styles.shuttle, slide, still && styles.resting]}>
          <LinearGradient
            colors={[withAlpha(light, 0), withAlpha(light, 0.95), withAlpha(light, 0)]}
            locations={[0, 0.82, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
    </MaskedView>
  );
}

/**
 * A whole sheet of cloth from the top of the screen down to `height`, its hem
 * fraying over the page below and stirring a little. It drops into place.
 */
export function ClothSheet({
  height,
  drop = true,
  children,
}: {
  height: number;
  drop?: boolean;
  children?: ReactNode;
}) {
  const { sea } = useColors();
  const still = useReducedMotion();
  const fallen = useSharedValue(drop && !still ? 0 : 1);
  const breath = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    fallen.set(withTiming(1, { duration: 820, easing: Easing.out(Easing.exp) }));
    breath.set(
      withRepeat(withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [still, fallen, breath]);
  const fall = useAnimatedStyle(() => ({
    transform: [{ translateY: (fallen.get() - 1) * (height * 0.55) }],
  }));
  // Hung from its top edge, so it stretches down and never comes away.
  const stir = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + breath.get() * 0.055 }],
  }));
  return (
    <Animated.View pointerEvents="box-none" style={[styles.top, fall]}>
      {/* Above the screen too, for what shows as it falls and settles. */}
      <View style={[styles.above, { backgroundColor: sea }]} />
      <View style={{ height, backgroundColor: sea }}>{children}</View>
      <Animated.View pointerEvents="none" style={[styles.hem, stir]}>
        <Fray source={HEM} height={HEM_HEIGHT} color={sea} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  fray: {
    overflow: "hidden",
  },
  weaving: {
    position: "absolute",
    left: 0,
    right: 0,
    height: FRINGE_HEIGHT,
  },
  shuttle: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 190,
  },
  resting: {
    left: "40%",
  },
  above: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: "100%",
    height: 400,
  },
  hem: {
    height: HEM_HEIGHT,
    marginTop: -1,
    transformOrigin: "top",
  },
});
