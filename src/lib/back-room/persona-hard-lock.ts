// 🔒🔒 IRONY + KALEB PROMPT LOCK — exact frozen voice text.
//
// The model provider is intentionally configurable for self-hosting.
// These hashes protect the frozen persona prompts, independent of which
// locally hosted model serves them. Do not edit the prompt hashes unless
// Jed explicitly approves a persona-prompt change.

export const LOCKED_IRONY_PROMPT_HASH =
  "cdebbe5452f4d35fb0780f1f8bbc8e288334a68a4b55b6fbfac5425844272409";
export const LOCKED_KALEB_PROMPT_HASH =
  "1d39bed89e17019ef447d9eb9131b656dbb674f9bda2a4b1541d1f57a8a8d100";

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

// Verify that the base persona prompt still matches its frozen snapshot.
// The provider/model is selected by the self-hosted runtime configuration.
export async function assertPersonaPromptLock(opts: {
  persona: "irony" | "kaleb";
  basePrompt: string;
}): Promise<void> {
  const expectedHash =
    opts.persona === "irony"
      ? LOCKED_IRONY_PROMPT_HASH
      : LOCKED_KALEB_PROMPT_HASH;
  const actualHash = await sha256Hex(opts.basePrompt);
  if (actualHash !== expectedHash) {
    throw new PersonaLockViolation(
      `Persona prompt drift for ${opts.persona}: expected ${expectedHash}, got ${actualHash}`,
    );
  }
}
