import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  type AudioRecorder,
  type RecordingOptions,
} from "expo-audio";
import { File } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking } from "react-native";
import { useSharedValue } from "react-native-reanimated";

import { meterLevel, prepareDictation, transcribe } from "./dictation";
import { DictationPanel, HISTORY, isQuiet, METER_INTERVAL, type DictationPhase } from "./DictationPanel";

/** Long enough for a thought; the recording is transcribed when it ends. */
const LIMIT_SECONDS = 5 * 60;

const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};

type Phase = DictationPhase | "done";

/**
 * The composer's dictation: the recording behind its panel. Mounted only while dictating, so the recorder is made then
 * rather than with every composer. `onClose` gets the words heard, or null
 * when cancelled or nothing came of it; unmounting stops and discards the
 * recording.
 */
export function DictationBar({ onClose }: { onClose: (words: string | null) => void }) {
  const [phase, setPhase] = useState<Phase>("preparing");
  const stage = useRef<Phase>("preparing");
  const recorder = useRef<AudioRecorder | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const ticks = useSharedValue(0);
  const levels = useSharedValue<number[]>(Array(HISTORY).fill(0));
  // Read through a function: TypeScript keeps a ref's narrowing across awaits.
  const stopped = () => stage.current === "done";
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  const fail = (title: string, reason: unknown) => {
    if (stage.current === "done") return;
    stage.current = "done";
    Alert.alert(title, reason instanceof Error ? reason.message : String(reason));
    close.current(null);
  };

  const finish = async () => {
    const current = recorder.current;
    if (stage.current !== "recording" || !current) return;
    stage.current = "transcribing";
    setPhase("transcribing");
    try {
      await current.stop().catch(() => {});
      // Lets other apps' audio, paused for the recording, play on.
      await endAudioSession();
      const uri = current.uri;
      if (!uri) throw new Error("Nothing was recorded.");
      const words = await transcribe(await new File(uri).arrayBuffer());
      if (stage.current !== "transcribing") return;
      stage.current = "done";
      if (!words) Alert.alert("No speech heard", "Try again a little closer to the microphone.");
      close.current(words || null);
    } catch (reason) {
      fail("Could not transcribe", reason);
    }
  };

  // Asks for the microphone, readies the language's speech assets and starts.
  useEffect(() => {
    let created: AudioRecorder | null = null;
    const start = async () => {
      const permission = await requestRecordingPermissionsAsync();
      if (stage.current === "done") return;
      if (!permission.granted) {
        stage.current = "done";
        Alert.alert(
          "Microphone access",
          "Handwork needs the microphone to take dictation.",
          permission.canAskAgain
            ? [{ text: "OK" }]
            : [
                { text: "Cancel", style: "cancel" },
                { text: "Open Settings", onPress: () => void Linking.openSettings() },
              ],
        );
        close.current(null);
        return;
      }
      await prepareDictation();
      if (stopped()) return;
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
      });
      await setIsAudioActiveAsync(true);
      // Made here rather than with useAudioRecorder, so it is only made when
      // dictation starts, and is stopped before it is released on unmount.
      // eslint-disable-next-line import/namespace -- a native class the rule can't see
      created = new AudioModule.AudioRecorder(OPTIONS);
      recorder.current = created;
      created.addListener("recordingStatusUpdate", (status) => {
        if (status.hasError || status.mediaServicesDidReset) {
          fail("Recording interrupted", status.error ?? "The microphone was taken away.");
        } else if (status.isFinished) {
          // At the time limit: what was said so far goes in.
          void finish();
        }
      });
      await created.prepareToRecordAsync();
      if (stopped()) return;
      created.record({ forDuration: LIMIT_SECONDS });
      stage.current = "recording";
      setPhase("recording");
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    };
    start().catch((reason) => fail("Could not start dictation", reason));

    return () => {
      stage.current = "done";
      if (!created) return;
      const leftover = created;
      void leftover
        .stop()
        .catch(() => {})
        .then(() => {
          try {
            if (leftover.uri) new File(leftover.uri).delete();
          } catch {}
          leftover.release();
        });
      void endAudioSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The meter, read on a timer: each reading is the voice's newest column.
  useEffect(() => {
    if (phase !== "recording") return;
    const timer = setInterval(() => {
      const status = recorder.current?.getStatus();
      if (!status) return;
      const level = meterLevel(status.metering);
      const history = [...levels.get().slice(1), level];
      levels.set(history);
      ticks.set(ticks.get() + 1);
      setQuiet(isQuiet(history, ticks.get()));
      setSeconds(Math.floor(status.durationMillis / 1000));
    }, METER_INTERVAL);
    return () => clearInterval(timer);
  }, [phase, levels, ticks]);

  // Leaving the app ends the recording rather than holding the microphone.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background" && stage.current !== "done") {
        stage.current = "done";
        close.current(null);
      }
    });
    return () => subscription.remove();
  }, []);

  const cancel = () => {
    if (stage.current === "done") return;
    stage.current = "done";
    close.current(null);
  };

  return (
    <DictationPanel
      phase={phase === "done" ? "transcribing" : phase}
      levels={levels}
      ticks={ticks}
      seconds={seconds}
      limit={LIMIT_SECONDS}
      quiet={quiet}
      onCancel={cancel}
      onFinish={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        void finish();
      }}
    />
  );
}

/** Releases the audio session; Expo leaves it active once recording stops. */
async function endAudioSession() {
  await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  await setIsAudioActiveAsync(false).catch(() => {});
}
