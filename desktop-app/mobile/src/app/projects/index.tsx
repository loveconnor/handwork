import { router, Stack, useLocalSearchParams } from "expo-router";
import { use, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { MONO } from "@/features/changes/diffTheme";
import { ProjectMascot } from "@/features/mascots/ProjectMascot";
import { TerminalSpinner } from "@/features/sessions/TerminalSpinner";
import { Hero } from "@/features/settings/SettingsHero";
import { SettingsPage } from "@/features/settings/SettingsUI";
import { relativeTime } from "@/features/workspace/relativeTime";
import type { Project, SessionSummary } from "@/features/workspace/types";
import { pickProject } from "@/features/workspace/projectPick";
import { projectForRoute } from "@/features/workspace/routing";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { Icon } from "@/ui/Icon";
import { LitRow, SectionHeading, Tray } from "@/ui/Tray";
import { OnSurface, themedStyles, useColors, withAlpha } from "@/ui/theme";

/** Frames the picked row's spinner is drawn for before the switch takes JS. */
const SPINNER_FRAMES = 2;

// The project switch, from the header's menu button: every project, the one
// open checked, narrowed by the search in the header. Picking spins on the
// row while the screen under it switches, then closes.
export default function ProjectsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { current } = useLocalSearchParams<{ current?: string }>();
  const { projects, sessions } = useWorkspace();
  const selected = projectForRoute(projects, current);
  const [switching, setSwitching] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? projects.filter((project) => project.name.toLowerCase().includes(needle))
    : projects;
  const chats = shown.filter((project) => project.kind === "chats");
  const others = shown.filter((project) => project.kind !== "chats");
  const places = projects.filter((project) => project.kind !== "chats");
  const working = places.filter((project) => project.busy).length;
  // Each place's newest session, for when it was last worked in.
  const latest = new Map<string, SessionSummary>();
  for (const session of sessions) {
    const seen = latest.get(session.projectId);
    if (!seen || session.updatedAt > seen.updatedAt) latest.set(session.projectId, session);
  }
  const row = (project: Project) => (
    <ProjectRow
      key={project.id}
      project={project}
      lit={project.id === (switching ?? selected?.id)}
      switching={switching === project.id}
      last={latest.get(project.id)}
      onPress={() => pick(project.id)}
    />
  );
  const pick = (id: string) => {
    if (switching) return;
    if (id === selected?.id) return router.back();
    setSwitching(id);
    afterFrames(SPINNER_FRAMES, () => {
      // A project screen switches itself under the sheet; any other is
      // replaced by the project's once the sheet is gone.
      if (!pickProject(id)) {
        router.back();
        return router.replace({
          pathname: "/project/[projectId]",
          params: { projectId: id },
        });
      }
      // Closed once the switched screen has been drawn under the sheet.
      afterFrames(2, () => router.back());
    });
  };
  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: "Search chats and projects",
            hideWhenScrolling: false,
            autoCapitalize: "none",
            onChangeText: (event) => setQuery(event.nativeEvent.text),
          },
        }}
      />
      <SettingsPage
        hero={
          needle ? null : (
            <Hero title="Where to?" subtitle={summary(places, working)}>
              <View style={styles.crowd}>
                {places.slice(0, 5).map((project) => (
                  <ProjectMascot
                    key={project.id}
                    project={project.path}
                    name={project.mascot}
                    color={colors.onSea}
                    size={42}
                  />
                ))}
              </View>
            </Hero>
          )
        }
      >
        {chats.length ? (
          <Tray>
            {chats.map((project) => row(project))}
          </Tray>
        ) : null}
        {others.length ? (
          <>
            <SectionHeading first={!chats.length}>Projects</SectionHeading>
            <Tray>{others.map((project) => row(project))}</Tray>
          </>
        ) : null}
        {needle && !shown.length ? (
          <View style={styles.none}>
            <Icon name="search" size={22} color={colors.faint} />
            <Text style={styles.empty}>Nothing called “{query.trim()}”.</Text>
          </View>
        ) : null}
      </SettingsPage>
    </>
  );
}

function summary(places: Project[], working: number) {
  const count = `${places.length} ${places.length === 1 ? "project" : "projects"}`;
  return working ? `${count}, ${working} working now.` : `${count} and your chats.`;
}

/**
 * A place to work: its mascot on a patch of its own colour, its name, and
 * under it the branch it is on and when it was last worked in, or that it is
 * working now. Uncommitted changes show on the right.
 */
function ProjectRow({
  project,
  lit,
  switching,
  last,
  onPress,
}: {
  project: Project;
  lit: boolean;
  switching: boolean;
  last?: SessionSummary;
  onPress: () => void;
}) {
  return (
    <LitRow lit={lit} label={project.name} onPress={onPress}>
      <ProjectBody project={project} switching={switching} last={last} />
    </LitRow>
  );
}

/** Drawn in the row, so it takes the lit one's colours. */
function ProjectBody({
  project,
  switching,
  last,
}: {
  project: Project;
  switching: boolean;
  last?: SessionSummary;
}) {
  const colors = useColors();
  const styles = useStyles();
  const lit = use(OnSurface) === "sea";
  const chats = project.kind === "chats";
  const tint = chats ? colors.accent : project.color;
  const changed = project.additions + project.deletions > 0;
  const when = last ? relativeTime(last.updatedAt) : null;
  return (
    <>
      <View
        style={[
          styles.patch,
          {
            backgroundColor: lit ? withAlpha(colors.content, 0.16) : withAlpha(tint, 0.14),
            borderColor: lit ? withAlpha(colors.content, 0.22) : withAlpha(tint, 0.3),
          },
        ]}
      >
        {chats ? (
          <Icon name="chat" size={22} color={lit ? colors.content : tint} />
        ) : (
          <ProjectMascot
            project={project.path}
            name={project.mascot}
            color={lit ? colors.content : project.color}
            size={24}
          />
        )}
      </View>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {project.name}
        </Text>
        <View style={styles.meta}>
          {project.busy ? (
            <>
              <TerminalSpinner style={[styles.spin, { color: lit ? colors.content : colors.accent }]} />
              <Text style={[styles.detail, styles.working, lit && { color: colors.content }]}>Working</Text>
            </>
          ) : chats ? (
            <Text style={styles.detail} numberOfLines={1}>
              {when ? `Without a project · ${when}` : "Without a project"}
            </Text>
          ) : (
            <>
              {project.branch ? <Icon name="branch" size={11} color={colors.muted} /> : null}
              <Text style={[styles.detail, project.branch ? styles.mono : null]} numberOfLines={1}>
                {project.branch || "No branch"}
              </Text>
              {when ? <Text style={styles.detail}>· {when}</Text> : null}
            </>
          )}
        </View>
      </View>
      {switching ? (
        <ActivityIndicator size="small" color={colors.content} />
      ) : changed ? (
        <View style={styles.diff}>
          <Text style={[styles.count, { color: lit ? colors.content : colors.additions }]}>
            +{project.additions}
          </Text>
          <Text style={[styles.count, { color: lit ? colors.content : colors.deletions }]}>
            −{project.deletions}
          </Text>
        </View>
      ) : lit ? (
        <Icon name="check" size={18} color={colors.content} />
      ) : null}
    </>
  );
}

function afterFrames(frames: number, then: () => void) {
  requestAnimationFrame(() =>
    frames <= 1 ? then() : afterFrames(frames - 1, then),
  );
}

const useStyles = themedStyles((colors) => ({
  crowd: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 24,
    paddingBottom: 18,
  },
  patch: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    borderCurve: "continuous",
    borderWidth: 1,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  name: {
    color: colors.content,
    fontSize: 17,
    fontWeight: "500",
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  detail: {
    flexShrink: 1,
    color: colors.muted,
    fontSize: 13,
  },
  mono: {
    fontFamily: MONO,
    fontSize: 12,
  },
  working: {
    color: colors.accent,
    fontWeight: "500",
  },
  spin: {
    fontSize: 12,
    lineHeight: 15,
  },
  diff: {
    flexDirection: "row",
    gap: 6,
  },
  count: {
    fontFamily: MONO,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  none: {
    alignItems: "center",
    gap: 10,
    marginTop: 40,
  },
  empty: {
    color: colors.muted,
    fontSize: 15,
    textAlign: "center",
  },
}));
