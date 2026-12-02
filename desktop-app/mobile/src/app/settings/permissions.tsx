import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { ACCESS_MODES, accessMode, accessReach } from "@/features/models/access";
import { AccessRow, FULL_ACCESS } from "@/features/models/AccessRow";
import type { RuntimeMode } from "@/features/models/types";
import { useDefaultModels } from "@/features/settings/defaultModel";
import { Reach } from "@/features/settings/SettingsArt";
import { Hero } from "@/features/settings/SettingsHero";
import { DesktopRow, SettingsPage } from "@/features/settings/SettingsUI";
import { projectForRoute } from "@/features/workspace/routing";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { LitRow, Note, SectionHeading, Tray } from "@/ui/Tray";
import { themedStyles, useColors, withAlpha } from "@/ui/theme";

// Permissions, after the desktop's access picker: the mode new sessions from
// this phone start with. Left to the desktop, they start with its own.
export default function PermissionsScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const { projects } = useWorkspace();
  const project = projectForRoute(projects, projectId) ?? projects[0];
  const { defaults, setRuntimeMode } = useDefaultModels();
  const chosen = defaults.runtimeMode;
  const desktopMode = project?.defaultRuntimeMode
    ? accessMode(project.defaultRuntimeMode).label
    : undefined;
  const pick = (mode: RuntimeMode | null) => {
    if (mode === chosen) return;
    void Haptics.selectionAsync();
    setRuntimeMode(mode);
  };

  const inUse = accessMode(chosen ?? project?.defaultRuntimeMode);
  return (
    <SettingsPage
      hero={
        <Hero
          // Kept whole: "Auto-accept" breaks badly at its hyphen.
          title={inUse.label.replace("-", "\u2011")}
          subtitle={inUse.hint}
          beside={
            <View style={styles.reach}>
              <Reach
                reach={accessReach(inUse.id)}
                icon={inUse.icon}
                size={266}
                color={colors.onSea}
                rest={withAlpha(colors.onSea, 0.2)}
              />
            </View>
          }
        />
      }
    >
      <Tray>
        <LitRow
          lit={!chosen}
          label="Same as desktop"
          role="radio"
          onPress={() => pick(null)}
        >
          <DesktopRow detail={desktopMode ? `${desktopMode}, as set there.` : "Whatever is set there."} />
        </LitRow>
      </Tray>
      <SectionHeading>Or always start with</SectionHeading>
      <Tray>
        {ACCESS_MODES.map((mode) => (
          <LitRow
            key={mode.id}
            lit={mode.id === chosen}
            color={mode.id === "full-access" ? FULL_ACCESS : undefined}
            label={mode.label}
            hint={mode.hint}
            role="radio"
            onPress={() => pick(mode.id)}
            style={styles.row}
          >
            <AccessRow mode={mode} />
          </LitRow>
        ))}
      </Tray>
      <Note>Sessions you have already started keep their own permissions.</Note>
    </SettingsPage>
  );
}

const useStyles = themedStyles(() => ({
  reach: {
    position: "absolute",
    top: 30,
    right: -100,
  },
  row: {
    alignItems: "flex-start",
    paddingVertical: 11,
  },
}));
