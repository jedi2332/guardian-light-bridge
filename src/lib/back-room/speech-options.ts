import { personaVoiceLock } from "./persona-voice.lock";

export type SpeechMode = "original" | "turbo";
export const CALEB_VOICE_OPTIONS = {
  chris: { label: "Chris · original Kaleb", voiceId: "iP95p4xoKVk53GoZ742B" },
  riley: { label: "Riley · Sophie's sister", voiceId: "FGY2WhTYpPnrIDTdsKH5" },
  sarah: { label: "Sarah · warm American", voiceId: "EXAVITQu4vr4xnSDxMaL" },
  river: { label: "River · easygoing American", voiceId: "SAz9YHcvj6GT2YYXdXww" },
} as const;
export type CalebVoice = keyof typeof CALEB_VOICE_OPTIONS;
export function isCalebVoice(value: unknown): value is CalebVoice {
  return typeof value === "string" && Object.hasOwn(CALEB_VOICE_OPTIONS, value);
}
export type SpeechPreferences = { mode: SpeechMode; calebVoice: CalebVoice };
export const SPEECH_MODEL_KEY = "war-room:voice-model:v1";
export const CALEB_VOICE_KEY = "war-room:caleb-voice:v1";

// Keep the existing browser preference values, but move both choices to the
// current v4 family. v4 Turbo is the expressive real-time, half-price tier.
export const HIGH_QUALITY_MODEL = "eleven_v4";
export const LOWER_COST_MODEL = "eleven_v4_turbo";
export const VOICE_PROFILE_REVISION = "american-conversational-2026-11-10-v1";
export const RILEY_VOICE = {
  name: "Laura",
  voiceId: "FGY2WhTYpPnrIDTdsKH5",
  voice_settings: {
    stability: 0.35,
    similarity_boost: 0.85,
    style: 0.35,
    use_speaker_boost: true,
    speed: 1,
  },
} as const;

const RETIRED_CALEB_VOICES = new Set(["lily", "matilda", "alice", "brian", "liam"]);

function savedCalebVoice(): CalebVoice {
  if (typeof window === "undefined") return "chris";
  const saved = window.localStorage.getItem(CALEB_VOICE_KEY);
  if (isCalebVoice(saved)) return saved;
  // A removed accent/style must not silently turn a female selection into Chris.
  return typeof saved === "string" && RETIRED_CALEB_VOICES.has(saved) ? "riley" : "chris";
}

export function loadSpeechPreferences(): SpeechPreferences {
  try {
    return {
      mode:
        typeof window !== "undefined" &&
        window.localStorage.getItem(SPEECH_MODEL_KEY) === "original"
          ? "original"
          : "turbo",
      calebVoice: savedCalebVoice(),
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
      : {
          voiceId: CALEB_VOICE_OPTIONS[choice].voiceId,
          voice_settings: RILEY_VOICE.voice_settings,
        };
  return {
    voiceId: voice.voiceId,
    model_id: preferences.mode === "turbo" ? LOWER_COST_MODEL : HIGH_QUALITY_MODEL,
    // Eleven v4 accepts Stability and Similarity only. Do not carry over the
    // v2 Style, Speed or Speaker Boost controls; playback remains at 1x.
    voice_settings: {
      stability: voice.voice_settings.stability,
      similarity_boost: voice.voice_settings.similarity_boost,
    },
  };
}

export function voiceCachePrefix(
  persona: "kaleb" | "irony",
  preferences: SpeechPreferences,
): string {
  const profile = speechProfile(persona, preferences);
  const tone =
    persona === "irony"
      ? "sophie-bright-playful"
      : preferences.calebVoice === "chris"
        ? "kaleb-warm-grounded"
        : "american-sister-conversational";
  const settings = `stability-${profile.voice_settings.stability}:similarity-${profile.voice_settings.similarity_boost}`;
  return `tts-clip:${persona}:${profile.model_id}:${profile.voiceId}:${VOICE_PROFILE_REVISION}:${tone}:${settings}`;
}

export function legacyVoiceCachePrefixes(
  persona: "kaleb" | "irony",
  preferences: SpeechPreferences,
): string[] {
  const profile = speechProfile(persona, preferences);
  const voiceId = profile.voiceId;
  // A retuned selectable voice must synthesize afresh instead of playing any
  // earlier model/profile clip. Old browser-vault objects are never deleted.
  if (persona === "kaleb" && preferences.calebVoice !== "chris") return [];
  // Only the locked Chris/Jessica profiles may reuse an unversioned v4 clip.
  const unversionedV4 =
    persona === "irony" || preferences.calebVoice === "chris"
      ? [`tts-clip:${persona}:${profile.model_id}:${voiceId}`]
      : [];
  if (preferences.mode === "turbo") {
    return [
      ...unversionedV4,
      ...["eleven_flash_v2_5", "eleven_turbo_v2_5"].map(
        (model) => `tts-clip:${persona}:${model}:${voiceId}`,
      ),
    ];
  }
  if (persona === "kaleb" && preferences.calebVoice === "chris") {
    return [...unversionedV4, "tts-clip:kaleb"];
  }
  return [
    ...unversionedV4,
    `tts-clip:${persona}:eleven_multilingual_v2:${voiceId}`,
    ...(persona === "irony" ? ["tts-clip:irony"] : []),
  ];
}
