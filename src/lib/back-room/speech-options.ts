import { personaVoiceLock } from "./persona-voice.lock";

export type SpeechMode = "original" | "turbo";
export const CALEB_VOICE_OPTIONS = {
  chris: { label: "Chris (original)", voiceId: "iP95p4xoKVk53GoZ742B" },
  riley: { label: "Riley (Laura)", voiceId: "FGY2WhTYpPnrIDTdsKH5" },
  sarah: { label: "Sarah", voiceId: "EXAVITQu4vr4xnSDxMaL" },
  matilda: { label: "Matilda", voiceId: "XrExE9yKIg1WjnnlVkGX" },
  lily: { label: "Lily", voiceId: "pFZP5JQG7iQjIQuC4Bku" },
  alice: { label: "Alice", voiceId: "Xb7hH8MSUJpSbSDYk0k2" },
  brian: { label: "Brian", voiceId: "nPczCjzI2devNBz1zQrb" },
  liam: { label: "Liam", voiceId: "TX3LPaxmHKxFdv7VOQHJ" },
} as const;
export type CalebVoice = keyof typeof CALEB_VOICE_OPTIONS;
export function isCalebVoice(value: unknown): value is CalebVoice {
  return typeof value === "string" && Object.hasOwn(CALEB_VOICE_OPTIONS, value);
}
export type SpeechPreferences = { mode: SpeechMode; calebVoice: CalebVoice };
export const SPEECH_MODEL_KEY = "war-room:voice-model:v1";
export const CALEB_VOICE_KEY = "war-room:caleb-voice:v1";

// ElevenLabs recommends Flash v2.5 as the replacement for legacy Turbo v2.5.
// This selects synthesis, never playbackRate. Original locks remain unchanged.
export const LOWER_COST_MODEL = "eleven_flash_v2_5";
export const RILEY_VOICE = {
  name: "Laura",
  voiceId: "FGY2WhTYpPnrIDTdsKH5",
  voice_settings: {
    stability: 0.4,
    similarity_boost: 0.85,
    style: 0.35,
    use_speaker_boost: true,
    speed: 1,
  },
} as const;

export function loadSpeechPreferences(): SpeechPreferences {
  try {
    return {
      mode:
        typeof window !== "undefined" &&
        window.localStorage.getItem(SPEECH_MODEL_KEY) === "original"
          ? "original"
          : "turbo",
      calebVoice: (() => {
        const saved = typeof window !== "undefined" ? window.localStorage.getItem(CALEB_VOICE_KEY) : null;
        return isCalebVoice(saved) ? saved : "chris";
      })(),
    };
  } catch {
    return { mode: "turbo", calebVoice: "chris" };
  }
}

export function speechProfile(persona: "kaleb" | "irony", preferences: SpeechPreferences) {
  const original = personaVoiceLock(persona);
  const choice = preferences.calebVoice;
  const voice =
    persona !== "kaleb" || choice === "chris"
      ? original
      : { voiceId: CALEB_VOICE_OPTIONS[choice].voiceId, voice_settings: RILEY_VOICE.voice_settings };
  return {
    voiceId: voice.voiceId,
    model_id: preferences.mode === "turbo" ? LOWER_COST_MODEL : original.model_id,
    voice_settings: voice.voice_settings,
  };
}

export function voiceCachePrefix(
  persona: "kaleb" | "irony",
  preferences: SpeechPreferences,
): string {
  // Keep Kaleb's original Chris clips addressable; changed voice profiles get additive keys.
  if (preferences.mode === "original" && persona === "kaleb" && preferences.calebVoice === "chris") {
    return "tts-clip:kaleb";
  }
  const profile = speechProfile(persona, preferences);
  return `tts-clip:${persona}:${profile.model_id}:${profile.voiceId}`;
}
