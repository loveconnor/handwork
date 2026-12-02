import type { ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  useAnimatedStyle,
  type AnimatedStyle,
} from "react-native-reanimated";

import { FadingBackground } from "@/features/background/FadingBackground";
import type { EmptyBackground } from "@/features/background/useEmptyBackground";
import type { Project } from "@/features/workspace/types";
import { ProjectMascot } from "@/features/mascots/ProjectMascot";
import { ClothSheet } from "@/ui/Cloth";
import { Icon } from "@/ui/Icon";
import { OnSurface, themedStyles, useColors } from "@/ui/theme";

import { COMPOSER_FADE, useSessionLayout } from "./SessionScreen";

export const EMPTY_HEADLINE = "What are\nwe making?";

/** How much of the screen the cloth covers before its hem. */
const CLOTH = 0.5;
/** How far it is drawn up as the keyboard opens. */
const DRAWN_UP = 150;

/** How far past the solid cloth the words come down, over its hem's first folds. */
const WORDS_BELOW = 6;

/** Space between the composer and what rests on it. */
const ACCESSORY_GAP = 10;

/** The photo is drawn a moment after the screen opens, so it eases in slower. */
const BACKGROUND_ENTER = FadeIn.duration(520).easing(Easing.out(Easing.quad));

// Empty conversation: the cloth pulled down over the top of the page, the
// project and the headline written on it. A background picked on this phone
// for the project takes the cloth's place, with the words over it.
export function EmptySession({
  project,
  background,
  hasPhoto = false,
  accessory,
}: {
  project?: Project;
  /** From useEmptyBackground; none until a photo is picked and drawn. */
  background?: EmptyBackground | null;
  /** Whether a photo is set, drawn yet or not; without one, the cloth. */
  hasPhoto?: boolean;
  /** Rests on top of the composer, as the working sessions' pill. */
  accessory?: ReactNode;
}) {
  const styles = useStyles();
  // Held hidden until the insets it centres between are final, so it doesn't
  // jump up as the composer is first measured.
  const { top, bottom, settled, extraContentPadding } = useSessionLayout();
  const colors = useColors();
  const { height } = useWindowDimensions();
  const cloth = Math.round(height * CLOTH);
  // The cloth is drawn up as the keyboard opens and the words go with it, so
  // the raised composer doesn't sit on them, and back as it closes.
  const keyboard = useReanimatedKeyboardAnimation();
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(keyboard.progress.get(), [0, 0.6], [1, 0], "clamp"),
    transform: [{ translateY: -keyboard.progress.get() * DRAWN_UP }],
  }));
  const drawn = useAnimatedStyle(() => ({
    transform: [{ translateY: -keyboard.progress.get() * DRAWN_UP }],
  }));
  // Rides the composer's top edge as it grows past one line.
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: -(extraContentPadding?.get() ?? 0) }],
  }));
  return (
    <View style={styles.root}>
      {background ? (
        <Animated.View
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          entering={BACKGROUND_ENTER}
        >
          <FadingBackground {...background} />
        </Animated.View>
      ) : hasPhoto ? null : (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, drawn]}>
          <ClothSheet height={cloth} />
        </Animated.View>
      )}
      {/* A scroll view with nothing to scroll, as in the transcript: it bounces,
          so dragging down takes the keyboard with it, and a tap dismisses it. */}
      <ScrollView
        alwaysBounceVertical
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        style={!settled && styles.unsettled}
        contentContainerStyle={
          hasPhoto
            ? [styles.over, { paddingTop: top, paddingBottom: bottom }]
            : { minHeight: cloth + WORDS_BELOW }
        }
      >
        <OnSurface value={hasPhoto ? "page" : "sea"}>
          <Words
            project={project}
            color={hasPhoto ? (project?.color ?? colors.content) : colors.onSea}
            style={fade}
          />
        </OnSurface>
      </ScrollView>
      {accessory ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.accessory,
            // `bottom` reaches past the composer by its fade.
            { bottom: bottom - COMPOSER_FADE + ACCESSORY_GAP },
            !settled && styles.unsettled,
            lift,
          ]}
        >
          {accessory}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Whose session it will be, and the question. */
function Words({
  project,
  color,
  style,
}: {
  project?: Project;
  color: string;
  style: StyleProp<AnimatedStyle<ViewStyle>>;
}) {
  const styles = useStyles();
  return (
    <Animated.View style={[styles.words, style]}>
      {project ? (
        <View style={styles.project}>
          {project.kind === "chats" ? (
            <Icon name="chat" size={16} color={color} />
          ) : (
            <ProjectMascot
              project={project.path}
              name={project.mascot}
              color={color}
              size={16}
            />
          )}
          <Text style={styles.projectName} numberOfLines={1}>
            {project.name}
          </Text>
        </View>
      ) : null}
      <Text accessibilityRole="header" style={styles.headline} maxFontSizeMultiplier={1.3}>
        {project?.kind === "chats" ? "What’s on\nyour mind?" : EMPTY_HEADLINE}
      </Text>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  root: {
    flex: 1,
  },
  over: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 110,
  },
  // Down at the cloth's foot, just above where it starts to fray.
  words: {
    flexGrow: 1,
    justifyContent: "flex-end",
    gap: 12,
    paddingHorizontal: 24,
  },
  project: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  projectName: {
    flexShrink: 1,
    color: colors.content,
    fontSize: 16,
    fontWeight: "500",
  },
  headline: {
    color: colors.content,
    fontSize: 50,
    lineHeight: 52,
    fontWeight: "600",
    letterSpacing: -2.2,
  },
  accessory: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  unsettled: {
    opacity: 0,
  },
}));
