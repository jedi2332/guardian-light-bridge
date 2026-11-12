import { describe, expect, it, vi } from "vitest";
import { IRONY_VOICE_LOCK, KALEB_VOICE_LOCK } from "./persona-voice.lock";
import {
  CALEB_VOICE_KEY,
  CALEB_VOICE_OPTIONS,
  HIGH_QUALITY_MODEL,
  LOWER_COST_MODEL,
  RILEY_VOICE,
  SPEECH_MODEL_KEY,
  VOICE_PROFILE_REVISION,
  legacyVoiceCachePrefixes,
  loadSpeechPreferences,
  speechProfile,
  speechRequest,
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

  it("keeps Chris and the approved American conversational choices", () => {
    expect(Object.keys(CALEB_VOICE_OPTIONS)).toEqual([
      "chris", "riley", "skyler", "sarah", "river", "forge-riley",
    ]);
    expect("lily" in CALEB_VOICE_OPTIONS).toBe(false);
    expect("matilda" in CALEB_VOICE_OPTIONS).toBe(false);
    expect("alice" in CALEB_VOICE_OPTIONS).toBe(false);
  });

  it("gives Skyler Sophie's adult voice family with independent delivery, not a child voice", () => {
    const preferences = { mode: "turbo", calebVoice: "skyler" } as const;
    const skyler = speechProfile("kaleb", preferences);
    expect(skyler.voiceId).toBe("cgSgspJ2msm6clMCkdW9");
    expect(skyler.voice_settings).toEqual({ stability: 0.35, similarity_boost: 0.8 });
    const sophie = speechProfile("irony", preferences);
    expect(sophie).toEqual(speechProfile("irony", { mode: "turbo", calebVoice: "chris" }));
    expect(skyler.voice_settings).not.toEqual(sophie.voice_settings);
    expect(voiceCachePrefix("kaleb", preferences)).toContain("skyler-adult-sister-2026-11-11-v1");
    expect(voiceCachePrefix("kaleb", preferences)).not.toBe(voiceCachePrefix("irony", preferences));
    expect(legacyVoiceCachePrefixes("kaleb", preferences)).toEqual([]);
  });

  it("restores Skyler from the existing saved voice preference", () => {
    vi.stubGlobal("window", {
      localStorage: { getItem: (key: string) => key === CALEB_VOICE_KEY ? "skyler" : "turbo" },
    });
    try {
      expect(loadSpeechPreferences()).toEqual({ mode: "turbo", calebVoice: "skyler" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("replaces Riley with Riot's Sarah voice and independent tuning without changing locked voices", () => {
    const riley = speechProfile("kaleb", { mode: "turbo", calebVoice: "riley" });
    expect(riley.voiceId).toBe(RILEY_VOICE.voiceId);
    expect(riley.voiceId).toBe("EXAVITQu4vr4xnSDxMaL");
    expect(riley.voice_settings).toEqual({ stability: 0.4, similarity_boost: 0.8 });
    expect(speechProfile("kaleb", { mode: "turbo", calebVoice: "sarah" }).voice_settings).toEqual({ stability: 0.35, similarity_boost: 0.85 });
    expect(speechProfile("irony", { mode: "turbo", calebVoice: "riley" }).voiceId).toBe(
      IRONY_VOICE_LOCK.voiceId,
    );
    expect(speechProfile("kaleb", { mode: "turbo", calebVoice: "chris" }).voice_settings).toEqual({
      stability: KALEB_VOICE_LOCK.voice_settings.stability,
      similarity_boost: KALEB_VOICE_LOCK.voice_settings.similarity_boost,
    });
  });

  it("moves a retired saved voice to Riley instead of silently switching to Chris", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => (key === CALEB_VOICE_KEY ? "lily" : "turbo"),
      },
    });
    try {
      expect(loadSpeechPreferences()).toEqual({ mode: "turbo", calebVoice: "riley" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("versions cache identity by model, voice, revision, tone and effective settings", () => {
    const prefix = voiceCachePrefix("kaleb", { mode: "turbo", calebVoice: "riley" });
    expect(prefix).toContain("eleven_v4_turbo");
    expect(prefix).toContain(RILEY_VOICE.voiceId);
    expect(prefix).toContain("riot-husky-conversational-2026-11-11-v1");
    expect(prefix).toContain("riot-husky-punchy");
    expect(prefix).toContain("stability-0.4:similarity-0.8");
    expect(voiceCachePrefix("irony", { mode: "turbo", calebVoice: "riley" })).toContain(VOICE_PROFILE_REVISION);
    expect(prefix).not.toBe(voiceCachePrefix("kaleb", { mode: "turbo", calebVoice: "sarah" }));
    expect(prefix).not.toBe(voiceCachePrefix("kaleb", { mode: "original", calebVoice: "riley" }));
  });

  it("does not let retuned selectable voices replay any stale profile clips", () => {
    expect(legacyVoiceCachePrefixes("kaleb", { mode: "turbo", calebVoice: "riley" })).toEqual([]);
    expect(legacyVoiceCachePrefixes("kaleb", { mode: "original", calebVoice: "sarah" })).toEqual([]);
    expect(legacyVoiceCachePrefixes("kaleb", { mode: "turbo", calebVoice: "chris" })).toContain(
      `tts-clip:kaleb:eleven_v4_turbo:${KALEB_VOICE_LOCK.voiceId}`,
    );
    expect(legacyVoiceCachePrefixes("irony", { mode: "original", calebVoice: "riley" })).toEqual([
      `tts-clip:irony:${HIGH_QUALITY_MODEL}:${IRONY_VOICE_LOCK.voiceId}`,
      `tts-clip:irony:eleven_multilingual_v2:${IRONY_VOICE_LOCK.voiceId}`,
      "tts-clip:irony",
    ]);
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

  it("restores Forge Riley independently of the historical Riley selection", () => {
    const preferences = { mode: "forge", calebVoice: "forge-riley" } as const;
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => key === SPEECH_MODEL_KEY ? "forge" : "forge-riley",
      },
    });
    try {
      expect(loadSpeechPreferences()).toEqual(preferences);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(speechRequest("kaleb", preferences, "Ready to go?")).toEqual({
      voiceId: "hA4zGnmTwX2NQiTRMt7o",
      body: {
        text: "Ready to go?",
        model_id: "eleven_v4_turbo",
        voice_settings: { stability: 0.46, similarity_boost: 0.85 },
      },
    });
    expect(voiceCachePrefix("kaleb", preferences)).toContain("fantasy-forge-riley-v1");
    expect(legacyVoiceCachePrefixes("kaleb", preferences)).toEqual([]);
  });

  it("sends Forge delivery cues only to the selected branded voices and uses fresh clips", () => {
    const preferences = { mode: "forge", calebVoice: "chris" } as const;
    const normal = { mode: "turbo", calebVoice: "chris" } as const;
    expect(speechRequest("kaleb", preferences, "I’m Kaleb.").body).toEqual({
      text: "[warm, confident] I’m Caleb.",
      model_id: "eleven_v4_turbo",
      language_code: "en",
      apply_text_normalization: "auto",
      voice_settings: { stability: 0.5, similarity_boost: 0.9 },
    });
    expect(speechRequest("irony", preferences, "Hey, Jed.")).toMatchObject({
      voiceId: IRONY_VOICE_LOCK.voiceId,
      body: {
        text: "[bright, conversational] Hey, Jed.",
        voice_settings: { stability: 0.5, similarity_boost: 0.88 },
      },
    });
    expect(speechRequest("irony", preferences, "I’m sorry you’re hurt.").body).toMatchObject({
      text: "[gently] I’m sorry you’re hurt.",
      voice_settings: { stability: 0.65, similarity_boost: 0.88 },
    });
    expect(speechRequest("kaleb", normal, "I’m Kaleb.").body.text).toBe("I’m Kaleb.");
    for (const persona of ["kaleb", "irony"] as const) {
      expect(voiceCachePrefix(persona, preferences)).not.toBe(voiceCachePrefix(persona, normal));
      expect(legacyVoiceCachePrefixes(persona, preferences)).toEqual([]);
    }
  });
});
