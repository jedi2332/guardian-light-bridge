import { useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";

type Phase = "off" | "listening" | "thinking" | "speaking" | "paused" | "error";
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { results: ArrayLike<SpeechResult> };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionConstructor(): RecognitionCtor | undefined {
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

// Kept pure so final-only submission can be checked independently of the browser.
export function parseRecognizedTurn(results: ArrayLike<SpeechResult>) {
  const parts = Array.from(results);
  return {
    text: parts
      .map((part) => part[0]?.transcript?.trim() ?? "")
      .filter(Boolean)
      .join(" "),
    finalText: parts
      .filter((part) => part.isFinal)
      .map((part) => part[0]?.transcript?.trim() ?? "")
      .filter(Boolean)
      .join(" "),
    hasInterim: parts.some((part) => !part.isFinal),
  };
}

/**
 * Compare recognized words with the currently spoken reply to reject
 * speaker feedback before declaring a barge-in. This is a heuristic, not
 * acoustic echo cancellation. For truly robust duplex use a realtime audio
 * transport with mic echo cancellation and streamed turn detection.
 */
export function isLikelyPlaybackEcho(heard: string, reply: string): boolean {
  const words = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
  const heardWords = words(heard);
  const replyWords = words(reply);
  if (!heardWords.length) return true;
  if (/^(stop|wait|hold on|hang on|excuse me|hey stop)\b/i.test(heard.trim())) return false;
  if (heardWords.length === 1 && heardWords[0].length < 4) return true;
  if (!replyWords.length) return false;
  const phrase = heardWords.join(" ");
  const replyNormalized = replyWords.join(" ");
  if (replyNormalized.includes(phrase)) return true;
  if (heardWords.length < 3) return false;
  // Near-verbatim audio output can be slightly misrecognized; reject when
  // it shares most words with a short contiguous portion of the voice reply.
  const count = new Map<string, number>();
  replyWords.forEach((w) => count.set(w, (count.get(w) ?? 0) + 1));
  let overlap = 0;
  heardWords.forEach((w) => {
    if ((count.get(w) ?? 0) > 0) {
      overlap++;
      count.set(w, count.get(w)! - 1);
    }
  });
  return overlap / heardWords.length >= 0.85;
}

/**
 * Opt-in experimental browser voice loop. ASR remains active while the
 * room speaks so it can abort TTS at the first distinct interim utterance.
 * Never saves raw microphone audio or enables itself after a reload.
 */
export function useWarRoomHandsFree({
  enabled,
  messages,
  status,
  hasChatError,
  onSend,
  onCancelGeneration,
  onReplyStarted,
  speakReply,
}: {
  enabled: boolean;
  messages: UIMessage[];
  status: string;
  hasChatError: boolean;
  onSend: (text: string) => Promise<void>;
  onCancelGeneration: () => Promise<void>;
  onReplyStarted: (id: string) => void;
  speakReply: (reply: UIMessage, signal: AbortSignal) => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>("off");
  const [transcript, setTranscript] = useState("");
  const [notice, setNotice] = useState("");
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const callbacksRef = useRef({ onSend, onCancelGeneration, onReplyStarted, speakReply });
  callbacksRef.current = { onSend, onCancelGeneration, onReplyStarted, speakReply };
  const sessionRef = useRef<{
    handleReply(reply: UIMessage): void;
    handleError(): void;
  } | null>(null);

  useEffect(() => {
    if (!enabled) {
      setPhase("off");
      setTranscript("");
      setNotice("");
      return;
    }

    let active = true;
    let mode: "listening" | "capturing" | "waiting" | "playing" | "paused" | "error" = "listening";
    let recognition: Recognition | null = null;
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    let voiceController: AbortController | null = null;
    let cancelPending: Promise<void> | null = null;
    let speakingText = "";
    let previousAssistantId = [...messagesRef.current]
      .reverse()
      .find((m) => m.role === "assistant")?.id;

    const clearTimers = () => {
      clearTimeout(silenceTimer);
      clearTimeout(restartTimer);
    };
    const stopMic = () => {
      const current = recognition;
      recognition = null;
      if (!current) return;
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      try {
        current.stop();
      } catch {
        /* already stopped */
      }
    };
    const beginTurn = (spoken: string) => {
      if (!active || (mode !== "listening" && mode !== "capturing")) return;
      const text = spoken.trim().slice(0, 4500);
      if (!text) return;
      mode = "waiting";
      clearTimers();
      stopMic(); // old results cannot reappear inside the next speech session
      setPhase("thinking");
      setTranscript("");
      speakingText = "";
      previousAssistantId = [...messagesRef.current]
        .reverse()
        .find((m) => m.role === "assistant")?.id;
      const cancel = cancelPending;
      cancelPending = null;
      // Do not submit into a still-streaming useChat request. Wait for stop()
      // to settle first, then begin the new turn without a manual send tap.
      void (async () => {
        try {
          if (cancel) await cancel;
          if (!active || mode !== "waiting") return;
          await callbacksRef.current.onSend(text);
          if (active && mode === "waiting") startMic();
        } catch {
          if (!active || mode !== "waiting") return;
          mode = "listening";
          setNotice("Couldn't send that turn. Say it again.");
          startMic();
        }
      })();
      // The microphone is re-armed during reply generation, too.
      if (!cancel) startMic();
    };
    const startMic = () => {
      if (
        !active ||
        (mode !== "listening" &&
          mode !== "capturing" &&
          mode !== "waiting" &&
          mode !== "playing") ||
        recognition ||
        document.visibilityState === "hidden"
      )
        return;
      const RecognitionType = recognitionConstructor();
      if (!RecognitionType) {
        mode = "error";
        setPhase("error");
        setNotice("This browser doesn't support continuous speech recognition.");
        return;
      }
      const next = new RecognitionType();
      next.continuous = true;
      next.interimResults = true;
      next.lang = navigator.language || "en-US";
      recognition = next;
      next.onresult = (event) => {
        if (!active || recognition !== next || mode === "error" || mode === "paused") return;
        const turn = parseRecognizedTurn(event.results);
        if (!turn.text) return;
        if (mode === "playing") {
          if (isLikelyPlaybackEcho(turn.text, speakingText)) return;
          // First non-echo interim transcript wins: stops the audio element
          // immediately, even if the current ElevenLabs clip is mid-sentence.
          mode = "capturing";
          voiceController?.abort();
          voiceController = null;
          setPhase("listening");
          setNotice("");
        } else if (mode === "waiting") {
          mode = "capturing";
          cancelPending = callbacksRef.current.onCancelGeneration().catch(() => undefined);
          setPhase("listening");
          setNotice("");
        }
        if (mode !== "listening" && mode !== "capturing") return;
        setTranscript(turn.text);
        clearTimeout(silenceTimer);
        // Browser finality is the main end-of-utterance cue. Shorten the
        // post-final window from 1200ms to 350ms for conversational turns.
        // Interim-only speech has a longer fallback for browsers that never
        // deliver a final result before stopping.
        const spoken = turn.finalText && !turn.hasInterim ? turn.finalText : turn.text;
        silenceTimer = setTimeout(
          () => beginTurn(spoken),
          turn.finalText && !turn.hasInterim ? 350 : 850,
        );
      };
      next.onerror = (event) => {
        if (!active || mode === "paused" || mode === "error") return;
        if (recognition === next) recognition = null;
        if (["not-allowed", "service-not-allowed", "audio-capture"].includes(event.error ?? "")) {
          mode = "error";
          setPhase("error");
          setNotice("Microphone permission or speech service failed. End live talk and retry.");
          return;
        }
        setNotice("Speech service disconnected. Reconnecting…");
      };
      next.onend = () => {
        if (recognition === next) recognition = null;
        if (
          active &&
          (mode === "listening" || mode === "capturing" || mode === "waiting" || mode === "playing")
        ) {
          clearTimeout(restartTimer);
          // Let pending finalized speech commit before reopening the mic.
          restartTimer = setTimeout(startMic, silenceTimer ? 950 : 250);
        }
      };
      try {
        next.start();
        if (mode === "listening" || mode === "capturing") setPhase("listening");
        setNotice("");
      } catch {
        recognition = null;
        mode = "error";
        setPhase("error");
        setNotice("Can't start the microphone. End live talk and retry.");
      }
    };
    const handleReply = (reply: UIMessage) => {
      if (!active || mode !== "waiting" || previousAssistantId === reply.id) return;
      mode = "playing";
      previousAssistantId = reply.id;
      speakingText = reply.parts
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join(" ");
      callbacksRef.current.onReplyStarted(reply.id);
      startMic(); // keep listening during TTS for real speech interruption
      const controller = new AbortController();
      voiceController = controller;
      setPhase("speaking");
      void callbacksRef.current
        .speakReply(reply, controller.signal)
        .catch(() => {
          if (active && !controller.signal.aborted) {
            setNotice("Audio wasn't available. Reply text was saved; listening again.");
          }
        })
        .finally(() => {
          if (voiceController === controller) voiceController = null;
          if (active && mode === "playing") {
            mode = "listening";
            speakingText = "";
            stopMic(); // discard any speaker-output transcript
            setTranscript("");
            setPhase("listening");
            startMic();
          }
        });
    };
    const handleError = () => {
      if (!active || mode !== "waiting") return;
      mode = "listening";
      setNotice("Chat couldn't finish. Try asking again.");
      startMic();
    };
    const onVisibility = () => {
      if (!active) return;
      if (document.visibilityState === "hidden" && mode !== "paused" && mode !== "error") {
        mode = "paused";
        clearTimers();
        stopMic();
        voiceController?.abort();
        setPhase("paused");
        setNotice("Live talk pauses when this browser tab is in the background.");
      } else if (document.visibilityState === "visible" && mode === "paused") {
        mode = "listening";
        startMic();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    sessionRef.current = { handleReply, handleError };
    setPhase("listening");
    startMic();
    return () => {
      active = false;
      clearTimers();
      stopMic();
      voiceController?.abort();
      void cancelPending?.catch(() => undefined);
      document.removeEventListener("visibilitychange", onVisibility);
      sessionRef.current = null;
    };
  }, [enabled]);

  const newestAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  useEffect(() => {
    if (!enabled || status !== "ready") return;
    if (hasChatError) sessionRef.current?.handleError();
    else if (newestAssistant) sessionRef.current?.handleReply(newestAssistant);
  }, [enabled, status, newestAssistant, hasChatError]);

  return { phase, transcript, notice };
}
