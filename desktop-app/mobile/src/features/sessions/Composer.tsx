import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { Button, Host, HStack, Menu, Spacer } from "@expo/ui/swift-ui";
import { accessibilityLabel, contentShape, frame, shapes } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Platform, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

import { PulsingDot, useOffline } from "@/features/connection/ConnectionNotice";
import type { Harness } from "@/features/workspace/types";
import { MONO } from "@/features/changes/diffTheme";
import { Icon, type IconName } from "@/ui/Icon";
import { gloss, inkStyle } from "@/ui/Tray";
import { OnSurface, themedStyles, useColors, useScheme, withAlpha } from "@/ui/theme";

import { FileLeaf, formatSize, splitName } from "./FileLeaf";
import {
  isImage,
  MAX_ATTACHMENTS,
  merge,
  pickFiles,
  pickPhotos,
  type Attachment,
} from "./attachments";
import { DictationBar } from "./DictationBar";
import { DICTATION_EXTRA } from "./DictationPanel";
import { canDictate, insertDictation } from "./dictation";
import { ProviderLogo } from "./ProviderLogo";
import { COMPOSER_INPUT_ID } from "./SessionScreen";

export const COMPOSER_PLACEHOLDER = "Plan, ask, build…";
/** Mid-turn the desktop steers with the message or queues it, as its setting says. */
const BUSY_PLACEHOLDER = "Send a follow-up…";

const BUTTON = 36;
/** Gap between the round buttons and the composer's edge. */
const EDGE = 7;
const COLLAPSED = BUTTON + EDGE * 2;
const RADIUS = COLLAPSED / 2;
/** Expanded layout: context row on top, buttons and model along the bottom. */
const TOP_ROW = 46;
/** The attachments' strip, under the context row as on the desktop. */
const THUMB = 60;
const STRIP = THUMB + 14;
const BOTTOM_ROW = BUTTON + EDGE * 2;
const INPUT_MIN = 64;
const INPUT_MAX = 160;
/** Inset from the screen edges: roomier as a pill, wider as a card. */
const MARGIN_COLLAPSED = 20;
const MARGIN_EXPANDED = 12;
const MORPH = { duration: 280, easing: Easing.out(Easing.cubic) };
const DICTATION_FADE = { duration: 180, easing: Easing.out(Easing.cubic) };
/** The room over the voice as it is woven. */
const DICTATION_HEAD = 10;

type ComposerProps = {
  /** Where this runs: the project, or the mono. */
  context: string;
  branch: string;
  model: string;
  /** The model's effort, shown dimmer after its name as on desktop. */
  effort?: string;
  harness?: Harness;
  onSend: (text: string, attachments: Attachment[]) => void | Promise<void>;
  busy?: boolean;
  onStop?: () => Promise<void>;
  /** Opens the model sheet. */
  onModelPress?: () => void;
  /** Where it works, shown in place of the context and branch. */
  workspace?: ReactNode;
  /** The session's latest error, in place of the field until tapped away. */
  notice?: { text: string; dismiss: () => void } | null;
};

/**
 * The prompt field. At rest it's a single pill of ink: add, the field and the
 * mic. Focused (or holding a draft) it grows into a card with the project and
 * branch on top and the model along the bottom.
 * One progress value drives the morph, and the TextInput stays the same
 * element throughout so focus and the keyboard are never interrupted. A React
 * Native TextInput, so keyboard-controller can track it (it matches `nativeID`).
 * While the desktop can't be reached, or the session's latest error stands,
 * the field gives way to a line saying so and nothing can be sent; a draft
 * waits under it.
 */
/** Everything on the composer is on ink. */
export function Composer(props: ComposerProps) {
  return (
    <OnSurface value="ink">
      <InkComposer {...props} />
    </OnSurface>
  );
}

function InkComposer({
  context,
  branch,
  model,
  effort,
  harness,
  onSend,
  busy = false,
  onStop,
  onModelPress,
  workspace,
  notice,
}: ComposerProps) {
  const colors = useColors();
  const styles = useStyles();
  const scheme = useScheme();
  const offline = useOffline();
  const blocked = offline ? "offline" : notice ? "error" : null;
  const input = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [inputHeight, setInputHeight] = useState(INPUT_MIN);
  const [dictating, setDictating] = useState(false);
  // Where dictated words go: the cursor, or the selection they replace.
  const selection = useRef({ start: 0, end: 0 });
  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending;
  // A draft, in words or files, keeps the card open.
  const hasText = text.length > 0 || attachments.length > 0;

  // Focus lives on the UI thread rather than in React state. The keyboard
  // starts moving as the field focuses, and a React commit in that same frame
  // makes Reanimated skip the KeyboardStickyView animation on iOS (new arch),
  // so the composer jumps up before the keyboard arrives. Typing commits, but
  // by then the keyboard is up. See "Missing animations on iOS" in the
  // keyboard-controller KeyboardStickyView docs.
  const focused = useSharedValue(false);
  const progress = useSharedValue(0);
  const morph = (expand: boolean) => progress.set(withTiming(expand ? 1 : 0, MORPH));
  useEffect(() => {
    if (hasText) progress.set(withTiming(1, MORPH));
    else if (!focused.get()) progress.set(withTiming(0, MORPH));
  }, [hasText, focused, progress]);

  // Lets go of the keyboard as the field gives way.
  useEffect(() => {
    if (blocked) input.current?.blur();
  }, [blocked]);

  // Dictation opens over the bottom row, in place of its buttons and the pill's field.
  const dictation = useSharedValue(0);
  const strip = attachments.length > 0 ? STRIP : 0;
  const expandedHeight = TOP_ROW + strip + inputHeight + BOTTOM_ROW;

  const containerStyle = useAnimatedStyle(() => ({
    height:
      interpolate(progress.get(), [0, 1], [COLLAPSED, expandedHeight]) +
      dictation.get() * (DICTATION_EXTRA + DICTATION_HEAD),
    // As wide as the card while it listens.
    marginHorizontal: interpolate(
      Math.max(progress.get(), dictation.get()),
      [0, 1],
      [MARGIN_COLLAPSED, MARGIN_EXPANDED],
    ),
  }));
  // The field slides from between the pill's buttons to its own band in the card.
  const inputStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      // The pill's goes while it listens; a draft in the card stays. In this
      // one style: a second on the same view can be left part way.
      opacity: 1 - dictation.get() * (1 - p),
      left: interpolate(p, [0, 1], [EDGE + BUTTON + 8, 18]),
      right: interpolate(p, [0, 1], [EDGE + BUTTON + 8, 18]),
      top: interpolate(p, [0, 1], [EDGE - 1, TOP_ROW + strip]),
      // Keeps its place above the dictation as that opens under it.
      bottom:
        interpolate(p, [0, 1], [EDGE, BOTTOM_ROW]) +
        dictation.get() * (DICTATION_EXTRA + DICTATION_HEAD),
    };
  });
  // Android still hit-tests transparent views. These absolute rows overlap the
  // collapsed input, so only their children may receive touches once the card
  // has finished opening. Keep this on the UI thread with the morph (no focus
  // state/React commit that would interrupt the iOS keyboard animation).
  const expandedOnly = useAnimatedStyle(() => ({
    opacity:
      interpolate(progress.get(), [0.35, 1], [0, 1], "clamp") * (1 - dictation.get()),
    ...(Platform.OS === "android" ? {
      pointerEvents: progress.get() === 1 && dictation.get() === 0
        ? "box-none" as const
        : "none" as const,
    } : {}),
  }));
  useEffect(() => {
    dictation.set(withTiming(dictating ? 1 : 0, MORPH));
  }, [dictating, dictation]);
  const undictated = useAnimatedStyle(() => ({
    opacity: 1 - dictation.get(),
    ...(Platform.OS === "android" ? {
      pointerEvents: dictation.get() === 0 && !blocked ? "auto" as const : "none" as const,
    } : {}),
  }));

  const dictate = () => {
    if (!canDictate()) {
      Alert.alert("Dictation unavailable", "Dictation needs iOS 26 or later.");
      return;
    }
    // The keyboard makes way; a draft keeps the card open above the recording.
    input.current?.blur();
    setDictating(true);
  };
  const endDictation = (words: string | null) => {
    setDictating(false);
    if (!words) return;
    setText((current) => {
      const next = insertDictation(current, words, selection.current);
      selection.current = { start: next.cursor, end: next.cursor };
      return next.text;
    });
  };

  const attach = async (pick: (room: number) => Promise<Attachment[]>) => {
    const room = MAX_ATTACHMENTS - attachments.length;
    if (room <= 0) {
      Alert.alert("Attachment limit", `A message can carry up to ${MAX_ATTACHMENTS} files.`);
      return;
    }
    try {
      const picked = await pick(room);
      if (!picked.length) return;
      // Merged here, not in an updater, so its size error lands in the catch.
      setAttachments(merge(attachments, picked));
      // Ready to say what they're for.
      input.current?.focus();
    } catch (reason) {
      Alert.alert("Could not attach", reason instanceof Error ? reason.message : String(reason));
    }
  };

  // Clears, lets go of the keyboard and folds back to the pill at once; the
  // draft comes back if the desktop never takes it.
  const send = async () => {
    // The draft stays put until the desktop can take it.
    if (!canSend || blocked) return;
    const message = text.trim();
    const files = attachments;
    setSending(true);
    setText("");
    setAttachments([]);
    focused.set(false);
    morph(false);
    input.current?.blur();
    try {
      await onSend(message, files);
    } catch (reason) {
      setText((current) => current || message);
      setAttachments((current) => (current.length ? current : files));
      Alert.alert("Message not sent", reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSending(false);
    }
  };

  return (
    <Animated.View style={containerStyle}>
      <View style={styles.card} />

      <Animated.View style={[styles.contextRow, expandedOnly]}>
        <View style={styles.picker}>
          {workspace ?? (
            <Text style={styles.context} numberOfLines={1}>
              {context} <Text style={styles.branch}>{branch}</Text>
            </Text>
          )}
        </View>
      </Animated.View>

      {attachments.length > 0 ? (
        <Animated.View style={[styles.strip, expandedOnly]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.stripContent}
          >
            {attachments.map((attachment) => (
              <AttachmentChip
                key={attachment.id}
                attachment={attachment}
                onRemove={() =>
                  setAttachments((current) => current.filter((item) => item.id !== attachment.id))
                }
              />
            ))}
          </ScrollView>
        </Animated.View>
      ) : null}

      <Animated.View style={[styles.inputSlot, inputStyle]}>
        <TextInput
          ref={input}
          nativeID={COMPOSER_INPUT_ID}
          value={text}
          editable={!dictating && !blocked}
          onChangeText={setText}
          onSelectionChange={(event) => {
            selection.current = event.nativeEvent.selection;
          }}
          onFocus={() => {
            focused.set(true);
            morph(true);
          }}
          onBlur={() => {
            focused.set(false);
            if (!hasText) morph(false);
          }}
          onContentSizeChange={(event) =>
            setInputHeight(
              Math.min(INPUT_MAX, Math.max(INPUT_MIN, event.nativeEvent.contentSize.height + 12)),
            )
          }
          placeholder={busy ? BUSY_PLACEHOLDER : COMPOSER_PLACEHOLDER}
          placeholderTextColor={colors.muted}
          multiline
          keyboardAppearance={scheme}
          cursorColor={colors.accent}
          selectionColor={colors.accent}
          style={[styles.input, blocked && styles.hidden]}
        />
        {blocked === "offline" ? (
          <Animated.View
            key="offline"
            entering={FadeIn.duration(DICTATION_FADE.duration)}
            exiting={FadeOut.duration(DICTATION_FADE.duration)}
            accessibilityRole="text"
            accessibilityLabel="Reconnecting to your desktop. Messages can't be sent until it's back."
            style={styles.status}
          >
            <PulsingDot />
            <Text style={styles.statusLabel} numberOfLines={1}>
              Reconnecting to desktop
            </Text>
          </Animated.View>
        ) : blocked === "error" && notice ? (
          <Animated.View
            key="error"
            entering={FadeIn.duration(DICTATION_FADE.duration)}
            exiting={FadeOut.duration(DICTATION_FADE.duration)}
            style={StyleSheet.absoluteFill}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Couldn't continue: ${notice.text}`}
              accessibilityHint="Dismisses the error so you can write again"
              onPress={notice.dismiss}
              style={({ pressed }) => [styles.status, pressed && styles.pressed]}
            >
              <Text style={[styles.statusLabel, styles.errorLabel]} numberOfLines={1}>
                {notice.text}
              </Text>
              <Icon name="close" size={14} color={colors.muted} />
            </Pressable>
          </Animated.View>
        ) : null}
      </Animated.View>

      {/* Bottom row, shared by both layouts: the buttons stay put as the card grows. */}
      <Animated.View
        pointerEvents={blocked ? "none" : "auto"}
        style={[styles.button, styles.leading, undictated, blocked && styles.disabled]}
      >
        <AddMenu
          onPhotos={() => void attach(pickPhotos)}
          onFiles={() => void attach(pickFiles)}
        />
      </Animated.View>

      <Animated.View
        style={[styles.modelChip, expandedOnly]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Model: ${model || "Desktop default"}${effort ? `, ${effort} effort` : ""}`}
          accessibilityHint="Choose the model, account, effort and permissions"
          onPress={onModelPress}
          style={({ pressed }) => [styles.modelPill, pressed && styles.pressed]}
        >
          {harness ? <ProviderLogo harness={harness} size={16} color={colors.content} /> : null}
          <Text style={styles.model} numberOfLines={1}>
            {model || "Desktop default"}
            {effort ? <Text style={styles.effort}> {effort}</Text> : null}
          </Text>
          <Icon name="chevronDown" size={14} color={colors.muted} />
        </Pressable>
      </Animated.View>

      <Animated.View
        pointerEvents={blocked ? "none" : "auto"}
        style={[styles.button, styles.trailing, undictated, blocked && styles.disabled]}
      >
        {/* A draft mid-turn sends; without one the button stops the turn. */}
        {canSend ? (
          <RoundButton icon="send" label="Send" onPress={() => void send()} primary />
        ) : busy && onStop ? (
          <RoundButton label="Stop" onPress={() => { void onStop().catch(reason => Alert.alert("Could not stop", String(reason))); }} primary>
            <View style={styles.stop} />
          </RoundButton>
        ) : (
          <RoundButton icon="mic" label="Dictate" onPress={dictate} />
        )}
      </Animated.View>

      {dictating ? (
        <Animated.View
          entering={FadeIn.duration(DICTATION_FADE.duration)}
          exiting={FadeOut.duration(DICTATION_FADE.duration)}
          style={styles.dictation}
        >
          <DictationBar onClose={endDictation} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/**
 * The add button: a native menu to attach photos or files. The menu lies
 * over the button, its label an invisible box of the button's size, as in
 * SessionFilterMenu.
 */
function AddMenu({ onPhotos, onFiles }: { onPhotos: () => void; onFiles: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  if (Platform.OS === "android") return (
    <ChoiceMenu label="Add photos or files" actions={[
      { label: "Photo Library", onPress: onPhotos },
      { label: "Files", onPress: onFiles },
    ]}>
      <View style={styles.round}><Icon name="add" size={18} color={colors.content} /></View>
    </ChoiceMenu>
  );
  return (
    <View>
      <View style={styles.round}>
        <Icon name="add" size={18} color={colors.content} />
      </View>
      <Host style={StyleSheet.absoluteFill}>
        <Menu
          modifiers={[accessibilityLabel("Add photos or files")]}
          label={
            <HStack
              modifiers={[
                frame({ width: BUTTON, height: BUTTON }),
                contentShape(shapes.circle()),
              ]}
            >
              <Spacer />
            </HStack>
          }
        >
          <Button label="Photo Library" systemImage="photo.on.rectangle" onPress={onPhotos} />
          <Button label="Files" systemImage="folder" onPress={onFiles} />
        </Menu>
      </Host>
    </View>
  );
}

/** A held attachment: a photo's thumbnail, or a file's icon and name. */
function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: Attachment;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const image = isImage(attachment);
  const { stem, extension } = splitName(attachment.name);
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(16).stiffness(220)}
      exiting={ZoomOut.duration(140)}
      layout={LinearTransition.springify().damping(20).stiffness(220)}
      style={image ? styles.thumb : styles.fileChip}
    >
      {image ? (
        <Image source={{ uri: attachment.uri }} style={styles.thumbImage} resizeMode="cover" />
      ) : (
        <>
          <FileLeaf name={attachment.name} />
          <View style={styles.fileWords}>
            {/* The middle of the name goes before its ending. */}
            <View style={styles.fileNameRow}>
              <Text style={styles.fileName} numberOfLines={1}>
                {stem}
              </Text>
              {extension ? <Text style={styles.fileEnding}>.{extension}</Text> : null}
            </View>
            <Text style={styles.fileSize}>{formatSize(attachment.size)}</Text>
          </View>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${attachment.name}`}
        hitSlop={10}
        onPress={onRemove}
        style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
      >
        <Icon name="close" size={10} color={colors.ink} />
      </Pressable>
    </Animated.View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  primary = false,
  children,
}: {
  icon?: IconName;
  label: string;
  onPress?: () => void;
  primary?: boolean;
  children?: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        primary && styles.roundPrimary,
        pressed && styles.pressed,
      ]}
    >
      {children ??
        (icon ? (
          <Icon name={icon} size={18} color={primary ? colors.onSea : colors.content} />
        ) : null)}
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  stop: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: colors.onSea,
  },
  card: {
    ...StyleSheet.absoluteFill,
    ...inkStyle(colors),
    borderRadius: RADIUS,
  },
  contextRow: {
    position: "absolute",
    top: 12,
    left: 14,
    right: 14,
    flexDirection: "row",
  },
  picker: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 6,
  },
  context: {
    flexShrink: 1,
    color: colors.content,
    fontSize: 15,
    fontWeight: "500",
  },
  branch: {
    color: colors.muted,
    fontWeight: "400",
  },
  inputSlot: {
    position: "absolute",
  },
  strip: {
    position: "absolute",
    top: TOP_ROW,
    left: 0,
    right: 0,
    height: STRIP,
  },
  stripContent: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
  },
  thumbImage: {
    width: THUMB,
    height: THUMB,
    borderRadius: 15,
    borderCurve: "continuous",
    backgroundColor: colors.inkFill,
  },
  fileChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: THUMB,
    maxWidth: 224,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 15,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: colors.inkEdge,
    backgroundColor: withAlpha(colors.onInk, 0.07),
  },
  fileWords: {
    flexShrink: 1,
    gap: 1,
  },
  fileNameRow: {
    flexDirection: "row",
  },
  fileName: {
    flexShrink: 1,
    color: colors.onInk,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "500",
  },
  fileEnding: {
    color: colors.onInk,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "500",
  },
  fileSize: {
    color: colors.onInkMuted,
    fontFamily: MONO,
    fontSize: 11,
    lineHeight: 15,
  },
  // Over the card's top-right corner, as the desktop's.
  remove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 21,
    height: 21,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.onInk,
  },
  input: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 8,
    color: colors.content,
    fontSize: 17,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  button: {
    position: "absolute",
    bottom: EDGE,
  },
  leading: {
    left: EDGE,
  },
  trailing: {
    right: EDGE,
  },
  // Over the bottom row and up from it, edge to edge between the card's ends.
  dictation: {
    position: "absolute",
    left: EDGE,
    right: EDGE,
    bottom: EDGE,
    height: BUTTON + DICTATION_EXTRA,
  },
  modelChip: {
    position: "absolute",
    bottom: EDGE,
    left: EDGE + BUTTON + 8,
    right: EDGE + BUTTON + 8,
    flexDirection: "row",
  },
  // Shaped like the round buttons beside it: their height, tint and full rounding.
  modelPill: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: BUTTON,
    paddingHorizontal: 12,
    borderRadius: BUTTON / 2,
    backgroundColor: colors.fill,
  },
  model: {
    flexShrink: 1,
    color: colors.content,
    fontSize: 15,
    fontWeight: "500",
  },
  effort: {
    color: colors.muted,
    fontWeight: "400",
  },
  round: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
  // The sea, glossed: lit along its top edge.
  roundPrimary: {
    ...gloss(colors.sea),
  },
  pressed: {
    opacity: 0.6,
  },
  // In the field's place while nothing can be sent.
  status: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusLabel: {
    flexShrink: 1,
    color: colors.muted,
    fontSize: 15,
  },
  errorLabel: {
    flex: 1,
    color: colors.deletions,
  },
  hidden: {
    opacity: 0,
  },
  disabled: {
    opacity: 0.4,
  },
}));
