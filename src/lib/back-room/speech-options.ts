import { personaVoiceLock } from "./persona-voice.lock";

export type SpeechMode = "original" | "turbo";
export const CALEB_VOICE_OPTIONS = {
  chris: { label: "Chris · original Kaleb", voiceId: "iP95p4xoKVk53GoZ742B" },
  riley: { label: "Emma · sweet American", voiceId: "EXAVITQu4vr4xnSDxMaL" },
  skyler: { label: "Skyler · American sister", voiceId: "cgSgspJ2msm6clMCkdW9" },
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
  // Keep the historical option key/export; Riot replaces its delivery only.
  name: "Sarah",
  voiceId: "EXAVITQu4vr4xnSDxMaL",
  voice_settings: {
    stability: 0.4,
    similarity_boost: 0.8,
  },
} as const;
const RIOT_PROFILE_REVISION = "riot-husky-conversational-2026-11-11-v1";
const AMERICAN_ALTERNATE_SETTINGS = { stability: 0.35, similarity_boost: 0.85 } as const;
// Jessica's adult voice family, with independent delivery rather than changing Sophie.
const SKYLER_SETTINGS = { stability: 0.35, similarity_boost: 0.8 } as const;
const SKYLER_PROFILE_REVISION = "skyler-adult-sister-2026-11-11-v1";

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
          voice_settings: choice === "riley"
            ? RILEY_VOICE.voice_settings
            : choice === "skyler"
              ? SKYLER_SETTINGS
              : AMERICAN_ALTERNATE_SETTINGS,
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
        : preferences.calebVoice === "riley"
          ? "riot-husky-punchy"
          : preferences.calebVoice === "skyler"
            ? "skyler-adult-bright-sister"
          : "american-sister-conversational";
  const revision = persona === "kaleb" && preferences.calebVoice === "riley"
    ? RIOT_PROFILE_REVISION
    : persona === "kaleb" && preferences.calebVoice === "skyler"
      ? SKYLER_PROFILE_REVISION
    : VOICE_PROFILE_REVISION;
  const settings = `stability-${profile.voice_settings.stability}:similarity-${profile.voice_settings.similarity_boost}`;
  return `tts-clip:${persona}:${profile.model_id}:${profile.voiceId}:${revision}:${tone}:${settings}`;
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
