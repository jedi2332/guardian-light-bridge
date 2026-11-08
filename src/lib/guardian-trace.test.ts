import { describe, expect, it } from "vitest";
import { createGuardianTrace } from "./guardian-trace";

describe("Guardian request flight recorder", () => {
  it("records deterministic event timing and a trace id", () => {
    let clock = 1000;
    const recorder = createGuardianTrace(
      () => clock,
      () => "test-trace",
    );
    recorder.record("request_received");
    clock = 1030;
    recorder.record("input_checked", "flag", ["GG-PROMPT-OVERRIDE"]);
    const trace = recorder.snapshot();
    expect(trace.traceId).toBe("test-trace");
    expect(trace.events.map((e) => e.elapsedMs)).toEqual([0, 30]);
    expect(trace.events[1].ruleIds).toEqual(["GG-PROMPT-OVERRIDE"]);
  });
  it("filters arbitrary identifiers that could carry private content", () => {
    const recorder = createGuardianTrace(
      () => 1000,
      () => "test-trace",
    );
    recorder.record("input_checked", "flag", ["private conversation", "GG-INPUT-SIZE"]);
    expect(recorder.snapshot().events[0].ruleIds).toEqual(["GG-INPUT-SIZE"]);
  });
  it("does not expose mutable internal event arrays", () => {
    const recorder = createGuardianTrace(
      () => 1000,
      () => "test-trace",
    );
    recorder.record("request_received");
    recorder.snapshot().events.pop();
    expect(recorder.snapshot().events).toHaveLength(1);
  });
});
