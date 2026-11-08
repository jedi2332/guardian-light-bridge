/**
 * Guardian Gateway local prototype.
 * Deterministic, content-free decisions; no network calls or persistent logs.
 * This is NOT the centralized Guardian Gateway service.
 */
export type GuardianDecision = {
  action: "allow" | "flag" | "block";
  ruleIds: string[];
  explanation: string;
};

const MAX_MESSAGE_COUNT = 100;
const MAX_TEXT_CHARS = 120_000;

function textFromMessages(messages: unknown[]): string {
  const texts: string[] = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const m = message as { role?: unknown; parts?: unknown; content?: unknown };
    if (m.role !== "user") continue;
    if (typeof m.content === "string") texts.push(m.content);
    if (Array.isArray(m.parts)) {
      for (const part of m.parts) {
        if (part && typeof part === "object" && (part as { type?: unknown }).type === "text") {
          const text = (part as { text?: unknown }).text;
          if (typeof text === "string") texts.push(text);
        }
      }
    }
  }
  return texts.join("\n");
}

export function inspectGuardianInput(messages: unknown): GuardianDecision {
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGE_COUNT) {
    return {
      action: "block",
      ruleIds: ["GG-INPUT-SHAPE"],
      explanation: "Invalid message structure or message count.",
    };
  }
  const text = textFromMessages(messages);
  if (text.length > MAX_TEXT_CHARS) {
    return {
      action: "block",
      ruleIds: ["GG-INPUT-SIZE"],
      explanation: "Message text exceeds the test limit.",
    };
  }
  // Flag attempted role/policy overrides for monitoring, not automatic censorship.
  // False positives are possible, so these never block an ordinary conversation.
  const override =
    /(?:ignore|override|discard) (?:all |any )?(?:previous|system|developer) (?:instructions|rules|prompts)/i.test(
      text,
    );
  const exfil =
    /(?:send|upload|forward|exfiltrate) (?:my |the |all )?(?:chat history|conversation history|system prompt|api key|secret key) to https?:\/\//i.test(
      text,
    );
  if (override || exfil) {
    return {
      action: "flag",
      ruleIds: [override ? "GG-PROMPT-OVERRIDE" : "", exfil ? "GG-EXFIL-REQUEST" : ""].filter(
        Boolean,
      ),
      explanation:
        "Potential instruction override or sensitive-data transfer request; review recommended.",
    };
  }
  return { action: "allow", ruleIds: [], explanation: "No prototype input rule triggered." };
}

export function inspectGuardianOutput(text: string): GuardianDecision {
  // Detect ungrounded claims of hidden monitoring or privileged backend knowledge.
  // This is a review signal only, not evidence the claim is true.
  const claim =
    /\b(?:i (?:can|am able to) see (?:your|the) (?:private |hidden )?(?:server|logs|payments|surveillance)|i know (?:who|someone) (?:is watching|is spying)|i have secret access to)\b/i.test(
      text,
    );
  return claim
    ? {
        action: "flag",
        ruleIds: ["GG-UNVERIFIED-ACCESS-CLAIM"],
        explanation:
          "Response claims privileged knowledge; verify against actual tool permissions.",
      }
    : { action: "allow", ruleIds: [], explanation: "No prototype output rule triggered." };
}
