import { describe, expect, it, vi } from "vitest";
import { IRONY_VOICE_LOCK, KALEB_VOICE_LOCK } from "./persona-voice.lock";
import {
  HIGH_QUALITY_MODEL,
  LOWER_COST_MODEL,
  RILEY_VOICE,
  legacyVoiceCachePrefixes,
  loadSpeechPreferences,
  speechProfile,
  voiceCachePrefix,
} from "./speech-options";

describe("selectable speech profiles", () => {
  it("uses full v4 with each persona's locked voice and compatible controls", () => {
    for (const [persona, lock] of [
      ["kaleb", KALEB_VOICE_LOCK],
      ["irony", IRONY_VOICE_LOCK],
    ] as const) {
      expect(speechProfile(persona, { mode: "original", calebVoice: "chris" })).toEqual({
        voiceId: lock.voiceId,
        model_id: HIGH_QUALITY_MODEL,
        voice_settings: {
          stability: lock.voice_settings.stability,
          similarity_boost: lock.voice_settings.similarity_boost,
        },
      });
    }
  });
  it("selects realistic half-price v4 Turbo without legacy v2 controls", () => {
    for (const persona of ["kaleb", "irony"] as const) {
      const profile = speechProfile(persona, { mode: "turbo", calebVoice: "chris" });
      expect(profile.model_id).toBe("eleven_v4_turbo");
      expect(profile.model_id).toBe(LOWER_COST_MODEL);
      expect(profile.voice_settings).not.toHaveProperty("style");
      expect(profile.voice_settings).not.toHaveProperty("speed");
      expect(profile.voice_settings).not.toHaveProperty("use_speaker_boost");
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
  it("versions v4 cache keys while retaining every previous lookup key", () => {
    const kalebOriginal = { mode: "original", calebVoice: "chris" } as const;
    const ironyOriginal = { mode: "original", calebVoice: "riley" } as const;
    expect(voiceCachePrefix("kaleb", kalebOriginal)).toBe(
      `tts-clip:kaleb:${HIGH_QUALITY_MODEL}:${KALEB_VOICE_LOCK.voiceId}`,
    );
    expect(legacyVoiceCachePrefixes("kaleb", kalebOriginal)).toEqual(["tts-clip:kaleb"]);
    expect(legacyVoiceCachePrefixes("irony", ironyOriginal)).toEqual([
      `tts-clip:irony:eleven_multilingual_v2:${IRONY_VOICE_LOCK.voiceId}`,
      "tts-clip:irony",
    ]);
    expect(legacyVoiceCachePrefixes("kaleb", { mode: "turbo", calebVoice: "chris" })).toEqual([
      `tts-clip:kaleb:eleven_flash_v2_5:${KALEB_VOICE_LOCK.voiceId}`,
      `tts-clip:kaleb:eleven_turbo_v2_5:${KALEB_VOICE_LOCK.voiceId}`,
    ]);
    const keys = ["original", "turbo"].flatMap((mode) =>
      ["chris", "riley"].map((calebVoice) =>
        voiceCachePrefix("kaleb", { mode, calebVoice } as Parameters<typeof voiceCachePrefix>[1]),
      ),
    );
    expect(new Set(keys).size).toBe(4);
  });
  it("defaults to realistic half-price synthesis even when browser storage is blocked", () => {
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
