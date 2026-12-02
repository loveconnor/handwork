import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, type DerivedValue } from "react-native-reanimated";

import { Fray, HEM, HEM_HEIGHT } from "@/ui/Cloth";
import { useColors } from "@/ui/theme";

import { SPLASH_SEA } from "./launch";

/**
 * The splash screen's blue, which is the same whatever cloth the app is laid
 * with. The app's own colour comes down over it, its edge fraying, passing the
 * mark as that is woven.
 */
export function Undyed({ woven, mark }: { woven: DerivedValue<number>; /** The mark's height. */ mark: number }) {
  const { sea } = useColors();
  const { height } = useWindowDimensions();
  const style = useAnimatedStyle(() => {
    const at = woven.get() * 2 - 1;
    // Slow across the mark, and quick above and below it.
    const beyond = Math.sign(at) * Math.abs(at) ** 5 * (height + HEM_HEIGHT - mark);
    return { transform: [{ translateY: (height - HEM_HEIGHT + at * mark + beyond) / 2 }] };
  });
  if (sea === SPLASH_SEA) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.sheet, { height: height + HEM_HEIGHT }, style]}>
      <Fray source={HEM} height={HEM_HEIGHT} color={sea} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: SPLASH_SEA,
  },
});
