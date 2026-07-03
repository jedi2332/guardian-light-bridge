// 🔒🔒 IRONY + KALEB HARD LOCK — 2026-07-02
//
// Jed explicitly locked the persona configuration in the exact state it was in
// on 2026-07-02 after restoring the voice-faithful model. From this point on:
//
//   - Irony's model MUST be google/gemini-3-flash-preview
//   - Kaleb's model MUST be google/gemini-3-flash-preview
//   - The IRONY_PROMPT text MUST hash to LOCKED_IRONY_PROMPT_HASH
//   - The KALEB_PROMPT text MUST hash to LOCKED_KALEB_PROMPT_HASH
//
// If any of those drift — even a single character in the prompt, or a swapped
// model id from `body.model`, a config toggle, a "safer" default, or a future
// helper — the chat handler THROWS before touching the AI gateway. No silent
// re-tuning, no coach-ified rewrites, no polite refusal drift, no credit burn.
//
// Do not edit these constants. Do not add an "override" flag. If Jed ever
// really wants to change the persona, he'll say so explicitly and the change
// starts by editing this file on purpose.

export const LOCKED_IRONY_MODEL = "google/gemini-3-flash-preview" as const;
export const LOCKED_KALEB_MODEL = "google/gemini-3-flash-preview" as const;

export const LOCKED_IRONY_PROMPT_HASH =
  "cdebbe5452f4d35fb0780f1f8bbc8e288334a68a4b55b6fbfac5425844272409";
export const LOCKED_KALEB_PROMPT_HASH =
  "1d39bed89e17019ef447d9eb9131b656dbb674f9bda2a4b1541d1f57a8a8d100";

export function lockedModelFor(persona: "irony" | "kaleb"): string {
  return persona === "irony" ? LOCKED_IRONY_MODEL : LOCKED_KALEB_MODEL;
}

export function lockedPromptHashFor(persona: "irony" | "kaleb"): string {
  return persona === "irony" ? LOCKED_IRONY_PROMPT_HASH : LOCKED_KALEB_PROMPT_HASH;
}

export class PersonaLockViolation extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersonaLockViolation";
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const view = new Uint8Array(digest);
  let out = "";
  for (let i = 0; i < view.length; i++) {
    out += view[i].toString(16).padStart(2, "0");
  }
  return out;
}

// Assert that (a) the model id we're about to send matches the lock, and
// (b) the base persona prompt still hashes to the locked value. Throws
// PersonaLockViolation on any mismatch. Call this in the chat handler
// immediately before the fetch to the AI gateway.
export async function assertPersonaLock(opts: {
  persona: "irony" | "kaleb";
  modelId: string;
  basePrompt: string;
}): Promise<void> {
  const expectedModel = lockedModelFor(opts.persona);
  if (opts.modelId !== expectedModel) {
    throw new PersonaLockViolation(
      `Persona model drift for ${opts.persona}: expected ${expectedModel}, got ${opts.modelId}`,
    );
  }
  const expectedHash = lockedPromptHashFor(opts.persona);
  const actualHash = await sha256Hex(opts.basePrompt);
  if (actualHash !== expectedHash) {
    throw new PersonaLockViolation(
      `Persona prompt drift for ${opts.persona}: expected ${expectedHash}, got ${actualHash}`,
    );
  }
}