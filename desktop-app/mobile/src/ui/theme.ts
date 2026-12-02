import Storage from "expo-sqlite/kv-store";
import { createContext, use, useSyncExternalStore } from "react";
import { StyleSheet, useColorScheme } from "react-native";

export type Scheme = "light" | "dark";

/** A theme's own colour: the cloth, what is written on it, and its text on paper. */
type Accent = {
  label: string;
  /** The cloth, and anything filled with the theme's colour. */
  sea: string;
  /** The cloth in the light scheme, where it differs. */
  seaLight?: string;
  /** Text and icons on the cloth. */
  onSea: string;
  /** The colour as text, dark enough or light enough for the page. */
  accent: Record<Scheme, string>;
};

// The desktop's dark theme: a neutral page a step off black, trays sunk into
// it and keys raised on them, under whichever cloth the theme lays at the top.
const dark = {
  background: "#101011",
  drawer: "#101011",
  sheet: "#141415",
  surface: "#1c1c1e",
  surfaceRaised: "#28282b",
  stroke: "rgba(255, 255, 255, 0.075)",
  selection: "rgba(255, 255, 255, 0.08)",
  content: "#f0f0f2",
  muted: "#98989f",
  faint: "#66666d",
  accent: "#86a9ff",
  sea: "#2563ff",
  onSea: "#ffffff",
  /** The composer and other dark cards: ink in both schemes. */
  ink: "#222225",
  inkEdge: "rgba(255, 255, 255, 0.08)",
  onInk: "#f5f5f7",
  onInkMuted: "#9d9da5",
  /** Round buttons on ink. */
  inkFill: "rgba(255, 255, 255, 0.09)",
  /** Where keys sit. */
  tray: "#1a1a1b",
  /** A raised tile on a tray. */
  key: "#2a2a2d",
  additions: "#4fcf9d",
  deletions: "#ff7f8e",
  /** Amber, for warnings and full access. */
  caution: "#ffb057",
  /** A file named in a transcript, apart from prose, code and links. */
  fileRef: "#86a9ff",
  inverse: "#0c0c0d",
  inverseSurface: "#f2f2f4",
  /** Round buttons and pills over glass, as the composer's. */
  fill: "rgba(255, 255, 255, 0.08)",
  /** A segmented switch's thumb, inside the glass. */
  thumb: "rgba(255, 255, 255, 0.14)",
  /** Laid over the Handwork mark, which is drawn white. */
  mark: "#ffffff",
  /** A transcript's fold rails and connectors. */
  rail: "#2e2e31",
  /** The slip the user's message is written on. */
  bubble: "#252528",
  /** The file list's card, and the lines between its rows. */
  listCard: "#1a1a1b",
  listDivider: "#29292b",
};

export type Palette = typeof dark;

const light: Palette = {
  background: "#ffffff",
  drawer: "#ffffff",
  sheet: "#ffffff",
  surface: "#f3f3f4",
  surfaceRaised: "#e9e9eb",
  stroke: "rgba(20, 20, 28, 0.085)",
  selection: "rgba(20, 20, 28, 0.055)",
  content: "#17171a",
  muted: "#6b6b74",
  faint: "#a0a0a9",
  accent: "#1f57ec",
  sea: "#2563ff",
  onSea: "#ffffff",
  ink: "#161618",
  inkEdge: "rgba(255, 255, 255, 0.07)",
  onInk: "#f5f5f7",
  onInkMuted: "#9b9ba3",
  inkFill: "rgba(255, 255, 255, 0.11)",
  tray: "#f5f5f6",
  key: "#ffffff",
  additions: "#0a7450",
  deletions: "#cf1a3f",
  caution: "#b3480a",
  fileRef: "#1f57ec",
  inverse: "#fafafa",
  inverseSurface: "#161618",
  // Light glass washes faint ink out, so these are heavier than dark's.
  fill: "rgba(20, 20, 28, 0.08)",
  thumb: "rgba(20, 20, 28, 0.10)",
  mark: "#17171a",
  rail: "#dcdce0",
  bubble: "#f1f1f2",
  listCard: "#f6f6f7",
  listDivider: "#e7e7ea",
};

/** The neutral palettes under a cloth of `accent`'s colour. */
function cut(accent: Accent) {
  const dress = (scheme: Scheme, base: Palette): Palette => ({
    ...base,
    sea: (scheme === "light" && accent.seaLight) || accent.sea,
    onSea: accent.onSea,
    accent: accent.accent[scheme],
    fileRef: accent.accent[scheme],
  });
  return {
    label: accent.label,
    palettes: { dark: dress("dark", dark), light: dress("light", light) } as Record<
      Scheme,
      Palette
    >,
  };
}

/**
 * The cloths the app can be laid with, the desktop's six. Their keys are the
 * ones earlier versions stored, so a theme picked then keeps its colour.
 */
export const THEMES = {
  mono: cut({
    label: "Blue",
    sea: "#2563ff",
    onSea: "#ffffff",
    accent: { dark: "#86a9ff", light: "#1f57ec" },
  }),
  iris: cut({
    label: "Violet",
    sea: "#6d3bf5",
    onSea: "#ffffff",
    accent: { dark: "#ad92ff", light: "#6233e0" },
  }),
  grove: cut({
    label: "Green",
    sea: "#0a7f55",
    onSea: "#ffffff",
    accent: { dark: "#4fcf9d", light: "#0a7450" },
  }),
  ember: cut({
    label: "Amber",
    sea: "#ff7a1a",
    onSea: "#1c0d02",
    accent: { dark: "#ffa05c", light: "#b3480a" },
  }),
  rose: cut({
    label: "Rose",
    sea: "#e11d56",
    onSea: "#ffffff",
    accent: { dark: "#ff7fa3", light: "#cf1a4f" },
  }),
  ink: cut({
    label: "Ink",
    sea: "#2b2b2e",
    seaLight: "#1b1b1d",
    onSea: "#ffffff",
    accent: { dark: "#e8e8ec", light: "#2b2b2e" },
  }),
} satisfies Record<string, { label: string; palettes: Record<Scheme, Palette> }>;

export type ThemeName = keyof typeof THEMES;

const THEME_KEY = "theme";

function loadTheme(): ThemeName {
  try {
    const stored = Storage.getItemSync(THEME_KEY);
    return stored && stored in THEMES ? (stored as ThemeName) : "mono";
  } catch {
    return "mono";
  }
}

// The theme in use, held here so every screen redraws in it together.
let theme = loadTheme();
const themeListeners = new Set<() => void>();
const subscribeTheme = (listener: () => void) => {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
};

/** Draws the app in `next`, and remembers it on this phone. */
export function setTheme(next: ThemeName) {
  if (next === theme) return;
  theme = next;
  void Storage.setItem(THEME_KEY, next);
  themeListeners.forEach((listener) => listener());
}

/** The theme the app is drawn in. */
export function useTheme(): ThemeName {
  return useSyncExternalStore(subscribeTheme, () => theme);
}

/** A theme's palette in a scheme. */
export function paletteFor(scheme: Scheme, name: ThemeName = theme): Palette {
  return THEMES[name].palettes[scheme];
}

export const radii = {
  pill: 999,
  card: 20,
  row: 12,
  key: 10,
} as const;

/** The scheme the app is drawn in: the phone's, unless overridden in settings. */
export function useScheme(): Scheme {
  return useColorScheme() === "light" ? "light" : "dark";
}

/** What something is drawn on: the page, the cloth, or an ink card. */
export type Surface = "page" | "sea" | "ink";

/** Set around anything drawn on cloth or ink, so it takes colours that read there. */
export const OnSurface = createContext<Surface>("page");

const surfaced = new Map<string, Palette>();

/** A theme's palette, for things drawn on one of its surfaces. */
export function paletteOn(
  surface: Surface,
  scheme: Scheme,
  name: ThemeName = theme,
): Palette {
  const base = paletteFor(scheme, name);
  if (surface === "page") return base;
  const key = `${surface}.${name}.${scheme}`;
  let palette = surfaced.get(key);
  if (!palette) {
    if (surface === "ink") {
      const night = paletteFor("dark", name);
      palette = {
        ...night,
        background: base.ink,
        surface: base.ink,
        surfaceRaised: blend(base.ink, "#ffffff", 0.14),
        ink: base.ink,
        content: base.onInk,
        muted: base.onInkMuted,
        mark: base.onInk,
        fill: base.inkFill,
      };
    } else {
      const { sea, onSea } = base;
      const wash = (alpha: number) => withAlpha(onSea, alpha);
      palette = {
        ...base,
        background: sea,
        surface: shade(sea, -0.12),
        surfaceRaised: blend(sea, onSea, 0.2),
        content: onSea,
        muted: blend(sea, onSea, 0.76),
        faint: blend(sea, onSea, 0.55),
        accent: onSea,
        mark: onSea,
        stroke: wash(0.18),
        selection: wash(0.14),
        fill: wash(0.15),
        thumb: wash(0.2),
        key: wash(0.17),
        tray: wash(0.1),
        additions: blend(sea, onSea, 0.92),
        deletions: blend(sea, onSea, 0.76),
        caution: onSea,
      };
    }
    surfaced.set(key, palette);
  }
  return palette;
}

/** The palette of the scheme and theme the app is drawn in, on the surface
 *  around it or the one named. */
export function useColors(surface?: Surface) {
  const around = use(OnSurface);
  return paletteOn(surface ?? around, useScheme(), useTheme());
}

/** The app's faces, linked by the expo-font plugin. */
export const FONTS = {
  regular: "Geist-Regular",
  italic: "Geist-Italic",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
} as const;

/** Geist's file for a style's weight: each weight is a face of its own. */
function faceFor(weight: unknown) {
  const value = weight === "bold" ? 700 : weight === "normal" ? 400 : Number(weight);
  if (value >= 700) return FONTS.bold;
  if (value >= 600) return FONTS.semibold;
  if (value >= 500) return FONTS.medium;
  return FONTS.regular;
}

/** Sets a text style in Geist, a little tighter the larger it is. Styles that
 *  only change a colour are left to inherit, and ones with a face keep it. */
function typeset(style: Record<string, unknown>) {
  if (!style || typeof style !== "object" || style.fontFamily) return style;
  if (style.fontSize === undefined && style.fontWeight === undefined) return style;
  const { fontWeight, ...rest } = style;
  const size = typeof style.fontSize === "number" ? style.fontSize : 0;
  const tracking = size >= 26 ? -0.034 : size >= 19 ? -0.024 : size >= 15 ? -0.012 : 0;
  return {
    ...rest,
    fontFamily: faceFor(fontWeight),
    ...(tracking && style.letterSpacing === undefined
      ? { letterSpacing: Math.round(size * tracking * 100) / 100 }
      : {}),
  };
}

/** Every text style of a sheet in the app's type. */
export function typesetAll<T>(sheet: T): T {
  return Object.fromEntries(
    Object.entries(sheet as Record<string, Record<string, unknown>>).map(
      ([name, style]) => [name, typeset(style)],
    ),
  ) as T;
}

/**
 * A style sheet for each scheme and theme, built from its palette, as a hook
 * returning the one in use. Each is built the first time it is drawn and
 * kept, so switching back costs nothing.
 */
export function themedStyles<T extends StyleSheet.NamedStyles<T>>(
  build: (colors: Palette) => T,
) {
  const sheets = new Map<string, T>();
  return function useStyles(surface?: Surface) {
    const around = use(OnSurface);
    const on = surface ?? around;
    const scheme = useScheme();
    const name = useTheme();
    const key = `${on}.${name}.${scheme}`;
    let sheet = sheets.get(key);
    if (!sheet) {
      sheet = StyleSheet.create(typesetAll(build(paletteOn(on, scheme, name))));
      sheets.set(key, sheet);
    }
    return sheet;
  };
}

/** Whether a `#rrggbb` is light enough to want dark text. */
export function isPale(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 140;
}

/** Part way from one `#rrggbb` to another. */
export function blend(from: string, to: string, at: number) {
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const channel = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - at) + ((b >> shift) & 255) * at)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** `#rrggbb` towards white (above 0) or black (below). */
export function shade(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = by > 0 ? 255 : 0;
  const at = Math.abs(by);
  const channel = (shift: number) =>
    Math.round(((n >> shift) & 255) * (1 - at) + to * at)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** `#rrggbb` to `rgba()` at the given alpha. */
export function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
