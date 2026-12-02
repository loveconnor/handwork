import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Image, Linking, Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useConnection } from "@/features/connection/ConnectionProvider";
import { isDemo } from "@/features/connection/nativeLink";
import { MONOS_ENABLED } from "@/features/connection/selection";
import { useNotificationsBlocked } from "@/features/notifications/SessionNotifications";
import { useAppearancePreference } from "@/features/settings/appearance";
import { accessMode, accessReach } from "@/features/models/access";
import {
  useDefaultModel,
  useDefaultRuntimeMode,
} from "@/features/settings/defaultModel";
import {
  NOTIFICATION_CATEGORIES,
  useNotificationPreferences,
  type NotificationCategory,
} from "@/features/settings/notifications";
import { useOpenSessionAfterStarting } from "@/features/settings/newSessions";
import { Crowd, Patch, Rail, Reach, Tether } from "@/features/settings/SettingsArt";
import { Hero } from "@/features/settings/SettingsHero";
import { SettingsPage, SettingsRow, SettingsTile } from "@/features/settings/SettingsUI";
import { projectForRoute } from "@/features/workspace/routing";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { HANDWORK_MARK } from "@/ui/brand";
import { Icon, type IconName } from "@/ui/Icon";
import { SectionHeading, Toggle, Tray } from "@/ui/Tray";
import { themedStyles, THEMES, useColors, useTheme, withAlpha } from "@/ui/theme";

const CATEGORIES: Record<NotificationCategory, { icon: IconName; detail: string }> = {
  agentInput: { icon: "notifications", detail: "When an agent is waiting on you." },
  agentFinished: { icon: "check", detail: "When a session is done." },
};

export default function SettingsScreen() {
  const colors = useColors();
  const styles = useStyles();
  // The project open under settings, whose chat background it sets.
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const { projects } = useWorkspace();
  const project = projectForRoute(projects, projectId);
  const [appearance] = useAppearancePreference();
  const themeName = useTheme();
  const theme = THEMES[themeName].label;
  const defaultModel = useDefaultModel();
  const defaultAccess = useDefaultRuntimeMode();
  const notifications = useNotificationPreferences();
  const [openAfterStarting, setOpenAfterStarting] = useOpenSessionAfterStarting();
  const blocked = useNotificationsBlocked();
  // Both pages act on the project open under settings.
  const params = project ? { projectId: project.id } : {};
  const connection = useConnection();
  const selected = connection.selection;
  const demo = isDemo(connection.pairing);
  const disconnect = () =>
    Alert.alert(
      demo ? "Leave the demo?" : "Disconnect desktop?",
      demo
        ? "You can then pair with Handwork on your desktop."
        : "You can pair again by scanning a new code. Your workspace choices will be remembered.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: demo ? "Leave" : "Disconnect",
          style: "destructive",
          onPress: () => {
            void connection
              .disconnect()
              .then(() => router.replace("/"))
              .catch((reason) =>
                Alert.alert("Could not disconnect", String(reason)),
              );
          },
        },
      ],
    );
  const shownProjects = projects.filter((entry) => entry.kind !== "chats");
  const count =
    (selected?.projectIds.length ?? 0) +
    (MONOS_ENABLED ? (selected?.monoIds.length ?? 0) : 0);
  // What new sessions here are given, whoever set it.
  const access = accessMode(
    defaultAccess ?? (project ?? shownProjects[0])?.defaultRuntimeMode,
  );
  return (
    <SettingsPage
      hero={
        <Hero
          title={connection.pairing?.desktop.name ?? "Settings"}
          subtitle={
            demo
              ? "A sample workspace on this phone. Nothing here runs on a computer."
              : connection.connected
                ? "Connected to this phone."
                : "Can’t be reached. Your saved workspace stays here."
          }
          foot={demo ? null : <Reconnect connected={connection.connected} onPress={connection.refresh} />}
        >
          <Tether connected={connection.connected} />
        </Hero>
      }
    >
      <View style={styles.tiles}>
        <SettingsTile
          label="Appearance"
          value={appearance === "system" ? theme : `${theme}, ${appearance}`}
          onPress={() => router.push({ pathname: "/settings/appearance", params })}
        >
          <Rail chosen={themeName} />
        </SettingsTile>
        <SettingsTile
          label="Providers"
          value={defaultModel?.name ?? "Desktop default"}
          onPress={() => router.push({ pathname: "/settings/providers", params })}
        >
          <View style={styles.patch}>
            <Patch harness={defaultModel?.pick.harness ?? null} size={68} tilt={-5} />
          </View>
        </SettingsTile>
        <SettingsTile
          label="Permissions"
          value={defaultAccess ? access.label : "Desktop default"}
          onPress={() => router.push({ pathname: "/settings/permissions", params })}
        >
          <View style={styles.reach}>
            <Reach
              reach={accessReach(access.id)}
              icon={access.icon}
              size={124}
              color={access.id === "full-access" ? colors.deletions : colors.accent}
              rest={colors.selection}
            />
          </View>
        </SettingsTile>
        <SettingsTile
          label={MONOS_ENABLED ? "Projects and monos" : "Projects"}
          value={count ? `${count} on this phone` : "None yet"}
          onPress={() => router.push("/settings/workspace")}
        >
          <View style={styles.crowd}>
            <Crowd projects={shownProjects} size={34} limit={3} />
          </View>
        </SettingsTile>
      </View>

      <SectionHeading>Notifications</SectionHeading>
      <Tray>
        {NOTIFICATION_CATEGORIES.map((category) => (
          <SettingsRow
            key={category.id}
            icon={CATEGORIES[category.id].icon}
            label={category.label}
            detail={CATEGORIES[category.id].detail}
            onPress={() =>
              notifications.setEnabled(category.id, !notifications.enabled(category.id))
            }
            accessory={
              <Toggle
                label={category.label}
                value={notifications.enabled(category.id)}
                onChange={(on) => notifications.setEnabled(category.id, on)}
              />
            }
          />
        ))}
      </Tray>
      {blocked ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void Linking.openSettings()}
          style={({ pressed }) => [styles.blocked, pressed && styles.pressed]}
        >
          <Icon name="notifications" size={18} color={colors.caution} />
          <Text style={styles.blockedText}>Turned off in system settings</Text>
          <Text style={styles.blockedLink}>Open</Text>
        </Pressable>
      ) : null}

      <SectionHeading>New sessions</SectionHeading>
      <Tray>
        <SettingsRow
          icon="chat"
          label="Open after starting"
          detail="Off, you stay put and can start more."
          onPress={() => setOpenAfterStarting(!openAfterStarting)}
          accessory={
            <Toggle
              label="Open sessions after starting"
              value={openAfterStarting}
              onChange={setOpenAfterStarting}
            />
          }
        />
      </Tray>

      {connection.error ? (
        <Text style={styles.error}>{connection.error}</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={disconnect}
        style={({ pressed }) => [styles.leave, pressed && styles.pressed]}
      >
        <Icon name="computerOff" size={18} color={colors.deletions} />
        <Text style={styles.leaveLabel}>{demo ? "Leave demo" : "Disconnect desktop"}</Text>
      </Pressable>

      <View style={styles.maker}>
        <Image source={HANDWORK_MARK} style={[styles.makerMark, { tintColor: colors.faint }]} />
        <Text style={styles.version}>
          Handwork {Constants.expoConfig?.version ?? ""}
        </Text>
      </View>
    </SettingsPage>
  );
}

/** Reaches for the desktop again, its arrow turning while it does. */
function Reconnect({ connected, onPress }: { connected: boolean; onPress: () => Promise<unknown> }) {
  const colors = useColors("sea");
  const styles = useStyles("sea");
  const turn = useSharedValue(0);
  const [busy, setBusy] = useState(false);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setBusy(true);
        turn.set(0);
        turn.set(withRepeat(withTiming(1, { duration: 800, easing: Easing.linear }), -1));
        void Promise.resolve(onPress())
          .catch(() => {})
          .finally(() => {
            setBusy(false);
            turn.set(withTiming(1, { duration: 300 }));
          });
      }}
      style={({ pressed }) => [styles.reconnect, pressed && styles.pressed]}
    >
      <Animated.View style={spin}>
        <Icon name="refresh" size={16} color={colors.content} />
      </Animated.View>
      <Text style={styles.reconnectLabel}>
        {busy ? "Reaching…" : connected ? "Refresh" : "Reconnect"}
      </Text>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  patch: {
    paddingTop: 10,
    paddingLeft: 4,
  },
  // Run off the tile's corner.
  reach: {
    position: "absolute",
    top: -30,
    right: -30,
  },
  crowd: {
    flex: 1,
    justifyContent: "flex-end",
    paddingBottom: 22,
  },
  reconnect: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 7,
    height: 38,
    marginTop: 14,
    marginLeft: 24,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: colors.fill,
  },
  reconnectLabel: {
    color: colors.content,
    fontSize: 15,
    fontWeight: "500",
  },
  blocked: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: withAlpha(colors.caution, 0.12),
  },
  blockedText: {
    flex: 1,
    color: colors.content,
    fontSize: 14,
  },
  blockedLink: {
    color: colors.caution,
    fontSize: 14,
    fontWeight: "600",
  },
  leave: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    marginTop: 32,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: withAlpha(colors.deletions, 0.1),
  },
  leaveLabel: {
    color: colors.deletions,
    fontSize: 16,
    fontWeight: "500",
  },
  pressed: {
    opacity: 0.6,
  },
  maker: {
    alignItems: "center",
    gap: 8,
    marginTop: 34,
  },
  makerMark: {
    width: 24,
    height: 24,
  },
  version: {
    color: colors.faint,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  error: {
    color: colors.deletions,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 16,
  },
}));
