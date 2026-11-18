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
    text: parts.map((part) => part[0]?.transcript?.trim() ?? "").filter(Boolean).join(" "),
    finalText: parts.filter((part) => part.isFinal).map((part) => part[0]?.transcript?.trim() ?? "").filter(Boolean).join(" "),
    hasInterim: parts.some((part) => !part.isFinal),
  };
}

/**
 * Opt-in experimental voice loop using the War Room's existing chat + TTS.
 * Not full duplex: recognition pauses while the model and voices respond.
 * Does not store microphone state, change voice settings or save raw audio.
 */
export function useWarRoomHandsFree({
  enabled, messages, status, hasChatError, onSend, onReplyStarted, speakReply,
}: {
  enabled: boolean;
  messages: UIMessage[];
  status: string;
  hasChatError: boolean;
  onSend: (text: string) => Promise<void>;
  onReplyStarted: (id: string) => void;
  speakReply: (reply: UIMessage, signal: AbortSignal) => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>("off");
  const [transcript, setTranscript] = useState("");
  const [notice, setNotice] = useState("");
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const callbacksRef = useRef({ onSend, onReplyStarted, speakReply });
  callbacksRef.current = { onSend, onReplyStarted, speakReply };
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
    let mode: "listening" | "waiting" | "playing" | "paused" | "error" = "listening";
    let recognition: Recognition | null = null;
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    let voiceController: AbortController | null = null;
    let previousAssistantId = [...messagesRef.current].reverse().find((m) => m.role === "assistant")?.id;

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
      try { current.stop(); } catch { /* already stopped */ }
    };
    const beginTurn = (spoken: string) => {
      if (!active || mode !== "listening") return;
      const text = spoken.trim().slice(0, 4500);
      if (!text) return;
      mode = "waiting";
      clearTimers();
      stopMic();
      setPhase("thinking");
      setTranscript("");
      previousAssistantId = [...messagesRef.current].reverse().find((m) => m.role === "assistant")?.id;
      void callbacksRef.current.onSend(text).catch(() => {
        if (!active || mode !== "waiting") return;
        mode = "listening";
        setNotice("Chat couldn't send that turn. Please try again.");
        startMic();
      });
    };
    const startMic = () => {
      if (!active || mode !== "listening" || recognition || document.visibilityState === "hidden") return;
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
        if (!active || mode !== "listening") return;
        const turn = parseRecognizedTurn(event.results);
        setTranscript(turn.text);
        clearTimeout(silenceTimer);
        if (turn.finalText && !turn.hasInterim) {
          silenceTimer = setTimeout(() => beginTurn(turn.finalText), 1200);
        }
      };
      next.onerror = (event) => {
        if (!active || mode !== "listening") return;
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
        if (active && mode === "listening") {
          clearTimeout(restartTimer);
          // Allow a completed transcript's quiet timer to commit before
          // reconnecting; avoid overlapping browser recognizers.
          restartTimer = setTimeout(startMic, silenceTimer ? 1500 : 400);
        }
      };
      try {
        next.start();
        setPhase("listening");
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
      callbacksRef.current.onReplyStarted(reply.id);
      const controller = new AbortController();
      voiceController = controller;
      setPhase("speaking");
      void callbacksRef.current.speakReply(reply, controller.signal)
        .catch(() => {
          if (active && !controller.signal.aborted) {
            setNotice("Audio wasn't available. Reply text was saved; listening again.");
          }
        })
        .finally(() => {
          if (voiceController === controller) voiceController = null;
          if (active && mode === "playing") {
            mode = "listening";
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
      if (document.visibilityState === "hidden" && (mode === "listening" || mode === "playing")) {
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
