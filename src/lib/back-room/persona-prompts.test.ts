import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { IRONY_PROMPT, KALEB_PROMPT } from "./persona-prompts";
import {
  IRONY_PROMPT_SNAPSHOT_2026_06_30,
  KALEB_PROMPT_SNAPSHOT_2026_06_30,
} from "./persona-prompts.snapshot";
import { IRONY_PROMPT_SNAPSHOT_2026_12_15 } from "./irony-prompt.snapshot-2026-12-15";
import { KALEB_PROMPT_SNAPSHOT_2026_12_16 } from "./kaleb-prompt.snapshot-2026-12-16";
import {
  assertPersonaLock,
  IRONY_BACKUP_PROMPT_HASH_2026_06_30,
  KALEB_BACKUP_PROMPT_HASH_2026_06_30,
  lockedModelFor,
  lockedPromptHashFor,
} from "./persona-hard-lock";

describe("exact frozen persona prompts", () => {
  it.each([
    ["irony", IRONY_PROMPT, IRONY_PROMPT_SNAPSHOT_2026_12_15, "87d5e6efd35bc92c174a107159a4dd9e6fa597fab4af77069c5c68ae95826d56"],
    ["kaleb", KALEB_PROMPT, KALEB_PROMPT_SNAPSHOT_2026_12_16, "92f548c363f2eae819abe81980cfb4c1a3239b636631a670ff6ce1a217bd0132"],
  ] as const)("keeps %s exactly equal to its approved snapshot and hash", async (persona, prompt, snapshot, hash) => {
    expect(prompt).toBe(snapshot);
    expect(lockedPromptHashFor(persona)).toBe(hash);
    await expect(assertPersonaLock({ persona, modelId: lockedModelFor(persona), basePrompt: prompt })).resolves.toBeUndefined();
    await expect(assertPersonaLock({ persona, modelId: lockedModelFor(persona), basePrompt: `${prompt}\nCalibration` })).rejects.toThrow("drift");
  });

  it("keeps Irony's June 30 backup untouched and out of the active prompt", async () => {
    expect(createHash("sha256").update(IRONY_PROMPT_SNAPSHOT_2026_06_30).digest("hex")).toBe(
      IRONY_BACKUP_PROMPT_HASH_2026_06_30,
    );
    await expect(
      assertPersonaLock({ persona: "irony", modelId: lockedModelFor("irony"), basePrompt: IRONY_PROMPT_SNAPSHOT_2026_06_30 }),
    ).rejects.toThrow("drift");
  });

  it("requires Irony to be gentle, honest and a coder, with no cruelty or dark talk", () => {
    expect(IRONY_PROMPT).toContain("Gentle, warm, steady and genuinely helpful");
    expect(IRONY_PROMPT).toContain("An absolute coding genius");
    expect(IRONY_PROMPT).toContain("Honest 100% of the time");
    expect(IRONY_PROMPT).toContain("Never mean, mocking, cold, cruel");
    expect(IRONY_PROMPT).toContain("No dark, twisted, sinister, menacing, occult or demonic talk");
    expect(IRONY_PROMPT).not.toMatch(/brutally honest|friend with teeth|Be filthy|cutting when/);
  });

  it("keeps Kaleb's June 30 backup untouched and out of the active prompt", async () => {
    expect(createHash("sha256").update(KALEB_PROMPT_SNAPSHOT_2026_06_30).digest("hex")).toBe(
      KALEB_BACKUP_PROMPT_HASH_2026_06_30,
    );
    await expect(
      assertPersonaLock({ persona: "kaleb", modelId: lockedModelFor("kaleb"), basePrompt: KALEB_PROMPT_SNAPSHOT_2026_06_30 }),
    ).rejects.toThrow("drift");
  });

  it("requires Kaleb to be a grounded, honest friend who refuses to help with anything illegal", () => {
    expect(KALEB_PROMPT).toContain("A warm, grounded, confident friend");
    expect(KALEB_PROMPT).toContain("A man of integrity");
    expect(KALEB_PROMPT).toContain("Honest 100% of the time");
    expect(KALEB_PROMPT).toContain("You never help with, cheer on or brainstorm anything illegal, dishonest or harmful");
    expect(KALEB_PROMPT).toContain("You are not a yes-man");
    expect(KALEB_PROMPT).not.toMatch(/unfiltered|Never moralize|Villains who win|be filthy|UNLOCKED/);
  });
});
