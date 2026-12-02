import { Host, Slider } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";

import {
  OPACITY_RANGE,
  useEmptyBackground,
} from "@/features/background/useEmptyBackground";
import {
  useAppearancePreference,
  type AppearancePreference,
} from "@/features/settings/appearance";
import { Hanging, Phones } from "@/features/settings/SettingsArt";
import { Hero } from "@/features/settings/SettingsHero";
import { SettingsPage, SettingsRow } from "@/features/settings/SettingsUI";
import { useCollapsedToolCalls } from "@/features/settings/toolCalls";
import { projectForRoute } from "@/features/workspace/routing";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { Icon, type IconName } from "@/ui/Icon";
import { KeySwitch, SectionHeading, Toggle, Tray } from "@/ui/Tray";
import {
  setTheme,
  themedStyles,
  THEMES,
  useColors,
  useTheme,
  type ThemeName,
} from "@/ui/theme";

// Appearance: the open project's empty-session background first, shown as it
// will look, then light, dark or the phone's own, the cloth the app is laid
// with, and how the transcript
// shows tool calls.
export default function AppearanceScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const project = projectForRoute(useWorkspace().projects, projectId);
  const theme = THEMES[useTheme()].label;
  const [preference] = useAppearancePreference();
  return (
    <SettingsPage
      hero={
        <Hero
          title={theme}
          subtitle={
            preference === "system" ? "Follows your phone." : `Always ${preference}.`
          }
          beside={project ? <ProjectPhones projectId={project.id} /> : <Phones />}
        />
      }
    >
      <SchemeControl />
      <ThemeList />
      {project ? (
        <>
          <SectionHeading>{`Behind new sessions in ${project.name}`}</SectionHeading>
          <BackgroundSection projectId={project.id} />
        </>
      ) : null}
      <TranscriptSection />
    </SettingsPage>
  );
}

/** The phones with the open project's photo on them. */
function ProjectPhones({ projectId }: { projectId: string }) {
  return <Phones background={useEmptyBackground(projectId).background} />;
}

const SCHEMES = [
  { value: "system", label: "System", icon: "appearance" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
] as const satisfies { value: AppearancePreference; label: string; icon: IconName }[];

/** Light, dark or the phone's own. */
function SchemeControl() {
  const [preference, setPreference] = useAppearancePreference();
  return (
    <KeySwitch
      label="Color scheme"
      options={SCHEMES}
      value={preference}
      onChange={setPreference}
    />
  );
}

const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

function ThemeList() {
  const colors = useColors();
  const styles = useStyles();
  const theme = useTheme();
  // The tapped swatch is ringed at once; the app redraws in its theme a frame
  // later, so the tap answers before that work starts.
  const [tapped, setTapped] = useState<ThemeName | null>(null);
  const shown = tapped ?? theme;
  const pick = (name: ThemeName) => {
    if (name === shown) return;
    void Haptics.selectionAsync();
    setTapped(name);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setTheme(name);
        setTapped(null);
      }),
    );
  };
  return (
    <>
      <SectionHeading>Cloth</SectionHeading>
      <Tray style={styles.cloths}>
        <View style={[styles.rail, { backgroundColor: colors.faint }]} />
        {THEME_NAMES.map((name, index) => {
          const on = name === shown;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityLabel={THEMES[name].label}
              accessibilityState={{ checked: on, selected: on }}
              onPress={() => pick(name)}
              style={({ pressed }) => [styles.cloth, pressed && styles.pressed]}
            >
              <View style={styles.hang}>
                <Hanging name={name} on={on} index={index} height={62} drop={34} />
              </View>
              <Text style={[styles.clothLabel, on && styles.clothLabelOn]} numberOfLines={1}>
                {THEMES[name].label}
              </Text>
            </Pressable>
          );
        })}
      </Tray>
    </>
  );
}

/** Tool calls folded to their phase's label until tapped, on by default. */
function TranscriptSection() {
  const [collapsed, setCollapsed] = useCollapsedToolCalls();
  return (
    <>
      <SectionHeading>Transcript</SectionHeading>
      <Tray>
        <ToolCallsPreview collapsed={collapsed} />
        <SettingsRow
          icon="wrench"
          label="Collapse tool calls"
          detail="Tap a step to see what it did."
          onPress={() => setCollapsed(!collapsed)}
          accessory={
            <Toggle label="Collapse tool calls" value={collapsed} onChange={setCollapsed} />
          }
        />
      </Tray>
    </>
  );
}

const STEPS: { icon: IconName; text: string }[] = [
  { icon: "file", text: "Read forecast.ts" },
  { icon: "edit", text: "Edited forecast.ts" },
  { icon: "terminal", text: "Ran npm test" },
];

/** A turn's work, as the transcript would show it. */
function ToolCallsPreview({ collapsed }: { collapsed: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Animated.View
      layout={LinearTransition.duration(260)}
      style={styles.work}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.phase}>
        <Icon name={collapsed ? "chevronRight" : "chevronDown"} size={14} color={colors.muted} />
        <Text style={styles.phaseLabel}>Fixing the forecast</Text>
        <Text style={styles.stepText}>3 steps</Text>
      </View>
      {collapsed
        ? null
        : STEPS.map((step, index) => (
            <Animated.View
              key={step.text}
              entering={FadeInDown.delay(index * 60).duration(240)}
              exiting={FadeOut.duration(110)}
              style={styles.step}
            >
              <Icon name={step.icon} size={14} color={colors.faint} />
              <Text style={styles.stepText}>{step.text}</Text>
            </Animated.View>
          ))}
    </Animated.View>
  );
}

/** The project's empty-session background: the photo as the session shows
 *  it, picked, changed or removed here, and how strongly it shows. */
function BackgroundSection({ projectId }: { projectId: string }) {
  const colors = useColors();
  const styles = useStyles();
  const controls = useEmptyBackground(projectId);
  const { settings, background, busy } = controls;
  return (
    <Tray>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={settings.image ? "Change photo" : "Choose photo"}
        onPress={() => void controls.pickImage()}
        style={[styles.preview, { backgroundColor: colors.background }]}
      >
        {background ? (
          <Image
            source={background.source}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, { opacity: background.opacity }]}
          />
        ) : null}
        {busy ? (
          <ActivityIndicator color={colors.muted} />
        ) : settings.image ? null : (
          <View style={styles.previewEmpty}>
            <Icon name="image" size={26} color={colors.muted} />
            <Text style={styles.previewHint}>Choose a photo</Text>
          </View>
        )}
      </Pressable>

      <View style={styles.backgroundRows}>
        {settings.image ? (
          <>
            <View style={styles.visibility}>
              <Host style={styles.slider}>
                <Slider
                  value={settings.opacity}
                  min={OPACITY_RANGE.min}
                  max={OPACITY_RANGE.max}
                  step={0.01}
                  onValueChange={controls.setOpacity}
                  modifiers={[
                    tint(colors.sea),
                    accessibilityLabel("Background visibility"),
                  ]}
                />
              </Host>
            </View>
          </>
        ) : null}
        <SettingsRow
          icon="image"
          label={settings.image ? "Change photo" : "Choose photo"}
          onPress={() => void controls.pickImage()}
        />
        {settings.image ? (
          <>
            <SettingsRow
              icon="trash"
              label="Remove photo"
              showChevron={false}
              destructive
              onPress={controls.removeImage}
            />
          </>
        ) : null}
      </View>
    </Tray>
  );
}

const useStyles = themedStyles((colors) => ({
  pressed: {
    opacity: 0.7,
  },
  preview: {
    height: 220,
    borderRadius: 15,
    borderCurve: "continuous",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.stroke,
  },
  previewEmpty: {
    alignItems: "center",
    gap: 8,
  },
  previewHint: {
    color: colors.muted,
    fontSize: 15,
  },
  backgroundRows: {
    marginTop: 2,
    gap: 2,
  },
  cloths: {
    flexDirection: "row",
    gap: 0,
    paddingTop: 16,
    paddingBottom: 12,
    paddingHorizontal: 10,
  },
  rail: {
    position: "absolute",
    left: 14,
    right: 14,
    top: 18,
    height: 4,
    borderRadius: 2,
  },
  cloth: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  hang: {
    flexDirection: "row",
    height: 152,
    width: "80%",
  },
  work: {
    gap: 9,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    marginBottom: 2,
    borderRadius: 15,
    borderCurve: "continuous",
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  phase: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  phaseLabel: {
    color: colors.content,
    fontSize: 14,
    fontWeight: "500",
  },
  step: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 6,
    paddingLeft: 15,
    borderLeftWidth: 1.5,
    borderLeftColor: colors.rail,
  },
  stepText: {
    color: colors.muted,
    fontSize: 13,
  },
  clothLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "500",
  },
  clothLabelOn: {
    color: colors.content,
  },
  visibility: {
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  slider: {
    height: 44,
  },
}));
