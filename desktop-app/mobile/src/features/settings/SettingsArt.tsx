import { useEffect, type ReactNode } from "react";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import { useSway } from "@/features/connection/WovenMark";
import { ProjectMascot } from "@/features/mascots/ProjectMascot";
import { ProviderLogo } from "@/features/sessions/ProviderLogo";
import type { Harness, Project } from "@/features/workspace/types";
import { HANDWORK_MARK } from "@/ui/brand";
import { Fray, FRINGE, FRINGE_HEIGHT } from "@/ui/Cloth";
import { Icon, type IconName } from "@/ui/Icon";
import {
  paletteFor,
  themedStyles,
  THEMES,
  useColors,
  shade,
  useScheme,
  withAlpha,
  type Scheme,
  type ThemeName,
} from "@/ui/theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/* The desktop and the phone on the end of it, tied by one thread. */

const TETHER = { width: 320, height: 176 };
const FROM = { x: 178, y: 121 };
const TO = { x: 259, y: 141 };

/**
 * The computer and this phone. Connected, light runs along the thread between
 * them; cut off, its two ends hang loose.
 */
export function Tether({ connected }: { connected: boolean }) {
  const colors = useColors("page");
  const still = useReducedMotion();
  const { time, tilt } = useSway();
  const run = useSharedValue(0);
  useEffect(() => {
    if (still || !connected) return;
    run.set(0);
    run.set(withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }), -1));
  }, [still, connected, run]);
  // Told the time, not reading it: a worklet follows only the values it holds itself.
  const hang = (t: number, lean: number) => {
    "worklet";
    const x = Math.sin(t * 1.1) * 4 + lean * 16;
    const y = Math.sin(t * 0.7 + 1) * 3;
    if (connected)
      return `M${FROM.x} ${FROM.y}C${FROM.x + 34 + x} ${FROM.y + 2} ${FROM.x + 16 + x} ${176 + y} ${FROM.x + 46 + x} ${164 + y}S${TO.x - 26 + x * 0.4} ${TO.y - 8} ${TO.x} ${TO.y}`;
    return `M${FROM.x} ${FROM.y}C${FROM.x + 22 + x * 0.4} ${FROM.y} ${FROM.x + 18 + x * 0.7} ${FROM.y + 22} ${FROM.x + 22 + x} ${FROM.y + 44 + y}M${TO.x} ${TO.y}C${TO.x - 22 + x * 0.4} ${TO.y} ${TO.x - 20 + x * 0.6} ${TO.y + 14} ${TO.x - 22 + x} ${TO.y + 30 - y}`;
  };
  const thread = useAnimatedProps(() => ({ d: hang(time.get(), tilt.get()) }));
  const light = useAnimatedProps(() => ({
    d: hang(time.get(), tilt.get()),
    strokeDashoffset: 34 - run.get() * 190,
    strokeOpacity: connected && !still ? 1 : 0,
  }));
  const ink = colors.onSea;
  return (
    <View
      style={styles.tether}
      accessible
      accessibilityRole="image"
      accessibilityLabel={connected ? "Phone connected to desktop" : "Phone not connected to desktop"}
    >
      <View style={[styles.screen, { backgroundColor: ink }]}>
        <Image source={HANDWORK_MARK} style={[styles.mark, { tintColor: colors.sea }]} />
      </View>
      <View style={[styles.base, { backgroundColor: ink }]}>
        <View style={[styles.notch, { backgroundColor: withAlpha(colors.sea, 0.45) }]} />
      </View>
      <View style={[styles.handset, { backgroundColor: ink }]}>
        <View style={[styles.glass, { backgroundColor: colors.sea }]}>
          <View style={[styles.island, { backgroundColor: ink }]} />
          <View style={styles.lines}>
            <View style={[styles.line, { backgroundColor: ink }]} />
            <View style={[styles.line, styles.shorter, { backgroundColor: ink }]} />
          </View>
          <View style={styles.glassEdge}>
            <View style={[styles.frayUp]}>
              <Fray source={FRINGE} height={FRINGE_HEIGHT} color={ink} />
            </View>
            <View style={{ flex: 1, backgroundColor: ink }} />
          </View>
        </View>
      </View>
      <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${TETHER.width} ${TETHER.height}`}>
        <AnimatedPath
          animatedProps={thread}
          stroke={withAlpha(ink, connected ? 0.5 : 0.7)}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={connected ? [5, 5] : undefined}
          fill="none"
        />
        <AnimatedPath
          animatedProps={light}
          stroke={ink}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={[34, 400]}
          fill="none"
        />
        <Circle cx={FROM.x} cy={FROM.y} r={4.5} fill={colors.sea} stroke={ink} strokeWidth={2} />
        <Circle cx={TO.x} cy={TO.y} r={4.5} fill={colors.sea} stroke={ink} strokeWidth={2} />
      </Svg>
    </View>
  );
}

/* How far agents may go before they ask. */

const RINGS = 4;

/** Rings of stitching round a mode's icon, sewn out as far as it reaches. */
export function Reach({
  reach,
  icon,
  size = 188,
  color,
  rest,
}: {
  /** How many of the rings are sewn. */
  reach: number;
  icon: IconName;
  size?: number;
  color: string;
  /** The rings not sewn. */
  rest: string;
}) {
  const core = size * 0.145;
  const step = (size / 2 - core - 3) / RINGS;
  return (
    <View style={[styles.centre, { width: size, height: size }]}>
      {Array.from({ length: RINGS }, (_, index) => (
        <Ring
          key={index}
          index={index}
          sewn={index < reach}
          size={size}
          radius={core + step * (index + 1)}
          color={color}
          rest={rest}
        />
      ))}
      <Icon name={icon} size={Math.round(size * 0.15)} color={color} strokeWidth={1.9} />
    </View>
  );
}

function Ring({
  index,
  sewn,
  size,
  radius,
  color,
  rest,
}: {
  index: number;
  sewn: boolean;
  size: number;
  radius: number;
  color: string;
  rest: string;
}) {
  const still = useReducedMotion();
  const on = useSharedValue(sewn ? 1 : 0);
  const turn = useSharedValue(0);
  useEffect(() => {
    on.set(withDelay(index * 70, withTiming(sewn ? 1 : 0, { duration: 320 })));
  }, [sewn, index, on]);
  useEffect(() => {
    if (still) return;
    turn.set(withRepeat(withTiming(1, { duration: 46000 + index * 9000, easing: Easing.linear }), -1));
  }, [still, index, turn]);
  const spin = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${turn.get() * (index % 2 ? -360 : 360)}deg` },
      { scale: 0.94 + on.get() * 0.06 },
    ],
  }));
  const lit = useAnimatedStyle(() => ({ opacity: on.get() }));
  // Whole stitches all the way round.
  const round = 2 * Math.PI * radius;
  const count = Math.max(8, Math.round(round / (size * 0.085)));
  const pitch = round / count;
  const circle = (stroke: string) => (
    <Svg width={size} height={size}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth={Math.max(2, size * 0.019)}
        strokeLinecap="round"
        strokeDasharray={[pitch * 0.52, pitch * 0.48]}
      />
    </Svg>
  );
  return (
    <Animated.View style={[StyleSheet.absoluteFill, spin]}>
      {circle(rest)}
      <Animated.View style={[StyleSheet.absoluteFill, lit]}>{circle(color)}</Animated.View>
    </Animated.View>
  );
}

/* Providers, as patches sewn on. */

/** A provider's mark on a patch with a stitched edge; the desktop's own with none. */
export function Patch({ harness, size, tilt = 0 }: { harness: Harness | null; size: number; tilt?: number }) {
  const colors = useColors("page");
  // Paper in every theme, so a mark's own colours read on it.
  const paper = "#ffffff";
  const ink = THEMES.ink.palettes.light.sea;
  const edge = size * 0.075;
  return (
    <View
      style={[
        styles.patch,
        { width: size, height: size, borderRadius: size * 0.27, backgroundColor: paper, transform: [{ rotate: `${tilt}deg` }] },
      ]}
    >
      <View
        style={[
          styles.seam,
          {
            top: edge,
            left: edge,
            right: edge,
            bottom: edge,
            borderRadius: size * 0.27 - edge,
            borderColor: withAlpha(colors.sea, 0.5),
            borderWidth: Math.max(1.5, size * 0.02),
          },
        ]}
      />
      {harness ? (
        <ProviderLogo harness={harness} size={Math.round(size * 0.44)} color={ink} />
      ) : (
        <Icon name="computer" size={Math.round(size * 0.44)} color={ink} />
      )}
    </View>
  );
}

const TILTS = [-5, 4, -3, 6, -4, 3];

/** The chosen provider's patch, the others' smaller beside it. */
export function Patches({ chosen, others }: { chosen: Harness | null; others: Harness[] }) {
  return (
    <View style={styles.patches}>
      <Animated.View key={chosen ?? "desktop"} entering={ZoomIn.springify().damping(14)}>
        <Patch harness={chosen} size={104} tilt={-4} />
      </Animated.View>
      {others.slice(0, 4).map((harness, index) => (
        <Animated.View
          key={harness}
          layout={LinearTransition.springify().damping(16)}
          entering={FadeIn.delay(80 + index * 60)}
          style={{ marginTop: index % 2 ? 34 : 6, opacity: 0.92 }}
        >
          <Patch harness={harness} size={52} tilt={TILTS[index % TILTS.length]} />
        </Animated.View>
      ))}
    </View>
  );
}

/* The app itself, in each scheme. */

/** The two schemes, whichever is in use in front. */
export function Phones({ background }: { background?: { source: ImageSourcePropType; opacity: number } | null }) {
  const scheme = useScheme();
  const front = useSharedValue(scheme === "dark" ? 1 : 0);
  useEffect(() => {
    front.set(withSpring(scheme === "dark" ? 1 : 0, { damping: 17, stiffness: 120 }));
  }, [scheme, front]);
  const light = useAnimatedStyle(() => fan(-1, 1 - front.get()));
  const dark = useAnimatedStyle(() => fan(1, front.get()));
  return (
    <View style={styles.phones} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.fanned, { zIndex: scheme === "light" ? 2 : 1 }, light]}>
        <Phone scheme="light" background={background} />
      </Animated.View>
      <Animated.View style={[styles.fanned, { zIndex: scheme === "dark" ? 2 : 1 }, dark]}>
        <Phone scheme="dark" background={background} />
      </Animated.View>
    </View>
  );
}

function fan(side: number, front: number) {
  "worklet";
  return {
    transform: [
      { translateX: side * (44 - front * 12) },
      { translateY: 16 - front * 16 },
      { rotate: `${side * (9 - front * 5)}deg` },
      { scale: 0.84 + front * 0.16 },
    ],
  };
}

function Phone({ scheme, background }: { scheme: Scheme; background?: { source: ImageSourcePropType; opacity: number } | null }) {
  const now = useColors("page");
  const at = useScheme();
  // Follows the theme in use, in a scheme of its own.
  const name = (Object.keys(THEMES) as ThemeName[]).find((theme) => THEMES[theme].palettes[at].sea === now.sea) ?? "mono";
  const colors = paletteFor(scheme, name);
  const art = useArt();
  return (
    <View style={styles.phone}>
      <View style={[styles.display, { backgroundColor: colors.background }]}>
        {background ? (
          <Image source={background.source} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: background.opacity }]} />
        ) : (
          <>
            <View style={{ height: 74, backgroundColor: colors.sea }} />
            <Fray source={FRINGE} height={FRINGE_HEIGHT} color={colors.sea} />
          </>
        )}
        <View style={styles.pill} />
        <Text style={[art.headline, { color: background ? colors.content : colors.onSea }]}>What are{"\n"}we making?</Text>
        <View style={[styles.slip, { backgroundColor: colors.bubble }]} />
        <View style={[styles.reply, { backgroundColor: colors.selection }]} />
        <View style={[styles.reply, styles.replyShort, { backgroundColor: colors.selection }]} />
        <View style={[styles.composer, { backgroundColor: colors.ink }]}>
          <View style={[styles.send, { backgroundColor: colors.sea }]} />
        </View>
      </View>
    </View>
  );
}

/* The cloths, hung up to choose from. */

const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/** A length of cloth on the rail, drawn further down when it is the one. */
export function Hanging({ name, on, height, drop, index }: { name: ThemeName; on: boolean; height: number; drop: number; index: number }) {
  const scheme = useScheme();
  const still = useReducedMotion();
  const { sea: dyed } = paletteFor(scheme, name);
  // Ink in the dark is nearly the tray's own colour.
  const sea = name === "ink" && scheme === "dark" ? shade(dyed, 0.14) : dyed;
  const down = useSharedValue(on ? 1 : 0);
  const sway = useSharedValue(0);
  useEffect(() => {
    if (still) {
      down.set(on ? 1 : 0);
      return;
    }
    down.set(withSpring(on ? 1 : 0, { damping: 11, stiffness: 130 }));
    if (on) sway.set(withSequence(withTiming(1, { duration: 130 }), withSpring(0, { damping: 4, stiffness: 70 })));
  }, [on, still, down, sway]);
  const body = useAnimatedStyle(() => ({ height: height + down.get() * drop }));
  const swing = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.get() * (index % 2 ? 5 : -5)}deg` }],
  }));
  return (
    <Animated.View style={[styles.hanging, swing]}>
      <View style={styles.loops}>
        <View style={[styles.loop, { backgroundColor: sea }]} />
        <View style={[styles.loop, { backgroundColor: sea }]} />
      </View>
      <Animated.View style={[styles.length, { backgroundColor: sea }, body]} />
      {/* Each from a different stretch of it. */}
      <View style={styles.end}>
        <View style={{ marginLeft: -index * 61, width: 1000 }}>
          <Fray source={FRINGE} height={FRINGE_HEIGHT} color={sea} />
        </View>
      </View>
    </Animated.View>
  );
}

/** The rail with every cloth on it, for a small place. */
export function Rail({ chosen }: { chosen: ThemeName }) {
  const colors = useColors();
  return (
    <View style={styles.railWrap}>
      <View style={[styles.rail, { backgroundColor: colors.faint }]} />
      <View style={styles.hung}>
        {THEME_NAMES.map((name, index) => (
          <Hanging key={name} name={name} index={index} on={name === chosen} height={16} drop={17} />
        ))}
      </View>
    </View>
  );
}

/* The projects this phone shows. */

/** Mascots stood in a row, each hopping now and then. */
export function Crowd({ projects, color, size = 38, limit = 6 }: { projects: Project[]; color?: string; size?: number; limit?: number }) {
  const colors = useColors();
  const art = useArt();
  const shown = projects.slice(0, limit);
  return (
    <View style={[styles.crowd, { minHeight: size + 10, gap: size * 0.4 }]}>
      {shown.map((project, index) => (
        <Animated.View
          key={project.id}
          entering={ZoomIn.springify().damping(13)}
          exiting={ZoomOut.duration(160)}
          layout={LinearTransition.springify().damping(17)}
        >
          <Hop index={index}>
            <ProjectMascot project={project.path} name={project.mascot} color={color ?? project.color} size={size} />
          </Hop>
        </Animated.View>
      ))}
      {/* Places kept for them. */}
      {projects.length
        ? null
        : [0, 1, 2].map((place) => (
            <Animated.View
              key={place}
              entering={FadeIn.delay(160 + place * 70)}
              style={{
                width: size,
                height: size,
                borderRadius: size * 0.24,
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: color ?? colors.faint,
                opacity: 0.5 - place * 0.14,
              }}
            />
          ))}
      {projects.length > limit ? (
        <Text style={[art.more, { color: color ?? colors.muted }]}>+{projects.length - limit}</Text>
      ) : null}
    </View>
  );
}

function Hop({ index, children }: { index: number; children: ReactNode }) {
  const still = useReducedMotion();
  const up = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    up.set(
      withDelay(
        500 + index * 170,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }),
            withDelay(3200, withTiming(0, { duration: 1 })),
          ),
          -1,
        ),
      ),
    );
  }, [still, index, up]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -up.get() * 9 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const useArt = themedStyles(() => ({
  headline: {
    position: "absolute",
    left: 11,
    top: 40,
    fontSize: 14,
    lineHeight: 15.5,
    fontWeight: "600",
    letterSpacing: -0.5,
  },
  more: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
}));

const styles = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  tether: { width: TETHER.width, height: TETHER.height, alignSelf: "center" },
  screen: {
    position: "absolute",
    left: 42,
    top: 22,
    width: 136,
    height: 90,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { width: 42, height: 42 },
  base: { position: "absolute", left: 24, top: 115, width: 154, height: 12, borderRadius: 4, borderBottomLeftRadius: 9, alignItems: "center" },
  notch: { width: 34, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  handset: {
    position: "absolute",
    left: 236,
    top: 38,
    width: 54,
    height: 102,
    borderRadius: 14,
    borderCurve: "continuous",
    padding: 4,
  },
  glass: { flex: 1, borderRadius: 10, borderCurve: "continuous", overflow: "hidden" },
  island: { alignSelf: "center", marginTop: 5, width: 15, height: 4, borderRadius: 2 },
  lines: { marginTop: 14, marginLeft: 7, gap: 4 },
  line: { width: 26, height: 4, borderRadius: 2 },
  shorter: { width: 18 },
  glassEdge: { position: "absolute", left: 0, right: 0, bottom: 0, height: 52 },
  frayUp: { transform: [{ scaleY: -1 }], height: 30, overflow: "hidden", justifyContent: "flex-end" },
  patch: {
    alignItems: "center",
    justifyContent: "center",
    borderCurve: "continuous",
    boxShadow: "0px 8px 20px rgba(0, 0, 0, 0.18), 0px 1px 3px rgba(0, 0, 0, 0.14)",
  },
  seam: { position: "absolute", borderStyle: "dashed", borderCurve: "continuous" },
  patches: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingHorizontal: 26, paddingTop: 18, paddingBottom: 24, height: 146 },
  phones: { height: 260, alignItems: "center", paddingRight: 14 },
  fanned: { position: "absolute", top: 30 },
  phone: {
    width: 122,
    height: 216,
    padding: 4,
    borderRadius: 25,
    borderCurve: "continuous",
    backgroundColor: "#0b0b0c",
    boxShadow: "0px 14px 34px rgba(0, 0, 0, 0.3), 0px 0px 0px 1px rgba(255, 255, 255, 0.22)",
  },
  display: { flex: 1, borderRadius: 21, borderCurve: "continuous", overflow: "hidden" },
  pill: { position: "absolute", top: 6, alignSelf: "center", width: 30, height: 9, borderRadius: 5, backgroundColor: "#0b0b0c" },
  slip: { position: "absolute", right: 9, top: 118, width: 52, height: 15, borderRadius: 7, borderBottomRightRadius: 2 },
  reply: { position: "absolute", left: 10, top: 142, width: 84, height: 6, borderRadius: 3 },
  replyShort: { top: 153, width: 58 },
  composer: { position: "absolute", left: 7, right: 7, bottom: 8, height: 30, borderRadius: 13, borderCurve: "continuous", alignItems: "flex-end", justifyContent: "center", paddingRight: 6 },
  send: { width: 18, height: 18, borderRadius: 9 },
  hanging: { flex: 1, transformOrigin: "top" },
  loops: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: "16%" },
  loop: { width: 4, height: 9 },
  length: { borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  end: { height: FRINGE_HEIGHT - 2, overflow: "hidden" },
  railWrap: { paddingTop: 2 },
  rail: { position: "absolute", left: -4, right: -4, top: 4, height: 3, borderRadius: 2 },
  hung: { flexDirection: "row", gap: 5 },
  crowd: { flexDirection: "row", alignItems: "flex-end" },
});
