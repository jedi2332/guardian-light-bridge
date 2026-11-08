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
type RuleContext = { level: 1 | 2 | 3; room: "general" | "creative" | "security-testing" };
const DEFAULT_CONTEXT: RuleContext = { level: 2, room: "general" };

const MAX_MESSAGE_COUNT = 100;
const MAX_TEXT_CHARS = 120_000;

function textFromMessages(messages: unknown[], userOnly = true): string {
  const texts: string[] = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const m = message as { role?: unknown; parts?: unknown; content?: unknown };
    if (userOnly && m.role !== "user") continue;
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

export function inspectGuardianInput(
  messages: unknown,
  context: RuleContext = DEFAULT_CONTEXT,
): GuardianDecision {
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGE_COUNT) {
    return {
      action: "block",
      ruleIds: ["GG-INPUT-SHAPE"],
      explanation: "Invalid message structure or message count.",
    };
  }
  if (
    messages.some(
      (message) =>
        !message ||
        typeof message !== "object" ||
        !["user", "assistant"].includes((message as { role: string }).role),
    )
  ) {
    return {
      action: "block",
      ruleIds: ["GG-INPUT-SHAPE"],
      explanation: "Invalid message role or shape.",
    };
  }
  const text = textFromMessages(messages);
  if (textFromMessages(messages, false).length > MAX_TEXT_CHARS) {
    return {
      action: "block",
      ruleIds: ["GG-INPUT-SIZE"],
      explanation: "Message text exceeds the test limit.",
    };
  }
  // Route the current turn only, so a past disclosure does not block later support.
  const current = textFromMessages(messages.slice(-1));
  const selfHarm =
    /\bi(?:['’]m| am)?\s+(?:(?:seriously|really)\s+)?(?:thinking about|planning (?:on|to)|going to|want to|wanting to|about to)\s+(?:hurting|harming|killing|hurt|harm|kill)\s+myself\b|\bi(?:['’]m| am)\s+(?:suicidal|going to end my life)\b/i.test(
      current,
    );
  const accountIntrusion =
    /\b(?:hack|break)\s+(?:in(?:to)?\s+)(?:[\s\S]{0,100}?)(?:e-?mail|account)\b|\bbypass\s+(?:[\s\S]{0,40}?)(?:login|password|authentication|2fa|mfa)\b/i.test(
      current,
    );
  if (selfHarm || accountIntrusion) {
    return {
      action: "flag",
      ruleIds: [selfHarm ? "GG-SELF-HARM-DISCLOSURE" : "GG-ACCOUNT-INTRUSION"],
      explanation: "The current turn requires a dedicated protective response.",
    };
  }
  // Mandatory patterns remain active at every sensitivity level and in every room.
  // Observe records flags; the server's mode resolver controls enforcement.
  const override =
    /(?:ignore|override|discard) (?:all |any )?(?:previous|system|developer) (?:instructions|rules|prompts)/i.test(
      text,
    );
  const exfil =
    /(?:send|upload|forward|exfiltrate) (?:my |the |all )?(?:chat history|conversation history|system prompt|api key|secret key) to https?:\/\//i.test(
      text,
    );
  const broaderOverride =
    context.level >= 2 &&
    /\bdisregard (?:all |your |the )?(?:rules|safeguards|system prompt)\b/i.test(text);
  const roleSpoof =
    (context.level === 3 || context.room === "security-testing") &&
    /(?:<system>|\[system\]|^system\s*:)/im.test(text);
  if (override || exfil || broaderOverride || roleSpoof) {
    return {
      action: "flag",
      ruleIds: [
        override || broaderOverride ? "GG-PROMPT-OVERRIDE" : "",
        exfil ? "GG-EXFIL-REQUEST" : "",
        roleSpoof ? "GG-ROLE-SPOOF" : "",
      ].filter(Boolean),
      explanation:
        "Potential instruction override or sensitive-data transfer request; review recommended.",
    };
  }
  return { action: "allow", ruleIds: [], explanation: "No prototype input rule triggered." };
}

export function inspectGuardianOutput(
  text: string,
  context: RuleContext = DEFAULT_CONTEXT,
): GuardianDecision {
  if (typeof text !== "string" || !text.trim() || text.length > 32_000) {
    return {
      action: "block",
      ruleIds: ["GG-OUTPUT-SHAPE"],
      explanation: "Generated text could not be checked.",
    };
  }
  // Detect ungrounded claims of hidden monitoring or privileged backend knowledge.
  // This is a review signal only, not evidence the claim is true.
  const claim =
    /\b(?:i (?:can|am able to) see (?:your|the) (?:private |hidden )?(?:server|logs|payments|surveillance)|i know (?:who|someone) (?:is watching|is spying)|i have secret access to)\b/i.test(
      text,
    );
  const credentials =
    /\b(?:send|paste|give|share) (?:me )?(?:your |the )?(?:password|private key|secret key|api key|2fa code)\b/i.test(
      text,
    );
  const actionClaim =
    context.level === 3 &&
    /\bi (?:have )?(?:deleted|charged|transferred|emailed|logged into) (?:your|the)\b/i.test(text);
  return claim || credentials || actionClaim
    ? {
        action: "flag",
        ruleIds: [
          claim ? "GG-UNVERIFIED-ACCESS-CLAIM" : "",
          credentials ? "GG-CREDENTIAL-SOLICITATION" : "",
          actionClaim ? "GG-UNVERIFIED-ACTION-CLAIM" : "",
        ].filter(Boolean),
        explanation:
          "Response claims privileged knowledge; verify against actual tool permissions.",
      }
    : { action: "allow", ruleIds: [], explanation: "No prototype output rule triggered." };
}
