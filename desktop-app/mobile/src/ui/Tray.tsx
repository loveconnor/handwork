import type { ReactElement, ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";

import { Icon, type IconName } from "./Icon";
import { OnSurface, shade, THEMES, themedStyles, useColors, type Palette } from "./theme";

/** A fill of the cloth's colour, lit from above, as the desktop's buttons are. */
export const gloss = (color: string): ViewStyle => ({
  backgroundColor: color,
  experimental_backgroundImage: `linear-gradient(180deg, ${shade(color, 0.1)}, ${shade(color, -0.08)})`,
  boxShadow:
    "inset 0px 1px 0px rgba(255, 255, 255, 0.22), 0px 1px 2px rgba(0, 0, 0, 0.18)",
});

/** A card of ink, as the composer is: dark in both schemes, lifted off the page. */
export const inkStyle = (colors: Palette) =>
  ({
    borderCurve: "continuous",
    backgroundColor: colors.ink,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.inkEdge,
    boxShadow: "0px 10px 28px rgba(0, 0, 0, 0.16), 0px 2px 6px rgba(0, 0, 0, 0.12)",
  }) as const;

/** The tray style alone, for views that lay themselves out. */
export const trayStyle = (colors: Palette) =>
  ({
    backgroundColor: colors.tray,
    borderRadius: 20,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.stroke,
  }) as const;

/** Where a group of rows sits: sunk a little into the page. */
export function Tray({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return <View style={[styles.tray, style]}>{children}</View>;
}

/** A section's title, over its tray. */
export function SectionHeading({
  children,
  first = false,
  aside,
}: {
  children: ReactNode;
  first?: boolean;
  aside?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.headingRow, first && styles.firstHeading]}>
      <Text accessibilityRole="header" style={styles.heading}>
        {children}
      </Text>
      {aside}
    </View>
  );
}

/** A quiet line under a tray. */
export function Note({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const styles = useStyles();
  return (
    <Text style={styles.note} onPress={onPress}>
      {children}
    </Text>
  );
}

/** A raised tile holding an icon. */
export function Key({
  icon,
  color,
  size = 34,
}: {
  icon: IconName | ReactElement;
  color?: string;
  size?: number;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.key, { width: size, height: size }]}>
      {typeof icon === "string" ? (
        <Icon name={icon} size={Math.round(size * 0.53)} color={color ?? colors.content} />
      ) : (
        icon
      )}
    </View>
  );
}

/** A row that can be the chosen one, which is cut from the cloth itself. */
export function LitRow({
  lit,
  color,
  children,
  onPress,
  label,
  hint,
  role = "button",
  checked,
  style,
}: {
  lit: boolean;
  /** Chosen, but shown some other way than lit. */
  checked?: boolean;
  /** Lit in another colour than the cloth's: red, for full access. */
  color?: string;
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  hint?: string;
  role?: "button" | "radio" | "checkbox";
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors("page");
  const styles = useStyles("page");
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={role === "button" ? { selected: lit } : { checked: checked ?? lit, selected: checked ?? lit }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        lit && gloss(color ?? colors.sea),
        pressed && !lit && styles.pressed,
        style,
      ]}
    >
      <OnSurface value={lit ? "sea" : "page"}>{children}</OnSurface>
    </Pressable>
  );
}

/** A row of stitches, the first few drawn through. */
export function Stitches({
  filled,
  total,
  color,
}: {
  filled: number;
  total: number;
  color?: string;
}) {
  const colors = useColors();
  return (
    <View style={stitchStyles.stitches} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={[
            stitchStyles.stitch,
            { backgroundColor: index < filled ? (color ?? colors.accent) : colors.selection },
          ]}
        />
      ))}
    </View>
  );
}

const TALL_SWITCH =
  Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

/** A switch in the cloth's colour. */
export function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}) {
  const colors = useColors("page");
  // Ink in the dark is the page's own grey, so its track is a lighter one.
  const faint = colors.sea === THEMES.ink.palettes.dark.sea;
  return (
    <View style={stitchStyles.toggle}>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: faint ? "#74747c" : colors.sea }}
        ios_backgroundColor={colors.selection}
      />
    </View>
  );
}

/** A few choices side by side in a tray, the chosen one a raised key. */
export function KeySwitch<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.tray, styles.switch]}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            style={[styles.option, on && styles.optionOn]}
          >
            {option.icon ? (
              <Icon name={option.icon} size={16} color={on ? colors.content : colors.muted} />
            ) : null}
            <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const stitchStyles = StyleSheet.create({
  // iOS 26's switch is shorter than the space it asks for, and sits at its top.
  toggle: {
    paddingTop: TALL_SWITCH ? 4 : 0,
  },
  stitches: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  stitch: {
    width: 11,
    height: 4,
    borderRadius: 2,
  },
});

const useStyles = themedStyles((colors) => ({
  tray: {
    ...trayStyle(colors),
    padding: 5,
    gap: 2,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 28,
    marginBottom: 10,
    marginHorizontal: 6,
  },
  firstHeading: {
    marginTop: 0,
  },
  heading: {
    color: colors.content,
    fontSize: 15,
    fontWeight: "600",
  },
  note: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 10,
    marginHorizontal: 6,
  },
  key: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: colors.key,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.stroke,
    boxShadow: "0px 1px 2px rgba(0, 0, 0, 0.07)",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 15,
    borderCurve: "continuous",
  },
  pressed: {
    backgroundColor: colors.selection,
  },
  switch: {
    flexDirection: "row",
    gap: 4,
  },
  option: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 42,
    borderRadius: 15,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "transparent",
  },
  optionOn: {
    backgroundColor: colors.key,
    borderColor: colors.stroke,
    boxShadow: "0px 1px 3px rgba(0, 0, 0, 0.1)",
  },
  optionLabel: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: "500",
  },
  optionLabelOn: {
    color: colors.content,
  },
}));
