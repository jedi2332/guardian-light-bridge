// Lovable AI voice: a third, explicitly picked speech engine. It uses Lovable
// credits, works on screens with no built-in voice, and is not Sophie or Caleb.
export const AI_VOICE_MODEL = "google/gemini-3.8-flash-tts" as const;
export const AI_VOICE_PROVIDER = "lovable";
export const AI_VOICE_REVISION = "lovable-ai-2026-12-15-v1";
export const AI_VOICE_NAMES = { irony: "Zephyr", kaleb: "Achird" } as const;
export type AiVoicePersona = keyof typeof AI_VOICE_NAMES;

// The Lovable AI voices Jed can pick per speaker (2026-12-16). The first entry
// is the starting voice. Labels describe the provider's style, not a promise.
export const AI_VOICE_OPTIONS = {
  irony: [
    { name: "Zephyr", label: "Zephyr · bright" },
    { name: "Sulafat", label: "Sulafat · warm" },
    { name: "Vindemiatrix", label: "Vindemiatrix · gentle" },
    { name: "Achernar", label: "Achernar · soft" },
    { name: "Aoede", label: "Aoede · breezy" },
    { name: "Callirrhoe", label: "Callirrhoe · easygoing" },
    { name: "Despina", label: "Despina · smooth" },
    { name: "Kore", label: "Kore · firm" },
    { name: "Leda", label: "Leda · youthful" },
    { name: "Laomedeia", label: "Laomedeia · upbeat" },
  ],
  kaleb: [
    { name: "Achird", label: "Achird · friendly" },
    { name: "Charon", label: "Charon · calm" },
    { name: "Orus", label: "Orus · firm" },
    { name: "Algieba", label: "Algieba · smooth" },
    { name: "Iapetus", label: "Iapetus · clear" },
    { name: "Umbriel", label: "Umbriel · easygoing" },
    { name: "Schedar", label: "Schedar · even" },
    { name: "Sadaltager", label: "Sadaltager · knowledgeable" },
    { name: "Alnilam", label: "Alnilam · steady" },
    { name: "Puck", label: "Puck · upbeat" },
  ],
} as const;
export type AiVoiceName = (typeof AI_VOICE_OPTIONS)[AiVoicePersona][number]["name"];
export type AiVoicePreferences = Record<AiVoicePersona, AiVoiceName>;
export const AI_VOICE_PREFERENCES_KEY = "war-room:ai-voices:v1";

// A voice is valid only for the speaker it is listed under.
export function isAiVoiceName(persona: AiVoicePersona, value: unknown): value is AiVoiceName {
  return AI_VOICE_OPTIONS[persona].some((option) => option.name === value);
}

export function loadAiVoicePreferences(): AiVoicePreferences {
  const picked: AiVoicePreferences = { ...AI_VOICE_NAMES };
  if (typeof window === "undefined") return picked;
  try {
    const saved = JSON.parse(window.localStorage.getItem(AI_VOICE_PREFERENCES_KEY) ?? "{}") as Record<string, unknown>;
    if (isAiVoiceName("irony", saved["irony"])) picked.irony = saved["irony"];
    if (isAiVoiceName("kaleb", saved["kaleb"])) picked.kaleb = saved["kaleb"];
  } catch {
    // A blocked or damaged store keeps the starting voices.
  }
  return picked;
}

export function saveAiVoicePreferences(preferences: AiVoicePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_VOICE_PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // The pick still applies until the room is reloaded.
  }
}

export function isAiVoicePersona(value: unknown): value is AiVoicePersona {
  return value === "irony" || value === "kaleb";
}

// Separate cache identity: these clips never stand in for the branded voices.
export function aiVoiceCachePrefix(persona: AiVoicePersona, voice: AiVoiceName = AI_VOICE_NAMES[persona]): string {
  return `ai-voice-clip:${persona}:${AI_VOICE_MODEL}:${voice}:${AI_VOICE_REVISION}`;
}

export function cleanSpeechText(text: string): string {
  return text
    .replace(/\[SFX:[^\]]*\]/gi, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
}
