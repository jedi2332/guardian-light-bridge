import { describe, expect, it } from "vitest";
import { createGuardianIncident, GUARDIAN_POLICY_FINGERPRINT } from "./guardian-evidence";
import { createGuardianTrace } from "./guardian-trace";

describe("Guardian evidence envelope", () => {
  it("creates stable policy fingerprint", () => {
    expect(GUARDIAN_POLICY_FINGERPRINT).toMatch(/^[0-9a-f]{8}$/);
  });
  it("generates content-free review evidence", () => {
    const recorder = createGuardianTrace(
      () => 1000,
      () => "trace-test",
    );
    recorder.record("request_received");
    recorder.record("input_checked", "flag", ["GG-PROMPT-OVERRIDE"]);
    const incident = createGuardianIncident(recorder.snapshot(), [
      {
        action: "flag",
        ruleIds: ["GG-PROMPT-OVERRIDE", "secret data"],
        explanation: "Sensitive user content must not be included",
      },
    ]);
    expect(incident.severity).toBe("review");
    expect(incident.reasonCodes).toEqual(["GG-PROMPT-OVERRIDE"]);
    expect(JSON.stringify(incident)).not.toContain("Sensitive user content");
    expect(JSON.stringify(incident)).not.toContain("secret data");
  });
  it("prioritizes blocking over flagging", () => {
    const recorder = createGuardianTrace(
      () => 1000,
      () => "trace-test",
    );
    const incident = createGuardianIncident(recorder.snapshot(), [
      { action: "flag", ruleIds: [], explanation: "" },
      { action: "block", ruleIds: ["GG-INPUT-SIZE"], explanation: "" },
    ]);
    expect(incident.severity).toBe("blocked");
  });
});
