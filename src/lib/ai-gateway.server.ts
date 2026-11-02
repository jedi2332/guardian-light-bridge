import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const DEFAULT_LOCAL_MODEL_URL = "http://127.0.0.1:8080/v1";

export function configuredLocalModelId(): string | null {
  return process.env.PHOENIX_MODEL_ID?.trim() || null;
}

export function createSelfHostedAgentProvider() {
  const baseURL =
    process.env.PHOENIX_MODEL_BASE_URL?.trim() || DEFAULT_LOCAL_MODEL_URL;
  const endpoint = new URL(baseURL);
  const isLoopback =
    endpoint.hostname === "127.0.0.1" ||
    endpoint.hostname === "localhost" ||
    endpoint.hostname === "[::1]";

  if (endpoint.protocol !== "http:" || !isLoopback) {
    throw new Error("Phoenix model endpoint must use local HTTP loopback.");
  }

  const apiKey = process.env.PHOENIX_MODEL_API_KEY?.trim();
  return createOpenAICompatible({
    name: "phoenix-self-hosted",
    baseURL: endpoint.toString().replace(/\/+$/, ""),
    ...(apiKey ? { apiKey } : {}),
  });
}
