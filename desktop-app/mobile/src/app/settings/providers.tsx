import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text } from "react-native";

import { useModelCatalog } from "@/features/models/useModelCatalog";
import { ProviderLogo } from "@/features/sessions/ProviderLogo";
import { useDefaultModels } from "@/features/settings/defaultModel";
import { Patches } from "@/features/settings/SettingsArt";
import { Hero } from "@/features/settings/SettingsHero";
import { DesktopRow, SettingsPage, SettingsRow } from "@/features/settings/SettingsUI";
import { projectForRoute } from "@/features/workspace/routing";
import type { Harness } from "@/features/workspace/types";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { Icon } from "@/ui/Icon";
import { LitRow, Note, SectionHeading, Tray } from "@/ui/Tray";
import { themedStyles, useColors } from "@/ui/theme";

// Providers, after the desktop's: which provider new sessions from this phone
// start with, and its model, picked on the provider's own page. Left to the
// desktop, they start as a session started there would.
export default function ProvidersScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const { projects } = useWorkspace();
  // The desktop lists models for a project: the open one, or the first.
  const project = projectForRoute(projects, projectId) ?? projects[0];
  const { catalog, error } = useModelCatalog(project?.id);
  const { defaults, setProvider } = useDefaultModels();

  const countFor = (harness: Harness) =>
    catalog?.models.filter((model) => model.harness === harness).length ?? 0;
  const useDesktop = () => {
    if (!defaults.harness) return;
    void Haptics.selectionAsync();
    setProvider(null);
  };
  const desktopModel = project?.defaultModelName ?? project?.defaultModel;
  const openModels = (harness: Harness) =>
    router.push({
      pathname: "/settings/models",
      params: { harness, ...(project ? { projectId: project.id } : {}) },
    });

  const saved = defaults.harness ? defaults.models[defaults.harness] : undefined;
  const providers = catalog?.harnesses ?? [];
  const provider = providers.find((harness) => harness.id === defaults.harness);
  return (
    <SettingsPage
      hero={
        <Hero
          title={saved?.name ?? provider?.label ?? "Same as desktop"}
          subtitle={
            defaults.harness
              ? `New sessions start with ${provider?.label ?? "this provider"}.`
              : desktopModel
                ? `New sessions start with ${desktopModel}.`
                : "New sessions start as they would there."
          }
        >
          <Patches
            chosen={defaults.harness}
            others={providers.map((harness) => harness.id).filter((id) => id !== defaults.harness)}
          />
        </Hero>
      }
    >
      <Tray>
        <LitRow lit={!defaults.harness} label="Same as desktop" role="radio" onPress={useDesktop}>
          <DesktopRow detail={desktopModel ? `${desktopModel}, as set there.` : "Whatever is set there."} />
        </LitRow>
      </Tray>

      <SectionHeading>Or always start with</SectionHeading>
      <Tray>
        {providers.map((harness) => {
          const selected = harness.id === defaults.harness;
          const count = countFor(harness.id);
          return (
            <SettingsRow
              key={harness.id}
              selected={selected}
              icon={<Logo harness={harness.id} />}
              label={harness.label}
              detail={
                defaults.models[harness.id]?.name ??
                `${count} ${count === 1 ? "model" : "models"}`
              }
              accessory={<Chevron />}
              onPress={() => openModels(harness.id)}
            />
          );
        })}
        {!catalog && !error ? (
          <ActivityIndicator style={styles.loading} color={colors.muted} />
        ) : null}
      </Tray>

      <Note>
        A model keeps its effort and other settings. Sessions you have already
        started keep their own.
      </Note>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </SettingsPage>
  );
}

/** Drawn in the row, so they take its colours when it is lit. */
function Logo({ harness }: { harness: Harness }) {
  return <ProviderLogo harness={harness} size={19} color={useColors().content} />;
}

function Chevron() {
  return <Icon name="chevronRight" size={16} color={useColors().muted} />;
}

const useStyles = themedStyles((colors) => ({
  loading: {
    paddingVertical: 14,
  },
  error: {
    color: colors.deletions,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 16,
  },
}));
