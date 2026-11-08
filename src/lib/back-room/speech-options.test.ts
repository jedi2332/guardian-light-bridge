import { describe, expect, it, vi } from "vitest";
import { IRONY_VOICE_LOCK, KALEB_VOICE_LOCK } from "./persona-voice.lock";
import {
  LOWER_COST_MODEL,
  RILEY_VOICE,
  loadSpeechPreferences,
  speechProfile,
  voiceCachePrefix,
} from "./speech-options";

describe("selectable speech profiles", () => {
  it("retains the exact original profiles for both personas", () => {
    for (const [persona, lock] of [
      ["kaleb", KALEB_VOICE_LOCK],
      ["irony", IRONY_VOICE_LOCK],
    ] as const) {
      expect(speechProfile(persona, { mode: "original", calebVoice: "chris" })).toEqual({
        voiceId: lock.voiceId,
        model_id: lock.model_id,
        voice_settings: lock.voice_settings,
      });
    }
  });
  it("selects the lower-cost synthesis model for both personas without increasing speed", () => {
    for (const persona of ["kaleb", "irony"] as const) {
      const profile = speechProfile(persona, { mode: "turbo", calebVoice: "chris" });
      expect(profile.model_id).toBe(LOWER_COST_MODEL);
      expect(profile.voice_settings.speed).toBe(1);
    }
  });
  it("lets Caleb use Riley without changing Irony's selected voice", () => {
    expect(speechProfile("kaleb", { mode: "turbo", calebVoice: "riley" }).voiceId).toBe(
      RILEY_VOICE.voiceId,
    );
    expect(speechProfile("irony", { mode: "turbo", calebVoice: "riley" }).voiceId).toBe(
      IRONY_VOICE_LOCK.voiceId,
    );
  });
  it("preserves legacy Original cache keys while separating models and Caleb voices", () => {
    expect(voiceCachePrefix("kaleb", { mode: "original", calebVoice: "chris" })).toBe(
      "tts-clip:kaleb",
    );
    expect(voiceCachePrefix("irony", { mode: "original", calebVoice: "riley" })).toBe(
      "tts-clip:irony",
    );
    const keys = ["original", "turbo"].flatMap((mode) =>
      ["chris", "riley"].map((calebVoice) =>
        voiceCachePrefix("kaleb", { mode, calebVoice } as Parameters<typeof voiceCachePrefix>[1]),
      ),
    );
    expect(new Set(keys).size).toBe(4);
  });
  it("defaults to lower-cost synthesis even when browser storage is blocked", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("blocked");
      },
    });
    try {
      expect(loadSpeechPreferences()).toEqual({ mode: "turbo", calebVoice: "chris" });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
