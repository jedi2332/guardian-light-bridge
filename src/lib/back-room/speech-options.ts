import { personaVoiceLock } from "./persona-voice.lock";

export type SpeechMode = "original" | "turbo";
export type CalebVoice = "chris" | "riley";
export type SpeechPreferences = { mode: SpeechMode; calebVoice: CalebVoice };
export const SPEECH_MODEL_KEY = "war-room:voice-model:v1";
export const CALEB_VOICE_KEY = "war-room:caleb-voice:v1";

// ElevenLabs recommends Flash v2.5 as the replacement for legacy Turbo v2.5.
// This selects synthesis, never playbackRate. Original locks remain unchanged.
export const LOWER_COST_MODEL = "eleven_flash_v2_5";
export const RILEY_VOICE = {
  name: "Riley – Natural Conversational Voice",
  voiceId: "kXsOSDWolD7e9l1Z0sbH",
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
      calebVoice:
        typeof window !== "undefined" && window.localStorage.getItem(CALEB_VOICE_KEY) === "riley"
          ? "riley"
          : "chris",
    };
  } catch {
    return { mode: "turbo", calebVoice: "chris" };
  }
}

export function speechProfile(persona: "kaleb" | "irony", preferences: SpeechPreferences) {
  const original = personaVoiceLock(persona);
  // Jed selected Riley for Irony; keep Kaleb's existing selectable voice behavior.
  const voice =
    persona === "irony" || preferences.calebVoice === "riley" ? RILEY_VOICE : original;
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
