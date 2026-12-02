import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, Text, View } from "react-native";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { MONO } from "@/features/changes/diffTheme";
import { FileSearchBar, SEARCH_BAR } from "@/features/files/FileSearchBar";
import type { Harness, SessionSummary, Worktree } from "@/features/workspace/types";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { GradualBlur } from "@/ui/GradualBlur";
import { themedStyles, useColors } from "@/ui/theme";

import { SessionCard } from "./SessionCard";
import {
  filterSessions,
  NO_FILTER,
  SessionFilterMenu,
  type SessionFilter,
} from "./SessionFilterMenu";
import { useSessionLayout } from "./SessionScreen";
import { SpinnersPaused } from "./TerminalSpinner";
import { ARRIVE_MS, useArrivals } from "./useArrivals";
import { REMOVE_MS, useSessionActions } from "./useSessionActions";
import { useSessionPages, visibleSessions } from "./useSessionPages";

/**
 * A project's sessions, newest first and paged in as the list scrolls. Each
 * swipes left to rename or delete, as on the desktop sidebar. Searched and
 * filtered from the bar where the composer rests on the chat page, and
 * narrowed to `worktree` when the header's menu picks one, as the desktop's
 * sidebar is. `active` while the page is in view: it reads the list then, and
 * its spinners only run then.
 */
export function SessionsPage({
  projectId,
  active,
  worktree,
  onOpen,
}: {
  projectId: string;
  active: boolean;
  worktree?: Worktree;
  onOpen: (session: SessionSummary) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const { sessions, edited, rememberSession } = useWorkspace();
  const { pageTop, dockBottom } = useSessionLayout();
  // Room for the search bar where the composer rests, and the blur under it.
  const bottom = dockBottom + SEARCH_BAR + 16;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SessionFilter>(NO_FILTER);
  const needle = query.trim().toLowerCase();
  const recent = sessions.filter((session) => session.projectId === projectId);
  const pages = useSessionPages(projectId, needle, active);
  const listed = visibleSessions(pages, recent, needle, edited).filter((session) =>
    inWorktree(session, worktree),
  );
  const visible = filterSessions(listed, filter);
  const scope = JSON.stringify([projectId, needle, filter, worktree?.path, !!pages]);
  const arrivals = useArrivals(visible, scope, active);
  // The agents to filter by: those in the list, in the order first seen.
  const harnesses = [...new Set<Harness>(listed.map((session) => session.harness))];
  if (filter.harness && !harnesses.includes(filter.harness)) harnesses.push(filter.harness);
  const narrowed = !!needle || filter !== NO_FILTER || !!worktree;

  // What counts as today, read again each time the page comes into view.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const read = setTimeout(() => setNow(Date.now()));
    return () => clearTimeout(read);
  }, [active]);

  const actions = useSessionActions(() => {});
  const { closeOpenRow } = actions;
  useEffect(() => {
    if (!active) closeOpenRow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // The rows' handlers keep their identity, reaching the latest render's
  // through a ref, so a row only re-renders when its own session changes.
  const latest = useRef({ onOpen, rememberSession, actions });
  useLayoutEffect(() => {
    latest.current = { onOpen, rememberSession, actions };
  });
  const handlers = useMemo<RowHandlers>(
    () => ({
      open: (session) => {
        latest.current.rememberSession(session);
        latest.current.onOpen(session);
      },
      showActions: (session) => latest.current.actions.showActions(session),
      rename: (session) => latest.current.actions.rename(session),
      remove: (session) => latest.current.actions.remove(session),
      swipeOpened: (row) => latest.current.actions.swipeOpened(row),
    }),
    [],
  );
  const removingId = actions.removing?.id;
  const { arriving, moving } = arrivals;
  // The day each run of sessions was last worked in, over its first.
  const headings = useMemo(() => {
    const firsts = new Map<string, string>();
    let last: string | null = null;
    for (const session of arrivals.sessions) {
      const day = session.busy ? "Working now" : dayOf(session.updatedAt, now);
      if (day !== last) firsts.set(session.id, day);
      last = day;
    }
    return firsts;
  }, [arrivals.sessions, now]);
  const renderItem = useCallback(
    ({ item }: { item: SessionSummary }) => (
      <SessionRow
        session={item}
        removing={removingId === item.id}
        arriving={arriving.has(item.id)}
        heading={headings.get(item.id)}
        handlers={handlers}
      />
    ),
    [removingId, arriving, handlers, headings],
  );

  return (
    <SpinnersPaused value={!active}>
      <View style={styles.page}>
        <Animated.FlatList
          itemLayoutAnimation={
            actions.removing
              ? LinearTransition.duration(REMOVE_MS)
              : moving
                ? LinearTransition.duration(ARRIVE_MS)
                : undefined
          }
          data={arrivals.sessions}
          // Re-renders the rows when they start or stop moving, so each takes up the transition.
          extraData={moving}
          keyExtractor={(session) => session.id}
          renderItem={renderItem}
          ListEmptyComponent={
            pages ? (
              <Text style={styles.empty}>
                {narrowed ? "No matching sessions." : "No sessions yet."}
              </Text>
            ) : null
          }
          ListFooterComponent={
            pages?.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.muted} />
            ) : visible.length && !pages?.hasMore ? (
              <Selvage count={visible.length} />
            ) : null
          }
          onScrollBeginDrag={closeOpenRow}
          onEndReached={pages?.loadMore}
          onEndReachedThreshold={0.5}
          initialNumToRender={12}
          windowSize={7}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.list, { paddingTop: pageTop, paddingBottom: bottom }]}
          scrollIndicatorInsets={{ top: pageTop, bottom }}
          showsVerticalScrollIndicator={false}
        />
        <GradualBlur edge="bottom" height={bottom} color={colors.background} />
        <FileSearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search sessions"
          accessory={
            <SessionFilterMenu value={filter} onChange={setFilter} harnesses={harnesses} />
          }
        />
      </View>
    </SpinnersPaused>
  );
}

const DAY = 24 * 60 * 60 * 1000;

/** Which run of days a time falls in, as the list is headed. */
function dayOf(time: number, now: number) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  if (time >= today) return "Today";
  if (time >= today - DAY) return "Yesterday";
  if (time >= today - 6 * DAY) return "This week";
  if (time >= today - 29 * DAY) return "This month";
  return "Earlier";
}

/** The list's finished edge: a woven selvage, and how many it holds. */
function Selvage({ count }: { count: number }) {
  const styles = useStyles();
  return (
    <View style={styles.selvage} accessibilityLabel={`${count} ${count === 1 ? "session" : "sessions"}`}>
      <Stitching />
      <Text style={styles.total}>
        {count} {count === 1 ? "session" : "sessions"}
      </Text>
      <Stitching />
    </View>
  );
}

function Stitching() {
  const styles = useStyles();
  return (
    <View style={styles.stitching}>
      {Array.from({ length: 6 }, (_, index) => (
        <View key={index} style={[styles.stitch, index % 2 ? styles.across : null, { opacity: 0.35 + index * 0.1 }]} />
      ))}
    </View>
  );
}

/**
 * Whether a session works in `worktree`; any does without one. An older
 * desktop doesn't say where a session works, so it goes by the branch, which
 * only one working copy can have checked out.
 */
function inWorktree(session: SessionSummary, worktree: Worktree | undefined) {
  if (!worktree) return true;
  if (session.worktreePath) return samePath(session.worktreePath, worktree.path);
  return session.branch === worktree.name;
}

function samePath(a: string, b: string) {
  return a.replace(/\/+$/, "") === b.replace(/\/+$/, "");
}

type RowHandlers = {
  open: (session: SessionSummary) => void;
  showActions: (session: SessionSummary) => void;
  rename: (session: SessionSummary) => void;
  remove: (session: SessionSummary) => void;
  swipeOpened: (row: SwipeableMethods) => void;
};

/** A session in the list, re-rendered only when it changes. */
const SessionRow = memo(function SessionRow({
  session,
  removing,
  arriving,
  heading,
  handlers,
}: {
  session: SessionSummary;
  removing: boolean;
  arriving: boolean;
  /** Over the first of a day's sessions. */
  heading?: string;
  handlers: RowHandlers;
}) {
  const styles = useStyles();
  const card = (
    <SessionCard
      session={session}
      detailed
      onPress={() => handlers.open(session)}
      onLongPress={() => handlers.showActions(session)}
      onRename={() => handlers.rename(session)}
      onDelete={() => handlers.remove(session)}
      onSwipeOpen={handlers.swipeOpened}
      entering={arriving ? FadeIn.duration(ARRIVE_MS).delay(ARRIVE_MS * 0.3) : undefined}
      exiting={removing ? FadeOut.duration(REMOVE_MS * 0.6) : undefined}
    />
  );
  if (!heading) return card;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.day}>
        {heading}
      </Text>
      {card}
    </View>
  );
});

const useStyles = themedStyles((colors) => ({
  page: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 14,
  },
  day: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.2,
    marginTop: 14,
    marginBottom: 8,
    marginHorizontal: 6,
  },
  selvage: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 22,
  },
  stitching: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  stitch: {
    width: 6,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.faint,
  },
  across: {
    width: 2,
    height: 6,
  },
  total: {
    color: colors.faint,
    fontSize: 12,
    fontFamily: MONO,
  },
  empty: {
    paddingHorizontal: 14,
    paddingTop: 4,
    color: colors.muted,
    fontSize: 15,
  },
  more: {
    paddingVertical: 16,
  },
}));
