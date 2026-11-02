import { z } from "zod";

export const privateHeaders = { "Cache-Control": "no-store" };

export class RequestRejected extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function requestFailure(error: unknown, fallback: string): Response {
  return new Response(error instanceof RequestRejected ? error.message : fallback, {
    status: error instanceof RequestRejected ? error.status : 400,
    headers: privateHeaders,
  });
}

// CSRF protection, NOT authentication. Do not trust caller-supplied forwarded
// headers; the deployment proxy must preserve the browser-facing origin.
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || origin !== new URL(request.url).origin ||
      (site !== null && site !== "same-origin" && site !== "none")) {
    throw new RequestRejected(403, "Same-origin request required");
  }
}

export function requireContentType(request: Request, expected: string): void {
  const type = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (type !== expected) throw new RequestRejected(415, "Unsupported content type");
}

// Count streamed bytes as well as Content-Length so chunked bodies cannot
// bypass the cap. Reject before buffering the entire oversized body.
export async function readBoundedBody(request: Request, maxBytes: number): Promise<Uint8Array> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    throw new RequestRejected(413, "Request body too large");
  }
  if (!request.body) throw new RequestRejected(400, "Request body required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new RequestRejected(413, "Request body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  requireSameOrigin(request);
  requireContentType(request, "application/json");
  const bytes = await readBoundedBody(request, maxBytes);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new RequestRejected(400, "Invalid JSON body");
  }
}

export const chatPersonaSchema = z.enum(["kaleb", "irony", "room"]);
const textPart = z.object({
  type: z.enum(["text", "reasoning"]),
  text: z.string().max(41_000),
}).passthrough();
const filePart = z.object({
  type: z.literal("file"),
  mediaType: z.string().min(1).max(128).regex(/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/),
  filename: z.string().max(255).optional(),
  // Current uploads are inline. Reject arbitrary remote/internal URLs rather
  // than letting a malicious caller make the SDK/provider fetch them.
  url: z.string().max(14 * 1024 * 1024).superRefine((url, ctx) => {
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
    if (!match || match[2].length % 4 !== 0 ||
        match[2].length / 4 * 3 - (match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0) > 10 * 1024 * 1024) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid or oversized inline file" });
    }
  }),
}).passthrough().refine((part) => part.url.startsWith(`data:${part.mediaType};base64,`));
const sourcePart = z.object({
  type: z.enum(["source-url", "source-document", "step-start"]),
}).passthrough();

export const chatBodySchema = z.object({
  persona: chatPersonaSchema.default("room"),
  messages: z.array(z.object({
    id: z.string().min(1).max(256),
    role: z.enum(["user", "assistant"]),
    parts: z.array(z.union([textPart, filePart, sourcePart])).max(128),
  }).passthrough()).min(1).max(32),
}).superRefine(({ messages }, ctx) => {
  let chars = 0;
  let files = 0;
  const ids = new Set<string>();
  for (const message of messages) {
    if (ids.has(message.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate message ID" });
    ids.add(message.id);
    for (const part of message.parts) {
      if ((part.type === "text" || part.type === "reasoning") && typeof part.text === "string") chars += part.text.length;
      if (part.type === "file") files += 1;
    }
  }
  if (chars > 125_000 || files > 16) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Chat content too large" });
});

export const ttsBodySchema = z.object({
  persona: z.enum(["kaleb", "irony"]),
  // Preserve existing 2,500-character speech sanitation; cap raw input too.
  text: z.string().max(10_000).refine((text) => text.trim().length > 0),
}).strict();

export function secureResponse(response: Response, isApi: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-DNS-Prefetch-Control", "off");
  if (isApi) headers.set("Cache-Control", "no-store");
  // No buffering/re-encoding or frame/CSP policies that break preview.
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}