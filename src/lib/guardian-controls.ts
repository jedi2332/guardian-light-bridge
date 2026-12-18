import type { GuardianDecision } from "./guardian-policy";

export type GuardianMode = "observe" | "enforce";
export type GuardianLevel = 1 | 2 | 3;
export const GUARDIAN_ROOMS = {
  general: { label: "General", minimum: 2 },
  creative: { label: "Creative", minimum: 1 },
  "security-testing": { label: "Security testing", minimum: 2 },
} as const;
export type GuardianRoom = keyof typeof GUARDIAN_ROOMS;
export type GuardianSelection = { mode: GuardianMode; level: GuardianLevel; room: GuardianRoom };
export type GuardianEnvironment = { mode?: string; minimum?: string; rooms?: string };
export type GuardianCapabilities = {
  modeFloor: GuardianMode;
  minLevel: GuardianLevel;
  rooms: GuardianRoom[];
};
export type GuardianPolicy = GuardianSelection & {
  requestedMode: GuardianMode;
  requestedLevel: GuardianLevel;
  serverEnforced: boolean;
};
export type GuardianRun = GuardianPolicy & {
  replyId?: string;
  result: "observed" | "input_blocked" | "output_blocked" | "released" | "provider_failed";
};

// 2026-12-18, at Jed's direction: the local prototype is OFF unless the server
// sets this variable to exactly "true". Nothing the browser sends can turn it on.
export const GUARDIAN_SWITCH_ENV = "GUARDIAN_GATEWAY_ENABLED";
export function guardianGatewayEnabled(value: string | undefined): boolean {
  return value === "true";
}
// The centralized Guardian Gateway service has never been wired to this app.
export type GuardianStatus = {
  enabled: boolean;
  status: "disabled" | "local_prototype";
  centralizedGateway: "not_connected";
};
export function guardianStatus(enabled: boolean): GuardianStatus {
  return {
    enabled,
    status: enabled ? "local_prototype" : "disabled",
    centralizedGateway: "not_connected",
  };
}

export class GuardianPolicyError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function guardianCapabilities(env: GuardianEnvironment): GuardianCapabilities {
  const mode = env.mode || "enforce";
  const minimum = env.minimum || "2";
  const rooms = (env.rooms || "general").split(",").map((room) => room.trim());
  if (
    (mode !== "observe" && mode !== "enforce") ||
    !["1", "2", "3"].includes(minimum) ||
    !rooms.length ||
    rooms.some((room) => !Object.hasOwn(GUARDIAN_ROOMS, room))
  ) {
    throw new GuardianPolicyError(503, "Guardian server policy is unavailable.");
  }
  return {
    modeFloor: mode,
    minLevel: Number(minimum) as GuardianLevel,
    rooms: [...new Set(rooms)] as GuardianRoom[],
  };
}

export function resolveGuardianPolicy(raw: unknown, env: GuardianEnvironment): GuardianPolicy {
  const caps = guardianCapabilities(env);
  if (raw !== undefined && (!raw || typeof raw !== "object" || Array.isArray(raw))) {
    throw new GuardianPolicyError(400, "Invalid Guardian policy selection.");
  }
  const selection = (raw ?? {}) as Record<string, unknown>;
  const mode = selection.mode === undefined ? caps.modeFloor : selection.mode;
  const level = selection.level === undefined ? 2 : selection.level;
  const room = selection.room === undefined ? "general" : selection.room;
  if (
    (mode !== "observe" && mode !== "enforce") ||
    ![1, 2, 3].includes(level as number) ||
    typeof room !== "string" ||
    !Object.hasOwn(GUARDIAN_ROOMS, room)
  ) {
    throw new GuardianPolicyError(400, "Invalid Guardian policy selection.");
  }
  if (!caps.rooms.includes(room as GuardianRoom)) {
    throw new GuardianPolicyError(403, "This room profile has not been approved by the server.");
  }
  return {
    mode: caps.modeFloor === "enforce" ? "enforce" : mode,
    level: Math.max(
      level as number,
      caps.minLevel,
      GUARDIAN_ROOMS[room as GuardianRoom].minimum,
    ) as GuardianLevel,
    room: room as GuardianRoom,
    requestedMode: mode,
    requestedLevel: level as GuardianLevel,
    serverEnforced: caps.modeFloor === "enforce",
  };
}

export function applyGuardianMode(
  decision: GuardianDecision,
  mode: GuardianMode,
): GuardianDecision {
  return mode === "enforce" && decision.action === "flag"
    ? {
        ...decision,
        action: "block",
        explanation: "The active Guardian policy blocked a matching rule.",
      }
    : decision;
}
