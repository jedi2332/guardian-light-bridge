import { SPEECH_MODEL_KEY } from "./speech-options";

// Free built-in device voice. This is an explicit, labeled choice in the Voice
// menu, never an automatic fallback for a failed branded-voice request.
// "lovable" is Lovable AI speech: paid with Lovable credits, only when picked.
export type VoiceEngine = "browser" | "elevenlabs" | "lovable";
export type BrowserVoicePersona = "kaleb" | "irony";
export type BrowserVoiceProfile = {
  voiceURI: string;
  pitch: number;
  rate: number;
};
export type BrowserVoicePreferences = Record<BrowserVoicePersona, BrowserVoiceProfile>;
export type DeviceVoiceOption = Pick<SpeechSynthesisVoice, "name" | "lang" | "voiceURI">;

export const VOICE_ENGINE_KEY = "war-room:voice-engine:v1";
export const BROWSER_VOICE_KEY = "war-room:browser-voices:v1";
export const BRANDED_VOICE_RETURN_AT = Date.parse("2026-12-24T00:00:00-07:00");
const BRANDED_VOICE_RETURN_KEY = "war-room:voice-auto-return:2026-12-24";

// Irony's starting point is bright and conversational rather than childlike.
// The phone still supplies the underlying voice, so this cannot clone Jessica.
export const DEFAULT_BROWSER_VOICE_PREFERENCES: BrowserVoicePreferences = {
  kaleb: { voiceURI: "", pitch: 0.85, rate: 1 },
  irony: { voiceURI: "", pitch: 1.08, rate: 1.02 },
};

export function browserVoiceAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

export function isVoiceEngine(value: unknown): value is VoiceEngine {
  return value === "browser" || value === "elevenlabs" || value === "lovable";
}

// Jed asked on 2026-12-14 for the free voice to actually take over: this phone
// had stayed on paid speech. One-time move back to Free; a later pick sticks.
const FREE_VOICE_RESET_KEY = "war-room:voice-free-reset:2026-12-14";

// Jed ordered on 2026-12-16 that the Lovable AI voices be put in this room,
// because his screen has no free voice. One-time move from Free to Lovable AI;
// an ElevenLabs pick is left alone and a later Free pick sticks. The switch is
// marked "auto" until Jed picks a voice himself, so the December 24 return to
// the real voices he approved still happens.
export const LOVABLE_VOICE_SWITCH_KEY = "war-room:voice-lovable-switch:2026-12-16";

export function saveVoiceEnginePick(engine: VoiceEngine): void {
  window.localStorage.setItem(VOICE_ENGINE_KEY, engine);
  window.localStorage.setItem(LOVABLE_VOICE_SWITCH_KEY, "done");
}

// Free is the default everywhere. Paid speech is never chosen for Jed: a device
// without a built-in voice stays silent on Free and says so, rather than
// quietly spending credits.
export function loadVoiceEngine(now = Date.now()): VoiceEngine {
  if (typeof window === "undefined") return "browser";
  try {
    if (window.localStorage.getItem(FREE_VOICE_RESET_KEY) !== "done") {
      window.localStorage.setItem(FREE_VOICE_RESET_KEY, "done");
      if (now < BRANDED_VOICE_RETURN_AT) window.localStorage.setItem(VOICE_ENGINE_KEY, "browser");
    }
    if (window.localStorage.getItem(LOVABLE_VOICE_SWITCH_KEY) === null) {
      const stays = window.localStorage.getItem(VOICE_ENGINE_KEY) === "elevenlabs" || now >= BRANDED_VOICE_RETURN_AT;
      window.localStorage.setItem(LOVABLE_VOICE_SWITCH_KEY, stays ? "done" : "auto");
      if (!stays) window.localStorage.setItem(VOICE_ENGINE_KEY, "lovable");
    }
    const saved = window.localStorage.getItem(VOICE_ENGINE_KEY);
    const switchedForHim = saved === "lovable" && window.localStorage.getItem(LOVABLE_VOICE_SWITCH_KEY) === "auto";
    const returnAlreadyHandled = window.localStorage.getItem(BRANDED_VOICE_RETURN_KEY) === "done";
    // Jed approved this one-time paid-speech return on 2026-12-07. Merely
    // loading the room does not synthesize audio or probe the credit balance.
    if ((saved === null || saved === "browser" || switchedForHim) && now >= BRANDED_VOICE_RETURN_AT && !returnAlreadyHandled) {
      window.localStorage.setItem(BRANDED_VOICE_RETURN_KEY, "done");
      window.localStorage.setItem(LOVABLE_VOICE_SWITCH_KEY, "done");
      window.localStorage.setItem(VOICE_ENGINE_KEY, "elevenlabs");
      window.localStorage.setItem(SPEECH_MODEL_KEY, "turbo");
      return "elevenlabs";
    }
    return isVoiceEngine(saved) ? saved : "browser";
  } catch {
    return "browser";
  }
}

function boundedNumber(value: unknown, fallback: number, minimum: number, maximum: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : fallback;
}

function browserVoiceProfile(value: unknown, fallback: BrowserVoiceProfile): BrowserVoiceProfile {
  if (!value || typeof value !== "object") return { ...fallback };
  const candidate = value as Record<string, unknown>;
  return {
    voiceURI: typeof candidate.voiceURI === "string" ? candidate.voiceURI.slice(0, 500) : "",
    pitch: boundedNumber(candidate.pitch, fallback.pitch, 0.5, 1.5),
    rate: boundedNumber(candidate.rate, fallback.rate, 0.5, 2),
  };
}

export function loadBrowserVoicePreferences(): BrowserVoicePreferences {
  const defaults = {
    kaleb: { ...DEFAULT_BROWSER_VOICE_PREFERENCES.kaleb },
    irony: { ...DEFAULT_BROWSER_VOICE_PREFERENCES.irony },
  };
  if (typeof window === "undefined") return defaults;
  try {
    const saved = window.localStorage.getItem(BROWSER_VOICE_KEY);
    if (!saved) return defaults;
    const parsed = JSON.parse(saved) as Record<string, unknown>;
    return {
      kaleb: browserVoiceProfile(parsed.kaleb, defaults.kaleb),
      irony: browserVoiceProfile(parsed.irony, defaults.irony),
    };
  } catch {
    return defaults;
  }
}

export function saveBrowserVoicePreferences(preferences: BrowserVoicePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BROWSER_VOICE_KEY, JSON.stringify(preferences));
  } catch {
    // A full or blocked store must not prevent the controls from working now.
  }
}

const FEMALE_HINT = /female|woman|samantha|zira|jenny|aria|ava|allison|susan|victoria|karen|michelle|sfg|tpf|tpc|iob|iog/i;
const MALE_HINT = /\bmale\b|\bman\b|david|guy|alex|daniel|fred|aaron|tom|mark|iom|tpd|msp|sfb/i;

let waitedForVoices = false;

async function deviceVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length || waitedForVoices) return now;
  return new Promise((resolve) => {
    const done = () => {
      // Wait for the voice list only once, so there is no gap between speakers.
      waitedForVoices = true;
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 800);
  });
}

export async function listBrowserVoices(): Promise<DeviceVoiceOption[]> {
  if (!browserVoiceAvailable()) return [];
  const voices = await deviceVoices();
  return voices.map(({ name, lang, voiceURI }) => ({ name, lang, voiceURI }));
}

function pickVoice(
  voices: SpeechSynthesisVoice[],
  persona: BrowserVoicePersona,
  voiceURI: string,
) {
  const selected = voiceURI ? voices.find((voice) => voice.voiceURI === voiceURI) : undefined;
  if (selected) return selected;
  const american = voices.filter((voice) => /^en[-_]US/i.test(voice.lang));
  const pool = american.length ? american : voices.filter((voice) => /^en/i.test(voice.lang));
  const want = persona === "irony" ? FEMALE_HINT : MALE_HINT;
  const avoid = persona === "irony" ? MALE_HINT : FEMALE_HINT;
  return (
    pool.find((voice) => want.test(voice.name) && !avoid.test(voice.name)) ??
    pool.find((voice) => !avoid.test(voice.name)) ??
    pool[0] ??
    null
  );
}

// Short pieces: some browsers cut off a single long utterance.
export function speechChunks(text: string, limit = 220): string[] {
  const sentences = text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > limit) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export const DEVICE_VOICE_SILENT = "Device voice silent";
export const SILENT_VOICE_TIMEOUT_MS = 4000;

export async function speakWithBrowser(
  persona: BrowserVoicePersona,
  text: string,
  signal: AbortSignal,
  preferences: BrowserVoicePreferences = loadBrowserVoicePreferences(),
): Promise<void> {
  if (!browserVoiceAvailable()) throw new Error("Device voice unavailable");
  signal.throwIfAborted();
  const synth = window.speechSynthesis;
  const profile = preferences[persona];
  const voice = pickVoice(await deviceVoices(), persona, profile.voiceURI);
  signal.throwIfAborted();
  // Android drops the next line when cancel() runs with nothing playing, and
  // can sit paused after the screen locks.
  if (synth.speaking || synth.pending) synth.cancel();
  synth.resume?.();
  for (const chunk of speechChunks(text)) {
    await new Promise<void>((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = "en-US";
      }
      // Each persona keeps its own voice, pitch and pace on the free engine.
      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      let started = false;
      // Some screens (in-app previews) expose the speech API but never speak.
      // Report that instead of showing "Stop" forever over silence.
      const watchdog = setTimeout(() => {
        if (started || synth.speaking) return;
        signal.removeEventListener("abort", abort);
        synth.cancel();
        reject(new Error(DEVICE_VOICE_SILENT));
      }, SILENT_VOICE_TIMEOUT_MS);
      const abort = () => {
        clearTimeout(watchdog);
        synth.cancel();
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal.addEventListener("abort", abort, { once: true });
      utterance.onstart = () => {
        started = true;
        clearTimeout(watchdog);
      };
      utterance.onend = () => {
        clearTimeout(watchdog);
        signal.removeEventListener("abort", abort);
        resolve();
      };
      utterance.onerror = (event) => {
        clearTimeout(watchdog);
        signal.removeEventListener("abort", abort);
        if (event.error === "interrupted" || event.error === "canceled") {
          reject(new DOMException("Aborted", "AbortError"));
        } else if (event.error === "not-allowed") {
          // The phone wants a tap first; the Hear button stays ready for one.
          reject(new DOMException("Tap needed", "NotAllowedError"));
        } else {
          reject(new Error("Device voice failed"));
        }
      };
      synth.speak(utterance);
    });
  }
}
