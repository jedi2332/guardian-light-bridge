// This value is delivered only in the requesting response and held in React state.
// Never persist it in a server global, shared store, or conversation history.
export type SendPayload = {
  at: string;
  persona: string;
  model: string;
  system: string;
  messages: unknown;
};

export function isSendPayload(value: unknown): value is SendPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as Partial<SendPayload>;
  return typeof payload.at === "string" && typeof payload.persona === "string" &&
    typeof payload.model === "string" && typeof payload.system === "string" &&
    Array.isArray(payload.messages);
}