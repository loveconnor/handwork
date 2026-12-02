import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ClothGround } from "@/features/connection/WovenMark";
import { Fray, HEM, HEM_HEIGHT } from "@/ui/Cloth";
import { OnSurface, themedStyles, useColors, withAlpha } from "@/ui/theme";

/** A page's own gutter, which its hero runs across. */
export const GUTTER = 16;
/** From the hero's words to what lies on its hem. */
export const BELOW_HERO = 88;

/**
 * The sheet of cloth a settings page opens on: a picture of what the page is
 * for, what it is set to, and the hem fraying out under the first tray. It
 * scrolls away under the header, which is cut from the same cloth.
 */
export function Hero({
  title,
  subtitle,
  children,
  beside,
  foot,
}: {
  title: string;
  subtitle?: string;
  /** The picture, over the words. */
  children?: ReactNode;
  /** Or one running off the far side, which the words leave room for. */
  beside?: ReactNode;
  /** Under the words. */
  foot?: ReactNode;
}) {
  const colors = useColors("page");
  const styles = useStyles("sea");
  return (
    <View style={styles.hero}>
      {/* Up past the top too, for what shows as the page is pulled down. */}
      <View style={[styles.sheet, { backgroundColor: colors.sea }]} />
      <View pointerEvents="none" style={styles.hem}>
        <Fray source={HEM} height={HEM_HEIGHT} color={colors.sea} />
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <ClothGround />
        {/* The header over it is plain. */}
        <LinearGradient
          colors={[colors.sea, withAlpha(colors.sea, 0)]}
          style={styles.plain}
        />
      </View>
      <OnSurface value="sea">
        {children}
        {beside ? (
          <View pointerEvents="none" style={styles.beside}>
            {beside}
          </View>
        ) : null}
        <View style={[styles.words, beside ? styles.leaving : null]}>
          <Text accessibilityRole="header" style={[styles.title, beside ? styles.narrow : null]} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {foot}
      </OnSurface>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  hero: {
    marginHorizontal: -GUTTER,
    marginBottom: BELOW_HERO,
    paddingTop: 20,
  },
  sheet: {
    position: "absolute",
    top: -1200,
    left: 0,
    right: 0,
    bottom: 0,
  },
  hem: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "100%",
    marginTop: -6,
  },
  plain: {
    height: 60,
  },
  beside: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: -60,
    width: "58%",
  },
  leaving: {
    minHeight: 226,
    width: "56%",
    paddingRight: 0,
    justifyContent: "flex-end",
  },
  words: {
    paddingHorizontal: 24,
    gap: 6,
  },
  title: {
    color: colors.content,
    fontSize: 36,
    lineHeight: 39,
    fontWeight: "600",
  },
  narrow: {
    fontSize: 33,
    lineHeight: 36,
    fontWeight: "600",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
  },
}));
