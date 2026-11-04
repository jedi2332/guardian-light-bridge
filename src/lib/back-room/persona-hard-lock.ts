// Runtime integrity check for the currently approved persona versions.
// Intentional prompt changes update the matching hash; unintended drift still
// fails closed before a request reaches the AI gateway.
//
// The approved models remain google/gemini-3-flash-preview for both personas.

export const LOCKED_IRONY_MODEL = "google/gemini-3-flash-preview" as const;
export const LOCKED_KALEB_MODEL = "google/gemini-3-flash-preview" as const;

export const LOCKED_IRONY_PROMPT_HASH =
  "54fe50cef38788585795fb7798e819536e2f494f7c77b847178e51458ccadabb";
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