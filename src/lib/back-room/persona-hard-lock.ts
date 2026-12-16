// Runtime integrity check for the exact frozen persona snapshots.
// Preserve these original hashes; drift fails closed before reaching the gateway.
//
// The approved models remain google/gemini-3-flash-preview for both personas.

export const LOCKED_IRONY_MODEL = "google/gemini-3-flash-preview" as const;
export const LOCKED_KALEB_MODEL = "google/gemini-3-flash-preview" as const;

// Irony's active prompt is the 2026-12-15 snapshot Jed ordered. The hash of her
// 2026-06-30 backup is kept so the backup can still be verified.
export const LOCKED_IRONY_PROMPT_HASH =
  "87d5e6efd35bc92c174a107159a4dd9e6fa597fab4af77069c5c68ae95826d56";
export const IRONY_BACKUP_PROMPT_HASH_2026_06_30 =
  "cdebbe5452f4d35fb0780f1f8bbc8e288334a68a4b55b6fbfac5425844272409";
// Kaleb's active prompt is the 2026-12-16 snapshot Jed ordered; his 2026-06-30
// backup hash is kept the same way.
export const LOCKED_KALEB_PROMPT_HASH =
  "92f548c363f2eae819abe81980cfb4c1a3239b636631a670ff6ce1a217bd0132";
export const KALEB_BACKUP_PROMPT_HASH_2026_06_30 =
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