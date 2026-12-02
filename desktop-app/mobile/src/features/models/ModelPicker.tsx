import { Host, Slider } from "@expo/ui/swift-ui";
import { accessibilityLabel, tint } from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { use, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ProviderLogo } from "@/features/sessions/ProviderLogo";
import { SettingsPage } from "@/features/settings/SettingsUI";
import { useDefaultModel } from "@/features/settings/defaultModel";
import { projectForRoute } from "@/features/workspace/routing";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { Icon, type IconName } from "@/ui/Icon";
import { Key, LitRow, SectionHeading, Stitches, Toggle, Tray } from "@/ui/Tray";
import { OnSurface, themedStyles, useColors } from "@/ui/theme";

import {
  effortSetting,
  fastSetting,
  otherSettings,
  settingValue,
  withModel,
} from "./modelChoice";
import { ACCESS_MODES } from "./access";
import { AccessRow, FULL_ACCESS } from "./AccessRow";
import { useSessionChoice } from "./sessionChoice";
import type { CatalogModel, ModelPick, RuntimeMode } from "./types";
import { useModelCatalog } from "./useModelCatalog";
import { AccountPicker } from "./AccountPicker";
import { useAccountUsage } from "./useAccountUsage";

/** Efforts past "high" in amber, as the desktop's effort tiles warm up. */
const HOT_EFFORT = /^(xhigh|max|ultra|ultracode|ultrathink)$/;

/** An option with its choices, each with an icon and a line under it if it has them. */
type Option = {
  id: string;
  label: string;
  value: string;
  description?: string;
  choices: {
    value: string;
    label: string;
    hint?: string;
    icon?: IconName;
    /** Shown in amber: efforts past high, full access. */
    warm?: boolean;
  }[];
  onPick: (value: string) => void;
  /** Drawn as the effort slider, or as a switch between its two choices, off then on. */
  control?: "slider" | "switch";
};

/**
 * What the picker's two screens share: the desktop's models, the session's
 * choice, and the chosen model's options and access. Each change goes
 * straight to the session, or to the new one about to start.
 */
function useModelPicker(
  projectId: string | undefined,
  sessionId: string | undefined,
) {
  const { projects } = useWorkspace();
  const project = projectForRoute(projects, projectId);
  const { catalog, error } = useModelCatalog(project?.id, sessionId);
  const { chosen, access, accounts, pickModel, pickAccess, pickAccount } =
    useSessionChoice(project, sessionId);

  const choice = chosen?.pick ?? catalog?.current ?? null;
  const model = catalog?.models.find((entry) => entry.id === choice?.model);
  const effort = effortSetting(model);
  const fast = fastSetting(model);
  const others = otherSettings(model);
  // fx has no permissions, so the desktop shows no picker for it.
  const showAccess = choice?.harness !== "fx";
  const providerAccounts =
    catalog?.accounts?.filter(
      (account) => account.provider === choice?.harness,
    ) ?? [];
  const accountId = choice
    ? (accounts[choice.harness] ??
      (sessionId && catalog?.current.harness === choice.harness
        ? catalog.current.providerAccountId
        : catalog?.selectedAccounts?.[choice.harness]) ??
      "default")
    : "default";
  const selectAccount = (id: string) => {
    if (!choice || !project || id === accountId) return;
    const name = model?.name ?? choice.model;
    pickAccount(choice, name, id);
    if (sessionId)
      router.dismissTo({
        pathname: "/project/[projectId]",
        params: { projectId: project.id },
      });
  };

  // Only the model's part: permissions are set apart.
  const update = ({ harness, model, modelSettings }: ModelPick) => {
    const name =
      catalog?.models.find((entry) => entry.id === model)?.name ?? model;
    pickModel({ harness, model, modelSettings }, name);
  };
  const setSetting = (id: string, settingValue: string) => {
    if (!choice) return;
    update({
      ...choice,
      modelSettings: { ...choice.modelSettings, [id]: settingValue },
    });
  };
  const pick = (entry: CatalogModel) => {
    if (!choice || entry.id === choice.model) return;
    void Haptics.selectionAsync();
    update(withModel(choice, entry));
  };

  const options: Option[] = !choice
    ? []
    : [
        ...(effort
          ? [
              {
                id: effort.id,
                label: effort.label,
                value: settingValue(choice, effort),
                description: effort.description,
                choices: effort.options.map((option) => ({
                  ...option,
                  warm: HOT_EFFORT.test(option.value),
                })),
                control: "slider" as const,
                onPick: (next: string) => setSetting(effort.id, next),
              },
            ]
          : []),
        ...(fast
          ? [
              {
                id: fast.setting.id,
                label: "Fast mode",
                value: settingValue(choice, fast.setting),
                choices: [
                  {
                    value: fast.off,
                    label: "Off",
                    hint: "Standard speed and cost.",
                  },
                  {
                    value: fast.on,
                    label: "On",
                    hint: "Quicker replies, at a higher cost.",
                  },
                ],
                onPick: (next: string) => setSetting(fast.setting.id, next),
                control: "switch" as const,
              },
            ]
          : []),
        ...others.map((setting) => ({
          id: setting.id,
          label: setting.label,
          value: settingValue(choice, setting),
          description: setting.description,
          choices: setting.options,
          onPick: (next: string) => setSetting(setting.id, next),
        })),
        ...(showAccess
          ? [
              {
                id: "access",
                label: "Access",
                value: access,
                choices: ACCESS_MODES.map((mode) => ({
                  value: mode.id,
                  label: mode.label,
                  hint: mode.hint,
                  icon: mode.icon,
                  warm: mode.id === "full-access",
                })),
                onPick: (next: string) => pickAccess(next as RuntimeMode),
              },
            ]
          : []),
      ];
  // What the options button sums them up as: each one's choice, fast mode
  // only when on.
  const summary = options
    .map((option) =>
      fast && option.id === fast.setting.id
        ? option.value === fast.on
          ? "Fast"
          : null
        : option.choices.find((entry) => entry.value === option.value)?.label,
    )
    .filter(Boolean)
    .join(" · ");

  return {
    catalog,
    error,
    choice,
    model,
    pick,
    options,
    summary,
    fullAccess: showAccess && access === "full-access",
    providerAccounts,
    accountId,
    selectAccount,
    resolvedProjectId: project?.id,
  };
}

/**
 * The picker's first screen: a button to the chosen model's options, then
 * every provider's models in sections that fold away, the chosen provider's
 * open. A search, from the header, looks across every provider.
 */
export function ModelList({
  projectId,
  sessionId,
  query,
  onOpenOptions,
}: {
  projectId: string | undefined;
  sessionId: string | undefined;
  query: string;
  onOpenOptions: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const defaultModel = useDefaultModel();
  const {
    catalog,
    error,
    choice,
    model,
    pick,
    options,
    summary,
    fullAccess,
    providerAccounts,
    accountId,
    selectAccount,
    resolvedProjectId,
  } = useModelPicker(projectId, sessionId);
  const usage = useAccountUsage(
    providerAccounts.length > 0 ? resolvedProjectId : undefined,
    choice?.harness,
  );
  // Sections opened or folded by hand; the rest follow the chosen provider.
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  // Each provider with its models, or with its matches when searching.
  const sections =
    catalog?.harnesses
      .map((harness) => ({
        ...harness,
        models: catalog.models.filter(
          (entry) =>
            entry.harness === harness.id &&
            (!searching ||
              [entry.name, entry.id, entry.provider ?? ""].some((field) =>
                field.toLowerCase().includes(needle),
              )),
        ),
      }))
      .filter((section) => !searching || section.models.length > 0) ?? [];
  const isOpen = (harness: string) =>
    searching || !(folded[harness] ?? harness !== choice?.harness);
  const toggle = (harness: string) => {
    void Haptics.selectionAsync();
    setFolded((current) => ({ ...current, [harness]: isOpen(harness) }));
  };

  // Still the page's scroll view while loading: the header's search bar
  // settles on the first one it finds, and drops down if it comes in later.
  if (!catalog || !choice)
    return (
      <SettingsPage>
        <View style={styles.loading}>
          {error ? (
            <Text style={styles.muted}>{error}</Text>
          ) : (
            <ActivityIndicator color={colors.muted} />
          )}
        </View>
      </SettingsPage>
    );

  return (
    <SettingsPage
      onRefresh={providerAccounts.length > 0 ? usage.refresh : undefined}
      refreshing={usage.refreshing}
    >
      <View style={styles.body}>
        {!searching && providerAccounts.length > 0 ? (
          <View style={styles.block}>
            <SectionHeading first>Account</SectionHeading>
            <AccountPicker
              key={choice.harness}
              accounts={providerAccounts}
              value={accountId}
              existingSession={!!sessionId}
              onPick={selectAccount}
              usage={usage}
            />
          </View>
        ) : null}
        {searching || options.length === 0 ? null : (
          <View style={styles.block}>
            <SectionHeading first>Working with</SectionHeading>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Options for ${model?.name ?? choice.model}: ${summary}`}
              onPress={() => {
                void Haptics.selectionAsync();
                onOpenOptions();
              }}
              style={({ pressed }) => [
                styles.optionsButton,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.currentKey}>
                <ProviderLogo harness={choice.harness} size={21} color={colors.onInk} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.currentName} numberOfLines={1}>
                  {model?.name ?? choice.model}
                </Text>
                <Text
                  style={[
                    styles.currentHint,
                    fullAccess && { color: "#ffb057" },
                  ]}
                  numberOfLines={1}
                >
                  {summary || "Options"}
                </Text>
              </View>
              <Text style={styles.optionsLabel}>Options</Text>
              <Icon name="chevronRight" size={14} color={colors.onInkMuted} />
            </Pressable>
          </View>
        )}

        {sections.length === 0 ? (
          <Text style={[styles.muted, styles.empty]}>No matching models.</Text>
        ) : null}
        <View style={styles.sections}>
          {sections.map((section) => {
            const open = isOpen(section.id);
            return (
                <Tray key={section.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    disabled={searching}
                    onPress={() => toggle(section.id)}
                    style={styles.providerRow}
                  >
                    <Key icon={<ProviderLogo harness={section.id} size={18} color={colors.content} />} />
                    <Text style={styles.providerLabel}>{section.label}</Text>
                    {/* Folded, a section says how much it holds. */}
                    {open ? null : (
                      <Text style={styles.providerCount}>
                        {section.models.length}
                      </Text>
                    )}
                    <View style={styles.spacer} />
                    {searching ? null : (
                      <View style={open ? styles.chevronOpen : undefined}>
                        <Icon
                          name="chevronDown"
                          size={16}
                          color={colors.muted}
                        />
                      </View>
                    )}
                  </Pressable>
                  {open ? (
                    <View style={styles.models}>
                      {section.models.length === 0 ? (
                        <Text style={[styles.muted, styles.groupEmpty]}>
                          No models from this provider yet.
                        </Text>
                      ) : (
                        section.models.map((entry) => (
                          <LitRow
                            key={entry.id}
                            lit={entry.id === choice.model}
                            onPress={() => pick(entry)}
                          >
                            <ModelRow
                              entry={entry}
                              byDefault={entry.id === defaultModel?.pick.model}
                            />
                          </LitRow>
                        ))
                      )}
                    </View>
                  ) : null}
                </Tray>
            );
          })}
        </View>
      </View>
    </SettingsPage>
  );
}

/** Drawn inside the row, so it takes the colours of what it is on. */
function ModelRow({ entry, byDefault }: { entry: CatalogModel; byDefault: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.rowText, styles.bare]}>
      <View style={styles.rowTitle}>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {entry.name}
        </Text>
        {byDefault ? (
          <View style={styles.badge}>
            <Text style={styles.badgeLabel}>Default</Text>
          </View>
        ) : null}
      </View>
      {entry.provider ? (
        <Text style={styles.rowHint} numberOfLines={1}>
          {entry.provider}
        </Text>
      ) : null}
    </View>
  );
}

function ChoiceRow({ entry }: { entry: Option["choices"][number] }) {
  const colors = useColors();
  const styles = useStyles();
  const tone = entry.warm && use(OnSurface) !== "sea" ? colors.caution : colors.content;
  return (
    <>
      {entry.icon ? <Key icon={entry.icon} color={tone} /> : null}
      <View style={[styles.rowText, !entry.icon && styles.bare]}>
        <Text style={[styles.rowLabel, { color: tone }]}>{entry.label}</Text>
        {entry.hint ? <Text style={styles.rowHint}>{entry.hint}</Text> : null}
      </View>
    </>
  );
}

/** The picker's options screen: every option of the chosen model, and access, each with its choices. */
export function ModelOptions({
  projectId,
  sessionId,
}: {
  projectId: string | undefined;
  sessionId: string | undefined;
}) {
  const styles = useStyles();
  const { options } = useModelPicker(projectId, sessionId);
  return (
    <SettingsPage>
      <View style={styles.body}>
        {options.map((option) =>
          option.control === "slider" ? (
            <Tray key={option.id} style={styles.control}>
              <EffortControl
                label={option.label}
                options={option.choices}
                value={option.value}
                onChange={option.onPick}
              />
              {option.description ? (
                <Text style={styles.rowHint}>{option.description}</Text>
              ) : null}
            </Tray>
          ) : option.control === "switch" ? (
            <Tray key={option.id} style={styles.control}>
              <View style={styles.toggleRow}>
                <Key icon="automation" />
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>{option.label}</Text>
                  <Text style={styles.rowHint}>{option.choices[1]?.hint}</Text>
                </View>
                <Toggle
                  label={option.label}
                  value={option.value === option.choices[1]?.value}
                  onChange={(on) =>
                    option.onPick(option.choices[on ? 1 : 0].value)
                  }
                />
              </View>
            </Tray>
          ) : (
            <View key={option.id} style={styles.block}>
              <SectionHeading first>{option.label}</SectionHeading>
              {option.description ? (
                <Text style={styles.pageNote}>{option.description}</Text>
              ) : null}
              <Tray>
                {option.choices.map((entry) => {
                  const selected = entry.value === option.value;
                  const mode =
                    option.id === "access"
                      ? ACCESS_MODES.find((candidate) => candidate.id === entry.value)
                      : undefined;
                  return (
                    <LitRow
                      key={entry.value}
                      lit={selected}
                      color={mode?.id === "full-access" ? FULL_ACCESS : undefined}
                      onPress={() => {
                        if (selected) return;
                        void Haptics.selectionAsync();
                        option.onPick(entry.value);
                      }}
                      style={mode && styles.access}
                    >
                      {mode ? <AccessRow mode={mode} /> : <ChoiceRow entry={entry} />}
                    </LitRow>
                  );
                })}
              </Tray>
            </View>
          ),
        )}
      </View>
    </SettingsPage>
  );
}

/** The effort slider, its level named on the right and warming past high. */
export function EffortControl({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const hot = HOT_EFFORT.test(options[index]?.value ?? "");
  return (
    <View style={styles.effort}>
      <View style={styles.effortHeader}>
        <Text style={styles.rowLabel}>{label}</Text>
        <View style={styles.effortReading}>
          <Text style={[styles.effortValue, hot && { color: colors.caution }]}>
            {options[index]?.label}
          </Text>
          <Stitches
            filled={index + 1}
            total={options.length}
            color={hot ? colors.caution : undefined}
          />
        </View>
      </View>
      {/* The native slider, so a drag along it is not taken by the scroll. */}
      <Host style={styles.effortSlider}>
        <Slider
          value={index}
          min={0}
          max={options.length - 1}
          step={1}
          onValueChange={(next) => {
            const option = options[Math.round(next)];
            if (!option || option.value === value) return;
            void Haptics.selectionAsync();
            onChange(option.value);
          }}
          modifiers={[
            tint(hot ? colors.caution : colors.sea),
            accessibilityLabel(label),
          ]}
        />
      </Host>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  loading: {
    paddingTop: 40,
    alignItems: "center",
  },
  body: {
    gap: 20,
  },
  block: {},
  sections: {
    gap: 12,
  },
  models: {
    gap: 2,
  },
  bare: {
    marginLeft: 5,
  },
  access: {
    alignItems: "flex-start",
    paddingVertical: 11,
  },
  // What the session runs with: an ink card, as the composer is.
  optionsButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: colors.ink,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.inkEdge,
  },
  currentKey: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    borderCurve: "continuous",
    backgroundColor: colors.inkFill,
  },
  currentHint: {
    color: colors.onInkMuted,
    fontSize: 13,
  },
  optionsLabel: {
    color: colors.onInkMuted,
    fontSize: 15,
  },
  pageNote: {
    color: colors.muted,
    fontSize: 14,
    paddingHorizontal: 4,
  },
  currentName: {
    color: colors.onInk,
    fontSize: 17,
    fontWeight: "600",
  },
  providerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingLeft: 9,
    paddingRight: 11,
  },
  providerLabel: {
    color: colors.content,
    fontSize: 16,
    fontWeight: "600",
  },
  providerCount: {
    color: colors.muted,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  spacer: {
    flex: 1,
  },
  chevronOpen: {
    transform: [{ rotate: "180deg" }],
  },
  empty: {
    textAlign: "center",
    paddingTop: 24,
  },
  // Lined up with the headings above, as the rows are.
  groupEmpty: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.selection,
  },
  badgeLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.5,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    color: colors.content,
    fontSize: 16,
    fontWeight: "500",
  },
  rowHint: {
    color: colors.muted,
    fontSize: 13,
  },
  // A card holding a control rather than rows.
  control: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  effort: {
    gap: 8,
  },
  effortHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  effortReading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  effortSlider: {
    height: 44,
  },
  effortValue: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "600",
  },
  muted: {
    color: colors.muted,
    fontSize: 15,
  },
}));
