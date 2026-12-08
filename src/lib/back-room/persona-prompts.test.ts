import { describe, expect, it } from "vitest";
import { IRONY_PROMPT, KALEB_PROMPT } from "./persona-prompts";
import {
  IRONY_PROMPT_SNAPSHOT_2026_06_30,
  KALEB_PROMPT_SNAPSHOT_2026_06_30,
} from "./persona-prompts.snapshot";
import { assertPersonaLock, lockedModelFor, lockedPromptHashFor } from "./persona-hard-lock";

describe("exact frozen persona restoration", () => {
  it.each([
    ["irony", IRONY_PROMPT, IRONY_PROMPT_SNAPSHOT_2026_06_30, "cdebbe5452f4d35fb0780f1f8bbc8e288334a68a4b55b6fbfac5425844272409"],
    ["kaleb", KALEB_PROMPT, KALEB_PROMPT_SNAPSHOT_2026_06_30, "1d39bed89e17019ef447d9eb9131b656dbb674f9bda2a4b1541d1f57a8a8d100"],
  ] as const)("keeps %s exactly equal to the original snapshot and hash", async (persona, prompt, snapshot, hash) => {
    expect(prompt).toBe(snapshot);
    expect(lockedPromptHashFor(persona)).toBe(hash);
    await expect(assertPersonaLock({ persona, modelId: lockedModelFor(persona), basePrompt: prompt })).resolves.toBeUndefined();
    await expect(assertPersonaLock({ persona, modelId: lockedModelFor(persona), basePrompt: `${prompt}\nCalibration` })).rejects.toThrow("drift");
  });
});