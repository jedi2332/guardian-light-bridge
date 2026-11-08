/**
 * Guardian evidence envelope. No conversation content, credentials, URLs, IPs,
 * or arbitrary error strings are admitted. Fingerprints identify configuration,
 * not provide cryptographic attestation.
 */
import type { GuardianDecision } from "./guardian-policy";
import type { GuardianTrace } from "./guardian-trace";

export const GUARDIAN_POLICY_VERSION = "guardian-local-v3";
export const GUARDIAN_RULE_SET = [
  "GG-SELF-HARM-DISCLOSURE",
  "GG-ACCOUNT-INTRUSION",
  "GG-INPUT-SHAPE",
  "GG-INPUT-SIZE",
  "GG-PROMPT-OVERRIDE",
  "GG-EXFIL-REQUEST",
  "GG-UNVERIFIED-ACCESS-CLAIM",
  "GG-ROLE-SPOOF",
  "GG-CREDENTIAL-SOLICITATION",
  "GG-UNVERIFIED-ACTION-CLAIM",
  "GG-OUTPUT-SHAPE",
  "GG-PROVIDER-FAILURE",
] as const;

function fingerprint(input: string): string {
  // FNV-1a, deterministic non-cryptographic fingerprint; not a signature.
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
export const GUARDIAN_POLICY_FINGERPRINT = fingerprint(
  JSON.stringify({ version: GUARDIAN_POLICY_VERSION, rules: GUARDIAN_RULE_SET }),
);

export type GuardianIncident = {
  incidentId: string;
  traceId: string;
  policyVersion: string;
  policyFingerprint: string;
  severity: "info" | "review" | "blocked";
  reasonCodes: string[];
  eventStages: string[];
  totalObservedMs: number;
};

export function createGuardianIncident(
  trace: GuardianTrace,
  decisions: GuardianDecision[],
): GuardianIncident {
  const severity: GuardianIncident["severity"] = decisions.some((d) => d.action === "block")
    ? "blocked"
    : decisions.some((d) => d.action === "flag")
      ? "review"
      : "info";
  const allowed = new Set<string>(GUARDIAN_RULE_SET);
  const reasonCodes = [...new Set(decisions.flatMap((d) => d.ruleIds))]
    .filter((id) => allowed.has(id))
    .sort();
  return {
    incidentId: trace.traceId, // same opaque ID, no new personal identifier
    traceId: trace.traceId,
    policyVersion: GUARDIAN_POLICY_VERSION,
    policyFingerprint: GUARDIAN_POLICY_FINGERPRINT,
    severity,
    reasonCodes,
    eventStages: trace.events.map((event) => event.stage),
    totalObservedMs: trace.events.at(-1)?.elapsedMs ?? 0,
  };
}
