import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { MONO_MEDIUM } from "@/features/changes/diffTheme";

// As the desktop's (lib/file-kind.ts).
const KINDS = [
  { kind: "pdf", tag: "PDF", color: "#e5484d", test: /^pdf$/ },
  { kind: "sheet", tag: "DATA", color: "#14935f", test: /^(csv|tsv|xlsx?|numbers|ods)$/ },
  { kind: "slides", tag: "DECK", color: "#e06c16", test: /^(pptx?|key|odp)$/ },
  { kind: "document", tag: "DOC", color: "#3273f6", test: /^(docx?|pages|odt|rtf)$/ },
  { kind: "archive", tag: "ZIP", color: "#8a6a3f", test: /^(zip|tar|t?gz|bz2|xz|7z|rar)$/ },
  { kind: "audio", tag: "AUD", color: "#8b4df0", test: /^(mp3|wav|m4a|aac|flac|ogg)$/ },
  { kind: "video", tag: "VID", color: "#d6337f", test: /^(mp4|mov|webm|mkv|avi|m4v)$/ },
  { kind: "text", tag: "TXT", color: "#6b6b75", test: /^(txt|md|mdx|markdown|log|tex)$/ },
  {
    kind: "code",
    tag: "CODE",
    color: "#2563ff",
    test: /^(tsx?|jsx?|mjs|cjs|py|rb|go|rs|zig|java|kt|swift|c|cc|cpp|h|cs|php|sh|jsonc?|ya?ml|toml|css|scss|html?|xml|sql)$/,
  },
] as const;

const SKETCH: Record<string, string> = {
  sheet: "M6 9h22v16h-22zM6 14.3h22M6 19.6h22M13.3 9v16M20.6 9v16",
  slides: "M6 9h22v14h-22zM10 19v-3M14.5 19v-6M19 19v-4M23.5 19v-7",
  archive: "M17 5v2.2M17 9.8v2.2M17 14.6v2.2M14 20h6v5h-6z",
  audio: "M7 17v2M11 14v8M15 10v16M19 13v10M23 15.5v5M27 17v2",
  video: "M6 10h22v15h-22zM14.5 14.2v6.6l5.6-3.3z",
  page: "M7 14h20M7 18h18.5M7 22h20M7 26h12",
};

/** A name's parts: what to shorten, and the ending that always shows. */
export function splitName(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 && /^[a-z0-9]{1,8}$/i.test(name.slice(dot + 1))
    ? { stem: name.slice(0, dot), extension: name.slice(dot + 1) }
    : { stem: name, extension: "" };
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A file as the small sheet of paper it is, its type on a tab: the desktop's HandworkFileLeaf. */
export const FileLeaf = memo(function FileLeaf({ name }: { name: string }) {
  const { extension } = splitName(name);
  const known = KINDS.find(({ test }) => test.test(extension.toLowerCase()));
  const tag = extension && extension.length <= 4 ? extension.toUpperCase() : (known?.tag ?? "FILE");
  const sketch = known ? SKETCH[known.kind] : undefined;
  return (
    <View style={styles.leaf}>
      <Svg width={34} height={42} viewBox="0 0 34 42">
        <Path d="M5 0H25L34 9V37a5 5 0 0 1 -5 5H5a5 5 0 0 1 -5 -5V5a5 5 0 0 1 5 -5Z" fill="#f6f6f8" />
        <Path d="M25 0L34 9H28a3 3 0 0 1 -3 -3Z" fill="#cfcfd6" />
        {sketch ? null : <Rect x={7} y={8} width={10} height={2} rx={1} fill="#7c7c86" />}
        <Path
          d={sketch ?? SKETCH.page}
          stroke="#b9b9c2"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
      <View style={[styles.tag, { backgroundColor: known?.color ?? "#8d8d95" }]}>
        <Text style={styles.letters}>{tag}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  leaf: {
    width: 34,
    height: 42,
    transform: [{ rotate: "-4deg" }],
  },
  tag: {
    position: "absolute",
    left: -4,
    bottom: 5,
    paddingHorizontal: 4,
    borderRadius: 3.5,
    boxShadow: "0px 1px 2px rgba(0, 0, 0, 0.24)",
  },
  letters: {
    color: "#ffffff",
    fontFamily: MONO_MEDIUM,
    fontSize: 8,
    lineHeight: 13,
    letterSpacing: 0.3,
  },
});
