import * as Haptics from "expo-haptics";
import {
  use,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MonoMascot } from "@/features/mascots/PixelMascot";
import { ProjectMascot } from "@/features/mascots/ProjectMascot";
import { Crowd } from "@/features/settings/SettingsArt";
import { Hero } from "@/features/settings/SettingsHero";
import type { Project } from "@/features/workspace/types";
import { GradualBlur } from "@/ui/GradualBlur";
import { Icon } from "@/ui/Icon";
import { LiquidView } from "@/ui/LiquidView";
import { ClothHeader, FRINGE_REACH } from "@/ui/Cloth";
import { Key, LitRow, SectionHeading, Tray } from "@/ui/Tray";
import { blend, OnSurface, themedStyles, useColors } from "@/ui/theme";
import { useConnection } from "./ConnectionProvider";
import { connectionStyleSheet } from "./ConnectScreen";
import { MONOS_ENABLED, type MobileSelection } from "./selection";

/** Room the blur takes past the edge it covers. */
const FADE = 24;
/** The cloth the first run's title is on, below the status bar. */
const CLOTH = 182;

/**
 * The projects and monos the phone shows, picked as cards; only projects
 * while monos are off (see MONOS_ENABLED). First run shows it
 * on its own; Settings shows it `editing`, in its sheet under a native header,
 * which the page scrolls under through iOS's automatic insets.
 */
export function WorkspacePicker({
  editing = false,
  headerHeight = 0,
  onDone,
}: {
  editing?: boolean;
  headerHeight?: number;
  onDone?: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const connection = useConnection();
  const insets = useSafeAreaInsets();
  const androidHeader = editing && Platform.OS === "android";
  const [draft, setDraft] = useState<MobileSelection>(
    () => connection.selection ?? { projectIds: [], monoIds: [] },
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [footer, setFooter] = useState(120);
  const background = editing ? colors.sheet : colors.background;
  const monos = MONOS_ENABLED ? connection.catalog.monos : [];
  const projects = connection.catalog.projects.filter(
    (project) => project.kind !== "chats",
  );
  const toggle = (field: keyof MobileSelection, id: string) => {
    void Haptics.selectionAsync();
    setDraft((previous) => ({
      ...previous,
      [field]: previous[field].includes(id)
        ? previous[field].filter((value) => value !== id)
        : [...previous[field], id],
    }));
  };
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await connection.select(draft);
      onDone?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };
  const count =
    draft.projectIds.filter((id) =>
      projects.some((project) => project.id === id),
    ).length +
    draft.monoIds.filter((id) => monos.some((mono) => mono.id === id)).length;
  const disabled = saving || (!editing && !connection.connected);
  const empty = !projects.length && !monos.length;
  const content = (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior={
          editing && !androidHeader ? "automatic" : "never"
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: editing
            ? androidHeader
              ? headerHeight
              : 0
            : insets.top + CLOTH + FRINGE_REACH + 16,
          paddingBottom: footer + 16,
          paddingHorizontal: 16,
        }}
      >
        {editing ? (
          <Hero
            title={count ? `${count} ${count === 1 ? "project" : "projects"}` : "Nothing yet"}
            subtitle={count ? "On this phone." : "Pick what you want on this phone."}
          >
            <View style={styles.crowd}>
              <Crowd
                projects={projects.filter((project) => draft.projectIds.includes(project.id))}
                color={colors.onSea}
                size={46}
                limit={5}
              />
            </View>
          </Hero>
        ) : null}
        {monos.length ? (
          <Section title="Monos" editing={editing}>
            {monos.map((mono) => (
              <PickCard
                key={mono.id}
                editing={editing}
                label={mono.name}
                selected={draft.monoIds.includes(mono.id)}
                onPress={() => toggle("monoIds", mono.id)}
                icon={
                  <MonoMascot
                    name={mono.mascot}
                    color={mono.color}
                    status={mono.status}
                    size={24}
                  />
                }
              />
            ))}
          </Section>
        ) : null}
        {projects.length ? (
          <Section title="Projects" editing={editing}>
            {projects.map((project) => (
              <PickCard
                key={project.id}
                editing={editing}
                label={project.name}
                selected={draft.projectIds.includes(project.id)}
                onPress={() => toggle("projectIds", project.id)}
                icon={
                  <PickMascot project={project} />
                }
              />
            ))}
          </Section>
        ) : null}
        {empty ? (
          connection.connected ? (
            <Text style={styles.empty}>
              Open a project or create a mono on your desktop, then refresh.
            </Text>
          ) : (
            <ActivityIndicator color={colors.content} style={styles.loading} />
          )
        ) : null}
      </ScrollView>

      {editing ? null : (
        <>
          <ClothHeader height={insets.top + CLOTH} />
          <View pointerEvents="none" style={[styles.head, { paddingTop: insets.top + 16 }]}>
            <Text style={styles.title}>Your mobile{"\n"}workspace</Text>
            <Text style={styles.subtitle}>
              Pick the {MONOS_ENABLED ? "projects and monos" : "projects"} you want here.{" "}
              You can change this anytime in Settings.
            </Text>
          </View>
        </>
      )}
      <GradualBlur edge="bottom" height={footer} color={background} />

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}
        onLayout={(event) => setFooter(event.nativeEvent.layout.height + FADE)}
      >
        {error || connection.error ? (
          <Text style={styles.error}>{error || connection.error}</Text>
        ) : null}
        <LiquidView
          onPress={() => void save()}
          disabled={disabled}
          accessibilityLabel="Save"
          tintColor={colors.sea}
          style={{ opacity: disabled ? 0.5 : 1 }}
          innerStyle={styles.save}
        >
          {saving ? (
            <ActivityIndicator color={colors.onSea} />
          ) : (
            <Text style={styles.saveLabel}>
              {editing
                ? "Save"
                : count
                  ? "Continue with " +
                    count +
                    (count === 1 ? " item" : " items")
                  : "Choose later"}
            </Text>
          )}
        </LiquidView>
        {!connection.connected || !count ? (
          <Pressable hitSlop={8} onPress={() => void connection.refresh()}>
            <Text style={styles.link}>Refresh desktop</Text>
          </Pressable>
        ) : null}
        {editing ? null : (
          <Pressable hitSlop={8} onPress={() => void connection.disconnect()}>
            <Text style={styles.link}>Connect another desktop</Text>
          </Pressable>
        )}
      </View>
    </>
  );
  // Keep the ScrollView at the screen root, like SettingsPage. UIKit then
  // tracks it for transparent navigation and the custom fading header blur.
  return editing ? (
    content
  ) : (
    <View style={[styles.screen, { backgroundColor: background }]}>
      {content}
    </View>
  );
}

/**
 * A labelled stack of cards; in Settings, a card of rows with dividers
 * between them, as its other pages group theirs.
 */
function Section({
  title,
  editing,
  children,
}: {
  title: string;
  editing: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  if (!editing)
    return (
      <View style={styles.section}>
        <SectionHeading first>{title}</SectionHeading>
        <Tray>{children}</Tray>
      </View>
    );
  return (
    <>
      {MONOS_ENABLED ? <SectionHeading first>{title}</SectionHeading> : null}
      <Tray style={styles.group}>{children}</Tray>
    </>
  );
}

/** Drawn in the row, so it is cut out of the cloth when the row is lit. */
function PickMascot({ project }: { project: Project }) {
  const colors = useColors();
  const lit = use(OnSurface) === "sea";
  return (
    <ProjectMascot
      project={project.path}
      name={project.mascot}
      color={lit ? colors.content : project.color}
      size={18}
    />
  );
}

function PickCard({
  label,
  icon,
  selected,
  editing,
  onPress,
}: {
  label: string;
  icon: ReactElement;
  selected: boolean;
  editing: boolean;
  onPress: () => void;
}) {
  if (editing)
    return (
      <LitRow lit={false} label={label} role="checkbox" checked={selected} onPress={onPress}>
        <Key icon={icon} />
        <PickLabel label={label} selected={selected} />
      </LitRow>
    );
  return (
    <LitRow lit={selected} label={label} role="checkbox" onPress={onPress}>
      <PickBody label={label} icon={icon} selected={selected} />
    </LitRow>
  );
}

/** In Settings, a name and whether it is on the phone. */
function PickLabel({ label, selected }: { label: string; selected: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <>
      <Text style={[styles.cardLabel, !selected && { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.check, selected && styles.checked]}>
        {selected ? (
          <Animated.View entering={ZoomIn.springify().damping(14)}>
            <Icon name="check" size={16} color={colors.onSea} strokeWidth={2.4} />
          </Animated.View>
        ) : null}
      </View>
    </>
  );
}

function PickBody({
  label,
  icon,
  selected,
}: {
  label: string;
  icon: ReactElement;
  selected: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <>
      <Key icon={icon} />
      <Text style={styles.cardLabel} numberOfLines={1}>
        {label}
      </Text>
      {selected ? <Icon name="check" size={18} color={colors.content} /> : null}
    </>
  );
}

const useStyles = themedStyles((colors) => {
  const connectionStyles = connectionStyleSheet(colors);
  return {
    screen: {
      flex: 1,
    },
    head: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 400,
      paddingHorizontal: 24,
    },
    title: {
      color: colors.onSea,
      fontSize: 40,
      lineHeight: 42,
      fontWeight: "600",
      letterSpacing: -1.6,
    },
    subtitle: {
      color: blend(colors.sea, colors.onSea, 0.84),
      fontSize: 15,
      lineHeight: 21,
      marginTop: 12,
    },
    crowd: {
      paddingHorizontal: 26,
      paddingTop: 34,
      paddingBottom: 22,
    },
    check: {
      width: 26,
      height: 26,
      marginRight: 4,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 13,
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: colors.faint,
    },
    checked: {
      borderWidth: 0,
      backgroundColor: colors.sea,
    },
    group: {
      marginBottom: 24,
    },
    section: {
      marginBottom: 28,
    },
    cardLabel: {
      flex: 1,
      color: colors.content,
      fontSize: 16,
      fontWeight: "500",
    },
    empty: {
      ...connectionStyles.subtitle,
      textAlign: "center",
    },
    loading: {
      marginTop: 24,
    },
    footer: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 20,
    },
    error: {
      ...connectionStyles.error,
      textAlign: "center",
    },
    save: {
      height: 52,
      minWidth: 200,
      paddingHorizontal: 32,
      justifyContent: "center",
    },
    saveLabel: {
      color: colors.onSea,
      fontSize: 17,
      fontWeight: "600",
    },
    link: {
      ...connectionStyles.secondary,
      padding: 10,
    },
  };
});
