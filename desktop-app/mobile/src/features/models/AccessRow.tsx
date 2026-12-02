import { use } from "react";
import { Text, View } from "react-native";

import { Key, Stitches } from "@/ui/Tray";
import { OnSurface, themedStyles, useColors } from "@/ui/theme";

import { ACCESS_MODES, accessReach } from "./access";

/** Full access, lit: the one mode that isn't the cloth's colour. */
export const FULL_ACCESS = "#d92b45";

/** A permission mode: what it lets through, and how far it reaches in stitches. */
export function AccessRow({
  mode,
  note,
}: {
  mode: (typeof ACCESS_MODES)[number];
  /** A word beside its name, such as whose default it is. */
  note?: string;
}) {
  const colors = useColors();
  const styles = useStyles();
  // Lit, everything on the row is already in the cloth's ink.
  const warm = mode.id === "full-access" && use(OnSurface) !== "sea";
  return (
    <>
      <Key icon={mode.icon} color={warm ? colors.deletions : undefined} />
      <View style={styles.text}>
        <View style={styles.title}>
          <Text style={[styles.label, warm && { color: colors.deletions }]}>{mode.label}</Text>
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <View style={styles.spacer} />
          <Stitches
            filled={accessReach(mode.id)}
            total={ACCESS_MODES.length}
            color={warm ? colors.deletions : undefined}
          />
        </View>
        <Text style={styles.hint}>{mode.hint}</Text>
      </View>
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 20,
  },
  spacer: {
    flex: 1,
  },
  label: {
    color: colors.content,
    fontSize: 16,
    fontWeight: "500",
  },
  note: {
    color: colors.muted,
    fontSize: 12,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 7,
    overflow: "hidden",
    backgroundColor: colors.selection,
  },
  hint: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
}));
