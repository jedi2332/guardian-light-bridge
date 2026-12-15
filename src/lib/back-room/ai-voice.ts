// Lovable AI voice: a third, explicitly picked speech engine. It uses Lovable
// credits, works on screens with no built-in voice, and is not Sophie or Caleb.
export const AI_VOICE_MODEL = "google/gemini-3.8-flash-tts" as const;
export const AI_VOICE_PROVIDER = "lovable";
export const AI_VOICE_REVISION = "lovable-ai-2026-12-15-v1";
export const AI_VOICE_NAMES = { irony: "Zephyr", kaleb: "Achird" } as const;
export type AiVoicePersona = keyof typeof AI_VOICE_NAMES;

export function isAiVoicePersona(value: unknown): value is AiVoicePersona {
  return value === "irony" || value === "kaleb";
}

// Separate cache identity: these clips never stand in for the branded voices.
export function aiVoiceCachePrefix(persona: AiVoicePersona): string {
  return `ai-voice-clip:${persona}:${AI_VOICE_MODEL}:${AI_VOICE_NAMES[persona]}:${AI_VOICE_REVISION}`;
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
