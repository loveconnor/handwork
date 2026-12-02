import type { ReactElement, ReactNode } from "react";
import { useHeaderHeight } from "expo-router/react-navigation";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, type IconName } from "@/ui/Icon";
import { FRINGE_REACH } from "@/ui/Cloth";
import { Key, LitRow, trayStyle } from "@/ui/Tray";
import { themedStyles, useColors } from "@/ui/theme";

import { GUTTER } from "./SettingsHero";

/** Where pages start under the header, clear of its fringe. */
export const PAGE_TOP = FRINGE_REACH + 10;

/**
 * A settings page's scroll shell. The sheet's transparent native header sits
 * over it, so the content pads below through iOS's automatic insets; under a
 * header of its own, `top` sets the room for it instead.
 */
export function SettingsPage({
  top,
  hero,
  children,
  onRefresh,
  refreshing = false,
}: {
  top?: number;
  /** A Hero, at the head of the page. */
  hero?: ReactNode;
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  // The native height includes the top safe area. Android doesn't apply
  // ScrollView's iOS-only automatic content insets under transparent headers.
  const headerHeight = useHeaderHeight();
  const contentTop =
    top ?? (Platform.OS === "android" ? headerHeight + (hero ? 0 : PAGE_TOP) : undefined);
  return (
    <ScrollView
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.muted}
            colors={[colors.muted]}
          />
        ) : undefined
      }
      contentInsetAdjustmentBehavior={contentTop === undefined ? "automatic" : "never"}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.page,
        hero ? styles.underHero : null,
        contentTop === undefined ? null : { paddingTop: contentTop },
        { paddingBottom: bottom + 40 },
      ]}
    >
      {hero}
      {children}
    </ScrollView>
  );
}

/**
 * A row: an icon (or any small element) if given, label, an optional value, and a
 * chevron unless told otherwise or given an accessory in its place.
 */
export function SettingsRow({
  icon,
  label,
  detail,
  value,
  onPress,
  showChevron = true,
  accessory,
  destructive,
  selected = false,
}: {
  icon?: IconName | ReactElement;
  label: string;
  /** A quiet line under the label. */
  detail?: string;
  value?: string;
  onPress?: () => void;
  showChevron?: boolean;
  accessory?: ReactNode;
  destructive?: boolean;
  /** The chosen one of its list, lit in the cloth's colour. */
  selected?: boolean;
}) {
  return (
    <LitRow lit={selected} label={label} onPress={onPress}>
      <RowBody
        {...{ icon, label, detail, value, accessory, destructive, showChevron: showChevron && !selected }}
      />
    </LitRow>
  );
}

/** Drawn inside the row, so it takes the colours of what it is on. */
function RowBody({
  icon,
  label,
  detail,
  value,
  showChevron,
  accessory,
  destructive,
}: {
  icon?: IconName | ReactElement;
  label: string;
  detail?: string;
  value?: string;
  showChevron: boolean;
  accessory?: ReactNode;
  destructive?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const tint = destructive ? colors.deletions : colors.content;
  return (
    <>
      {icon ? <Key icon={icon} color={tint} /> : null}
      <View style={[styles.text, !icon && styles.bare]}>
        <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
          {label}
        </Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {value ? (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {accessory ??
        (showChevron ? (
          <Icon name="chevronRight" size={16} color={colors.faint} />
        ) : null)}
    </>
  );
}

/** A page of settings as a tile: what it is set to, drawn, over its name. */
export function SettingsTile({
  label,
  value,
  children,
  onPress,
}: {
  label: string;
  value: string;
  children: ReactNode;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
    >
      <View pointerEvents="none" style={styles.tileArt}>
        {children}
      </View>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.tileValue} numberOfLines={1}>
        {value}
      </Text>
    </Pressable>
  );
}

/** Leaving a setting to the desktop, drawn inside its row. */
export function DesktopRow({ detail }: { detail: string }) {
  return <RowBody icon="computer" label="Same as desktop" detail={detail} showChevron={false} />;
}

/** A hairline between groups of rows. */
export function SettingsDivider() {
  const styles = useStyles();
  return <View style={styles.divider} />;
}

const useStyles = themedStyles((colors) => ({
  page: {
    paddingHorizontal: GUTTER,
    paddingTop: PAGE_TOP,
  },
  underHero: {
    paddingTop: 0,
  },
  text: {
    flex: 1,
    gap: 1,
  },
  detail: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    fontSize: 16,
    fontWeight: "500",
  },
  bare: {
    marginLeft: 5,
  },
  value: {
    flexShrink: 1,
    maxWidth: "50%",
    color: colors.muted,
    fontSize: 14,
  },
  tile: {
    ...trayStyle(colors),
    flexBasis: "47%",
    flexGrow: 1,
    height: 168,
    padding: 15,
    borderRadius: 24,
    overflow: "hidden",
  },
  tilePressed: {
    opacity: 0.8,
    transform: [{ scale: 0.975 }],
  },
  tileArt: {
    flex: 1,
  },
  tileLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "500",
  },
  tileValue: {
    color: colors.content,
    fontSize: 17,
    fontWeight: "600",
    marginTop: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.stroke,
    marginVertical: 8,
  },
}));
