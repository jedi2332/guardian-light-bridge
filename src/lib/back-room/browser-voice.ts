// Free built-in device voice. This is an explicit, labeled choice in the Voice
// menu, never an automatic fallback for a failed branded-voice request.
export type VoiceEngine = "browser" | "elevenlabs";
export const VOICE_ENGINE_KEY = "war-room:voice-engine:v1";

export function browserVoiceAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

export function isVoiceEngine(value: unknown): value is VoiceEngine {
  return value === "browser" || value === "elevenlabs";
}

// Free voice is the default wherever the device has one; paid speech is opt-in.
export function loadVoiceEngine(): VoiceEngine {
  if (!browserVoiceAvailable()) return "elevenlabs";
  try {
    const saved = window.localStorage.getItem(VOICE_ENGINE_KEY);
    return isVoiceEngine(saved) ? saved : "browser";
  } catch {
    return "browser";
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

function pickVoice(voices: SpeechSynthesisVoice[], persona: "kaleb" | "irony") {
  const american = voices.filter((v) => /^en[-_]US/i.test(v.lang));
  const pool = american.length ? american : voices.filter((v) => /^en/i.test(v.lang));
  const want = persona === "irony" ? FEMALE_HINT : MALE_HINT;
  const avoid = persona === "irony" ? MALE_HINT : FEMALE_HINT;
  return (
    pool.find((v) => want.test(v.name) && !avoid.test(v.name)) ??
    pool.find((v) => !avoid.test(v.name)) ??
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

export async function speakWithBrowser(
  persona: "kaleb" | "irony",
  text: string,
  signal: AbortSignal,
): Promise<void> {
  if (!browserVoiceAvailable()) throw new Error("Device voice unavailable");
  signal.throwIfAborted();
  const synth = window.speechSynthesis;
  const voice = pickVoice(await deviceVoices(), persona);
  signal.throwIfAborted();
  synth.cancel();
  for (const chunk of speechChunks(text)) {
    await new Promise<void>((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = "en-US";
      }
      // Keeps the two apart even on a phone that only has one voice.
      utterance.pitch = persona === "irony" ? 1.15 : 0.85;
      utterance.rate = 1;
      const abort = () => {
        synth.cancel();
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal.addEventListener("abort", abort, { once: true });
      utterance.onend = () => {
        signal.removeEventListener("abort", abort);
        resolve();
      };
      utterance.onerror = (event) => {
        signal.removeEventListener("abort", abort);
        if (event.error === "interrupted" || event.error === "canceled") {
          reject(new DOMException("Aborted", "AbortError"));
        } else {
          reject(new Error("Device voice failed"));
        }
      };
      synth.speak(utterance);
    });
  }
}
