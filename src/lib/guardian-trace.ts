/** Content-free, request-scoped Guardian flight recorder.
 * Events live only in this request and are sent transiently to its browser.
 * Never add message text, prompts, URLs, credentials, IPs, or error objects.
 */
export const GUARDIAN_STAGES = [
  "request_received",
  "input_checked",
  "persona_checked",
  "provider_started",
  "response_stream_started",
  "request_blocked",
  "provider_completed",
  "output_checked",
  "output_blocked",
  "response_released",
  "provider_failed",
] as const;
export type GuardianStage = (typeof GUARDIAN_STAGES)[number];
export type GuardianTraceEvent = {
  stage: GuardianStage;
  elapsedMs: number;
  status: "ok" | "flag" | "blocked";
  ruleIds: string[];
};
export type GuardianTrace = {
  traceId: string;
  startedAt: string;
  events: GuardianTraceEvent[];
};
export function createGuardianTrace(
  now: () => number = Date.now,
  uuid: () => string = () => crypto.randomUUID(),
) {
  const start = now();
  const trace: GuardianTrace = {
    traceId: uuid(),
    startedAt: new Date(start).toISOString(),
    events: [],
  };
  return {
    record(
      stage: GuardianStage,
      status: GuardianTraceEvent["status"] = "ok",
      ruleIds: string[] = [],
    ) {
      const elapsedMs = Math.max(0, now() - start);
      // Fixed event vocabulary; only known rule identifiers are accepted.
      const ids = ruleIds.filter((id) => /^GG-[A-Z-]{1,48}$/.test(id)).slice(0, 8);
      trace.events.push({ stage, elapsedMs, status, ruleIds: ids });
    },
    snapshot(): GuardianTrace {
      return {
        ...trace,
        events: trace.events.map((event) => ({ ...event, ruleIds: [...event.ruleIds] })),
      };
    },
  };
}
