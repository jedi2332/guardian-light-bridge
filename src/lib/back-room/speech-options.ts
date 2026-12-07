import { personaVoiceLock } from "./persona-voice.lock";

export type SpeechMode = "original" | "turbo" | "forge";
export function isSpeechMode(value: unknown): value is SpeechMode {
  return value === "original" || value === "turbo" || value === "forge";
}

export const CALEB_VOICE_OPTIONS = {
  chris: { label: "Chris · original Kaleb", voiceId: "iP95p4xoKVk53GoZ742B" },
  riley: { label: "Emma · sweet American", voiceId: "EXAVITQu4vr4xnSDxMaL" },
  skyler: { label: "Skyler · American sister", voiceId: "cgSgspJ2msm6clMCkdW9" },
  sarah: { label: "Sarah · warm American", voiceId: "EXAVITQu4vr4xnSDxMaL" },
  river: { label: "River · easygoing American", voiceId: "SAz9YHcvj6GT2YYXdXww" },
  "forge-riley": { label: "Riley · Fantasy Forge Turbo", voiceId: "hA4zGnmTwX2NQiTRMt7o" },
} as const;
export type CalebVoice = keyof typeof CALEB_VOICE_OPTIONS;
export function isCalebVoice(value: unknown): value is CalebVoice {
  return typeof value === "string" && Object.hasOwn(CALEB_VOICE_OPTIONS, value);
}
export type SpeechPreferences = { mode: SpeechMode; calebVoice: CalebVoice };
export const SPEECH_MODEL_KEY = "war-room:voice-model:v1";
export const CALEB_VOICE_KEY = "war-room:caleb-voice:v1";
const SPEECH_COST_RESET_KEY = "war-room:voice-cost-reset:2026-12-07";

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
const FORGE_RILEY_SETTINGS = { stability: 0.46, similarity_boost: 0.85 } as const;
const FORGE_RILEY_REVISION = "fantasy-forge-riley-v1";
const FORGE_BRAND_REVISION = "fantasy-forge-delivery-v1";
const FORGE_SOMBER_WORDS =
  /\b(sorry|grief|loss|lost|hurt|pain|scared|afraid|alone|cry|tears|depress|suicid|trauma|broken|miss(ed|ing)?\s+(him|her|them|you))\b/i;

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
    let mode = typeof window === "undefined" ? null : window.localStorage.getItem(SPEECH_MODEL_KEY);
    // One-time: a pre-v4 "original" selection silently became the full-price v4
    // tier. Move it to the half-price tier once; re-picking "best" then sticks.
    if (typeof window !== "undefined" && !window.localStorage.getItem(SPEECH_COST_RESET_KEY)) {
      window.localStorage.setItem(SPEECH_COST_RESET_KEY, "1");
      if (mode === "original") {
        mode = "turbo";
        window.localStorage.setItem(SPEECH_MODEL_KEY, mode);
      }
    }
    return {
      mode: isSpeechMode(mode) ? mode : "turbo",
      calebVoice: savedCalebVoice(),
    };
  } catch {
    return { mode: "turbo", calebVoice: "chris" };
  }
}

type VoicePersona = "kaleb" | "irony";

function usesForgeBrandDelivery(persona: VoicePersona, preferences: SpeechPreferences): boolean {
  return preferences.mode === "forge" && (persona === "irony" || preferences.calebVoice === "chris");
}

export function speechProfile(persona: "kaleb" | "irony", preferences: SpeechPreferences) {
  const original = personaVoiceLock(persona);
  const choice = preferences.calebVoice;
  if (persona === "kaleb" && choice === "forge-riley") {
    return {
      voiceId: CALEB_VOICE_OPTIONS[choice].voiceId,
      model_id: LOWER_COST_MODEL,
      voice_settings: FORGE_RILEY_SETTINGS,
    };
  }
  if (usesForgeBrandDelivery(persona, preferences)) {
    return {
      voiceId: original.voiceId,
      model_id: LOWER_COST_MODEL,
      voice_settings: { stability: 0.5, similarity_boost: persona === "irony" ? 0.88 : 0.9 },
    };
  }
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
    model_id: preferences.mode === "original" ? HIGH_QUALITY_MODEL : LOWER_COST_MODEL,
    // Eleven v4 accepts Stability and Similarity only. Do not carry over the
    // v2 Style, Speed or Speaker Boost controls; playback remains at 1x.
    voice_settings: {
      stability: voice.voice_settings.stability,
      similarity_boost: voice.voice_settings.similarity_boost,
    },
  };
}

export function speechRequest(persona: VoicePersona, preferences: SpeechPreferences, text: string) {
  const { voiceId, ...profile } = speechProfile(persona, preferences);
  if (!usesForgeBrandDelivery(persona, preferences)) {
    return { voiceId, body: { text, ...profile } };
  }

  const gentle = FORGE_SOMBER_WORDS.test(text);
  const tag = gentle ? "[gently]" : persona === "irony" ? "[bright, conversational]" : "[warm, confident]";
  return {
    voiceId,
    body: {
      text: `${tag} ${text.replace(/\bkaleb\b/gi, "Caleb")}`,
      ...profile,
      language_code: "en",
      apply_text_normalization: "auto",
      voice_settings: { ...profile.voice_settings, stability: gentle ? 0.65 : 0.5 },
    },
  };
}

export function voiceCachePrefix(
  persona: "kaleb" | "irony",
  preferences: SpeechPreferences,
): string {
  const profile = speechProfile(persona, preferences);
  if (usesForgeBrandDelivery(persona, preferences)) {
    return `tts-clip:${persona}:${profile.model_id}:${profile.voiceId}:${FORGE_BRAND_REVISION}`;
  }
  if (persona === "kaleb" && preferences.calebVoice === "forge-riley") {
    return `tts-clip:${persona}:${profile.model_id}:${profile.voiceId}:${FORGE_RILEY_REVISION}`;
  }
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
  if (usesForgeBrandDelivery(persona, preferences)) return [];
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
