// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROWSER_VOICE_KEY,
  BRANDED_VOICE_RETURN_AT,
  DEFAULT_BROWSER_VOICE_PREFERENCES,
  VOICE_ENGINE_KEY,
  loadBrowserVoicePreferences,
  loadVoiceEngine,
  saveVoiceEnginePick,
  saveBrowserVoicePreferences,
  speakWithBrowser,
  DEVICE_VOICE_SILENT,
  SILENT_VOICE_TIMEOUT_MS,
  speechChunks,
  type BrowserVoicePreferences,
} from "./browser-voice";
import { loadSpeechPreferences, SPEECH_MODEL_KEY } from "./speech-options";

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubDeviceVoice(speak = vi.fn()) {
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    addEventListener: vi.fn(),
    cancel: vi.fn(),
    speak,
  });
  vi.stubGlobal("SpeechSynthesisUtterance", class {
    text: string;
    constructor(text: string) {
      this.text = text;
    }
  });
}

describe("free voice and speech cost rules", () => {
  it("puts the room on Lovable AI once, as Jed ordered, never on ElevenLabs, then respects a Free pick", () => {
    expect("speechSynthesis" in window).toBe(false);
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("lovable");
    saveVoiceEnginePick("browser");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("browser");
  });

  it("still returns to the real voices on December 24 when the Lovable switch was not his own pick", () => {
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("lovable");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT)).toBe("elevenlabs");
  });

  it("moves a phone stuck on paid speech back to Free once, then respects a paid pick", () => {
    window.localStorage.setItem(VOICE_ENGINE_KEY, "elevenlabs");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).not.toBe("elevenlabs");
    window.localStorage.setItem(VOICE_ENGINE_KEY, "elevenlabs");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("elevenlabs");
  });

  it("keeps a picked Lovable AI voice, including after the December 24 return date", () => {
    loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1);
    saveVoiceEnginePick("lovable");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("lovable");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT + 1)).toBe("lovable");
  });

  it("moves a saved full-price selection to the half-price tier once", () => {
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadSpeechPreferences().mode).toBe("turbo");
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadSpeechPreferences().mode).toBe("original");
  });

  it("returns once on December 24 to real voices at the half-price tier, then respects Free", () => {
    stubDeviceVoice();
    loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1);
    saveVoiceEnginePick("browser");
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT - 1)).toBe("browser");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT)).toBe("elevenlabs");
    expect(loadSpeechPreferences().mode).toBe("turbo");
    window.localStorage.setItem(VOICE_ENGINE_KEY, "browser");
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadVoiceEngine(BRANDED_VOICE_RETURN_AT + 1000)).toBe("browser");
    expect(loadSpeechPreferences().mode).toBe("original");
  });

  it("saves independent phone voice, pitch and speed choices for both speakers", () => {
    const preferences: BrowserVoicePreferences = {
      kaleb: { voiceURI: "male-local", pitch: 0.92, rate: 0.96 },
      irony: { voiceURI: "female-local", pitch: 1.12, rate: 1.08 },
    };
    saveBrowserVoicePreferences(preferences);
    expect(loadBrowserVoicePreferences()).toEqual(preferences);
    expect(window.localStorage.getItem(BROWSER_VOICE_KEY)).toContain("female-local");
  });

  it("uses safe Sophie-sister defaults and bounds damaged saved values", () => {
    expect(loadBrowserVoicePreferences()).toEqual(DEFAULT_BROWSER_VOICE_PREFERENCES);
    window.localStorage.setItem(BROWSER_VOICE_KEY, JSON.stringify({
      irony: { voiceURI: "saved", pitch: 99, rate: -2 },
    }));
    expect(loadBrowserVoicePreferences()).toEqual({
      kaleb: DEFAULT_BROWSER_VOICE_PREFERENCES.kaleb,
      irony: { voiceURI: "saved", pitch: 1.5, rate: 0.5 },
    });
  });

  it("speaks every word of a long reply in short pieces", () => {
    const text = "One two three. ".repeat(60).trim();
    const chunks = speechChunks(text);
    expect(chunks.every((chunk) => chunk.length <= 220)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });

  it("uses the exact selected phone voice and custom sister tuning", async () => {
    const selected = {
      name: "Samantha",
      lang: "en-US",
      voiceURI: "samantha-local",
    } as SpeechSynthesisVoice;
    const spoken: Array<Record<string, unknown>> = [];
    class MockUtterance {
      text: string;
      voice: SpeechSynthesisVoice | null = null;
      lang = "";
      pitch = 1;
      rate = 1;
      onend: (() => void) | null = null;
      onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const speak = vi.fn((utterance: MockUtterance) => {
      spoken.push({
        text: utterance.text,
        voiceURI: utterance.voice?.voiceURI,
        pitch: utterance.pitch,
        rate: utterance.rate,
      });
      queueMicrotask(() => utterance.onend?.());
    });
    vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [selected],
      addEventListener: vi.fn(),
      cancel: vi.fn(),
      speak,
    });
    const preferences: BrowserVoicePreferences = {
      kaleb: { voiceURI: "", pitch: 0.85, rate: 1 },
      irony: { voiceURI: "samantha-local", pitch: 1.12, rate: 1.08 },
    };
    await speakWithBrowser("irony", "A bright sister hello.", new AbortController().signal, preferences);
    expect(spoken).toEqual([{
      text: "A bright sister hello.",
      voiceURI: "samantha-local",
      pitch: 1.12,
      rate: 1.08,
    }]);
  });
  it("reports a screen whose speech engine never speaks instead of hanging", async () => {
    vi.useFakeTimers();
    try {
      class MockUtterance {
        text: string;
        voice: SpeechSynthesisVoice | null = null;
        lang = "";
        pitch = 1;
        rate = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: { error: string }) => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      const cancel = vi.fn();
      vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
      vi.stubGlobal("speechSynthesis", {
        getVoices: () => [{ name: "Any", lang: "en-US", voiceURI: "any" }],
        addEventListener: vi.fn(),
        cancel,
        speak: vi.fn(),
        speaking: false,
        pending: false,
      });
      const result = speakWithBrowser("irony", "Hello.", new AbortController().signal).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(SILENT_VOICE_TIMEOUT_MS + 10);
      const error = await result;
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe(DEVICE_VOICE_SILENT);
      expect(cancel).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
