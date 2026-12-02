import type { ChangeStatus } from "@/features/workspace/types";
import { useScheme } from "@/ui/theme";

export const MONO = "JetBrainsMono-Regular";
export const MONO_MEDIUM = "JetBrainsMono-Medium";

// Status letters from the desktop GitChangesPanel.
export const STATUS_LETTER: Record<ChangeStatus, string> = {
  modified: "M",
  added: "A",
  deleted: "D",
  untracked: "U",
};

// Status and diff colors from the desktop GitChangesPanel and UnifiedDiffView
// (diff-add / diff-del tokens), with its light theme's darker text.
const ROWS = {
  add: { row: "rgba(16, 185, 129, 0.15)", gutter: "rgba(16, 185, 129, 0.25)" },
  del: { row: "rgba(244, 63, 94, 0.15)", gutter: "rgba(244, 63, 94, 0.25)" },
};
const DIFF_THEMES = {
  dark: {
    status: { modified: "#ffb057", added: "#4fcf9d", deleted: "#ff7f8e", untracked: "#86a9ff" },
    add: { ...ROWS.add, fg: "#4fcf9d" },
    del: { ...ROWS.del, fg: "#ff7f8e" },
  },
  light: {
    status: { modified: "#b3480a", added: "#0a7450", deleted: "#cf1a3f", untracked: "#1f57ec" },
    add: { ...ROWS.add, fg: "#0a7450" },
    del: { ...ROWS.del, fg: "#cf1a3f" },
  },
} satisfies Record<string, { status: Record<ChangeStatus, string>; add: object; del: object }>;

/** Status and diff colors in the scheme the app is drawn in. */
export function useDiffTheme() {
  return DIFF_THEMES[useScheme()];
}

/** Splits a relative path into its file name and containing folder. */
export function splitPath(relative: string) {
  const slash = relative.lastIndexOf("/");
  return { name: relative.slice(slash + 1), dir: slash > 0 ? relative.slice(0, slash) : "" };
}

/** A count with thousands separated, as 18,300 rather than 18300. */
export function formatCount(n: number) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
