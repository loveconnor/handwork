import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutRectangle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";

import { blend, shade, themedStyles, useColors, withAlpha, type Palette } from "@/ui/theme";
import { useConnection } from "./ConnectionProvider";
import { OPEN_HOLD, OPEN_WEAVE, opened, SPLASH_SIZE, useOpening, useOpeningClock, useUncovered } from "./launch";
import { PairingLinkSheet } from "./PairingLinkSheet";
import { Undyed } from "./Undyed";
import { ClothGround, LongThread, longThreadX, threadWidth, useSway, WOVEN_MS, WovenMark, type Sway } from "./WovenMark";

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const EASE = Easing.out(Easing.cubic);
const GUTTER = 28;
const BUTTON = 60;
/** How far in from the button's edge its stitching runs. */
const SEAM = 5;

/**
 * The first screen on a fresh install: the app's icon come to life. Its mark
 * is woven into one sheet of cloth, unpicked at its feet, and one of its
 * threads runs down past the words and sews the button.
 */
export function ConnectScreen() {
  const colors = useColors();
  const styles = useStyles();
  const connection = useConnection();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const scan = async () => {
    const result = permission?.granted ? permission : await requestPermission();
    if (result.granted) {
      setCameraError("");
      setScanning(true);
    } else
      setCameraError(
        "Allow camera access in your phone’s settings, or paste a pairing link.",
      );
  };
  const error = connection.error || cameraError;
  const sway = useSway();
  const taut = useSharedValue(0);
  // As wide as the page, until that would leave the words too little room.
  const short = height < 740;
  const size = Math.round(Math.min(width - GUTTER * 2, height * (short ? 0.375 : 0.4), 440));
  const top = insets.top + Math.max(12, height * 0.03);
  const opening = useOpening();
  useEffect(opened, []);
  const uncovered = useUncovered(true);
  const begun = !opening || uncovered;
  const wovenAt = opening ? OPEN_HOLD + OPEN_WEAVE : WOVEN_MS;
  const [actions, setActions] = useState<LayoutRectangle | null>(null);
  const [button, setButton] = useState<LayoutRectangle | null>(null);
  return (
    <View style={styles.root}>
      <Animated.View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        entering={FadeIn.duration(900)}
      >
        <LinearGradient
          colors={[colors.sea, colors.sea, shade(colors.sea, -0.16)]}
          locations={[0, 0.4, 1]}
          style={StyleSheet.absoluteFill}
        />
        <ClothGround />
        {/* Plain behind the status bar: iOS picks its colour from what is under it. */}
        <LinearGradient
          colors={[colors.sea, colors.sea, withAlpha(colors.sea, 0)]}
          locations={[0, 0.4, 1]}
          style={[styles.head, { height: top + 40 }]}
        />
      </Animated.View>
      {actions && button ? (
        <LongThread
          after={wovenAt}
          from={{ x: GUTTER + longThreadX(size), y: top + size }}
          // In under the button's edge, where its seam begins.
          to={{ x: actions.x + button.width - BUTTON / 2 - 10, y: actions.y + button.y + SEAM + 2 }}
          width={threadWidth(size)}
          taut={taut}
          sway={sway}
        />
      ) : null}
      <View style={[styles.content, { paddingTop: top, paddingBottom: insets.bottom + 8 }]}>
        {opening ? (
          <OpeningMark begun={begun} size={size} top={top} sway={sway} busy={connection.working} />
        ) : (
          <WovenMark size={size} sway={sway} busy={connection.working} />
        )}
        {begun ? (
          <>
            <Animated.View style={[styles.intro, short && styles.shortIntro]} entering={FadeInDown.duration(800).delay(700).easing(EASE)}>
              <Text accessibilityRole="header" style={[styles.title, short && styles.shortTitle]}>
                Pick up{"\n"}the thread.
              </Text>
              <Text style={styles.subtitle}>
                Your desktop sessions, in your hand.{"\n"}Pair in desktop
                Settings → Mobile.
              </Text>
            </Animated.View>
            <Animated.View
              style={styles.actions}
              onLayout={(event) => setActions(event.nativeEvent.layout)}
              entering={FadeInDown.duration(800).delay(850).easing(EASE)}
            >
              {error ? (
                <Text accessibilityLiveRegion="polite" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View onLayout={(event) => setButton(event.nativeEvent.layout)}>
                <SewnButton
                  label={connection.working ? "Connecting…" : "Scan QR code"}
                  busy={connection.working}
                  sewnAt={wovenAt + 760}
                  taut={taut}
                  onPress={() => void scan()}
                />
              </View>
              <View style={styles.others}>
                <Other label="Paste a link" disabled={connection.working} onPress={() => setPasting(true)} />
                <View style={styles.stitch} />
                {/* A sample workspace on the phone, for a look round without a desktop. */}
                <Other label="Try the demo" disabled={connection.working} onPress={() => void connection.startDemo()} />
              </View>
            </Animated.View>
          </>
        ) : null}
      </View>
      <PairingLinkSheet
        isPresented={pasting}
        onDismiss={() => setPasting(false)}
        onConnect={(link) => {
          setPasting(false);
          void connection.pair(link);
        }}
      />
      <Modal
        visible={scanning}
        animationType="slide"
        onRequestClose={() => setScanning(false)}
      >
        <Scanner
          active={scanning}
          onScan={(data) => {
            setScanning(false);
            void connection.pair(data);
          }}
          onCancel={() => setScanning(false)}
        />
      </Modal>
    </View>
  );
}

/**
 * The splash screen's mark, turned to cloth as it travels from the middle of
 * the screen to its place at the head of this one.
 */
function OpeningMark({ begun, size, top, sway, busy }: { begun: boolean; size: number; top: number; sway: Sway; busy: boolean }) {
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const opening = useOpeningClock(begun && !still, 2200);
  const woven = useDerivedValue(() => (still ? 1 : opening.woven.get()));
  const hung = useDerivedValue(() => (still ? 1 : opening.hung.get()));
  const placed = useDerivedValue(() =>
    still
      ? 1
      : Easing.out(Easing.back(0.7))(
          Math.max(0, Math.min(1, (opening.clock.get() - OPEN_HOLD) / 820)),
        ),
  );
  const travel = useAnimatedStyle(() => {
    const away = 1 - placed.get();
    return {
      transform: [
        { translateX: away * (width / 2 - GUTTER - size / 2) },
        { translateY: away * (height / 2 - top - size / 2) },
        { scale: 1 - away * (1 - SPLASH_SIZE / size) },
      ],
    };
  });
  return (
    <>
      <Undyed woven={woven} mark={size} />
      <Animated.View style={[{ width: size, height: size }, travel]}>
        <WovenMark size={size} sway={sway} busy={busy} weave={{ woven, hung }} solid />
      </Animated.View>
    </>
  );
}

/**
 * A patch of the mark's colour sewn onto the cloth by a running stitch. The
 * stitches run along it while `busy`. Pressing it pulls the thread taut.
 */
function SewnButton({
  label,
  busy,
  sewnAt,
  taut,
  onPress,
}: {
  label: string;
  busy: boolean;
  /** Milliseconds until the thread reaches it. */
  sewnAt: number;
  taut: SharedValue<number>;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const sewn = useSharedValue(still ? 1 : 0);
  const run = useSharedValue(0);
  useEffect(() => {
    if (!still) sewn.set(withDelay(sewnAt, withTiming(1, { duration: 500 })));
  }, [still, sewnAt, sewn]);
  useEffect(() => {
    if (busy && !still) {
      run.set(0);
      run.set(withRepeat(withTiming(-24, { duration: 700, easing: Easing.linear }), -1));
    } else cancelAnimation(run);
  }, [busy, still, run]);
  const seam = useAnimatedProps(() => ({
    strokeDashoffset: run.get() + (1 - sewn.get()) * 36,
    strokeOpacity: sewn.get() * 0.5,
  }));
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: 1 - taut.get() * 0.025 }] }));
  return (
    <Animated.View style={pressed}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPressIn={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          taut.set(withSpring(1, { damping: 18, stiffness: 320 }));
        }}
        onPressOut={() => taut.set(withSpring(0, { damping: 7, stiffness: 110 }))}
        onPress={onPress}
        style={styles.button}
      >
        {width ? (
          <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
            <AnimatedRect
              animatedProps={seam}
              x={SEAM}
              y={SEAM}
              width={width - SEAM * 2}
              height={BUTTON - SEAM * 2}
              rx={(BUTTON - SEAM * 2) / 2}
              fill="none"
              stroke={colors.sea}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeDasharray={[6, 6]}
            />
          </Svg>
        ) : null}
        <Text style={styles.buttonLabel}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

function Other({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.other, (pressed || disabled) && styles.dimmed]}
    >
      <Text style={styles.otherLabel}>{label}</Text>
    </Pressable>
  );
}

/** The camera, whole screen, with a tacked frame to hold the desktop's code in. */
function Scanner({
  active,
  onScan,
  onCancel,
}: {
  active: boolean;
  onScan: (data: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const frame = Math.min(width - 96, 300);
  const edge = frame - 2;
  const corner = 34;
  const r = 26;
  return (
    <View style={styles.scanner}>
      {active ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => onScan(data)}
        />
      ) : null}
      <View pointerEvents="none" style={styles.frame}>
        <Svg width={frame} height={frame}>
          <Path
            d={[
              `M2 ${2 + r + corner}V${2 + r}A${r} ${r} 0 0 1 ${2 + r} 2H${2 + r + corner}`,
              `M${edge - r - corner} 2H${edge - r}A${r} ${r} 0 0 1 ${edge} ${2 + r}V${2 + r + corner}`,
              `M${edge} ${edge - r - corner}V${edge - r}A${r} ${r} 0 0 1 ${edge - r} ${edge}H${edge - r - corner}`,
              `M${2 + r + corner} ${edge}H${2 + r}A${r} ${r} 0 0 1 2 ${edge - r}V${edge - r - corner}`,
            ].join("")}
            stroke="#ffffff"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeDasharray={[9, 8]}
            fill="none"
          />
        </Svg>
      </View>
      <View style={[styles.scanFoot, { paddingBottom: insets.bottom + 16 }]}>
        <ClothGround />
        <Text style={styles.scanTitle}>Scan the code on your desktop</Text>
        <Text style={styles.scanHint}>Open Settings → Mobile → Pair phone.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={({ pressed }) => [styles.cancel, pressed && styles.dimmed]}
        >
          <Text style={styles.cancelLabel}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  root: {
    flex: 1,
    backgroundColor: colors.sea,
  },
  head: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  content: {
    flex: 1,
    paddingHorizontal: GUTTER,
  },
  intro: {
    flex: 1,
    justifyContent: "flex-end",
    paddingBottom: 26,
  },
  title: {
    color: colors.onSea,
    fontSize: 52,
    lineHeight: 52,
    fontWeight: "600",
    letterSpacing: -2.2,
  },
  shortTitle: {
    fontSize: 44,
    lineHeight: 44,
    fontWeight: "600",
    letterSpacing: -1.8,
  },
  shortIntro: {
    paddingBottom: 20,
  },
  subtitle: {
    marginTop: 12,
    maxWidth: 300,
    color: blend(colors.sea, colors.onSea, 0.84),
    fontSize: 16,
    lineHeight: 22,
  },
  actions: {
    gap: 4,
  },
  error: {
    color: colors.onSea,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  button: {
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.onSea,
    boxShadow: "0px 10px 24px rgba(0, 0, 0, 0.16), 0px 1px 2px rgba(0, 0, 0, 0.14)",
  },
  buttonLabel: {
    color: colors.sea,
    fontSize: 17,
    fontWeight: "600",
  },
  others: {
    flexDirection: "row",
    alignItems: "center",
  },
  other: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 15,
  },
  otherLabel: {
    color: colors.onSea,
    fontSize: 15,
    fontWeight: "500",
  },
  stitch: {
    width: 2,
    height: 14,
    borderRadius: 1,
    backgroundColor: withAlpha(colors.onSea, 0.4),
  },
  dimmed: {
    opacity: 0.55,
  },
  scanner: {
    flex: 1,
    backgroundColor: "#000000",
    justifyContent: "flex-end",
  },
  frame: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scanFoot: {
    paddingTop: 26,
    paddingHorizontal: GUTTER,
    backgroundColor: colors.sea,
    overflow: "hidden",
  },
  scanTitle: {
    color: colors.onSea,
    fontSize: 22,
    fontWeight: "600",
  },
  scanHint: {
    marginTop: 6,
    color: blend(colors.sea, colors.onSea, 0.84),
    fontSize: 16,
    lineHeight: 22,
  },
  cancel: {
    alignItems: "center",
    marginTop: 22,
    paddingVertical: 16,
    borderRadius: BUTTON / 2,
    backgroundColor: withAlpha(colors.onSea, 0.16),
  },
  cancelLabel: {
    color: colors.onSea,
    fontSize: 16,
    fontWeight: "600",
  },
}));

/** The connection screens' shared styles, in a palette's colours. */
export const connectionStyleSheet = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: 28,
    },
    title: {
      color: colors.content,
      fontSize: 34,
      lineHeight: 40,
      fontWeight: "600",
    },
    subtitle: { color: colors.muted, fontSize: 16, lineHeight: 24 },
    primary: {
      backgroundColor: colors.sea,
      borderRadius: 32,
      padding: 17,
      alignItems: "center",
    },
    primaryLabel: { color: colors.onSea, fontSize: 16, fontWeight: "600" },
    secondary: {
      color: colors.accent,
      textAlign: "center",
      padding: 14,
      fontSize: 16,
    },
    error: {
      color: colors.deletions,
      fontSize: 14,
      lineHeight: 21,
      marginBottom: 16,
    },
  });

export const useConnectionStyles = themedStyles(connectionStyleSheet);
