// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { loadVoiceEngine, speechChunks } from "./browser-voice";
import { loadSpeechPreferences, SPEECH_MODEL_KEY } from "./speech-options";

describe("free voice and speech cost rules", () => {
  it("keeps paid speech when the device has no built-in voice", () => {
    expect("speechSynthesis" in window).toBe(false);
    expect(loadVoiceEngine()).toBe("elevenlabs");
  });

  it("moves a saved full-price selection to the half-price tier once", () => {
    window.localStorage.clear();
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadSpeechPreferences().mode).toBe("turbo");
    window.localStorage.setItem(SPEECH_MODEL_KEY, "original");
    expect(loadSpeechPreferences().mode).toBe("original");
  });

  it("speaks every word of a long reply in short pieces", () => {
    const text = "One two three. ".repeat(60).trim();
    const chunks = speechChunks(text);
    expect(chunks.every((chunk) => chunk.length <= 220)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });
});
