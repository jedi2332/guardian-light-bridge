import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryPromptBlock, sanitizeMemoryNotes } from "@/lib/back-room/room-memory";

const streamResponse = vi.fn();
vi.mock("@lovable.dev/ai-gateway", () => ({ streamResponse }));

function reply(json: string) {
  return (async function* () {
    yield { type: "response.output_text.delta", delta: json };
  })();
}

async function post(body: unknown) {
  const { Route } = await import("./memory");
  const handlers = (Route.options as unknown as { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } }).server.handlers;
  return handlers.POST({
    request: new Request("http://localhost/api/memory", { method: "POST", body: JSON.stringify(body) }),
  });
}

describe("room memory", () => {
  beforeEach(() => {
    streamResponse.mockReset();
  });

  it("returns the updated notes and never caches the response", async () => {
    streamResponse.mockResolvedValue(reply(JSON.stringify({ notes: ["Jed has two kids.", "Jed is building apps for Google Play."] })));
    const res = await post({ notes: ["Jed has two kids."], turns: [{ role: "user", text: "I'm building apps for Google Play." }] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ updated: true, notes: ["Jed has two kids.", "Jed is building apps for Google Play."] });
    expect(JSON.stringify(streamResponse.mock.calls[0]?.[0].input)).toContain("Jed has two kids.");
  });

  it("keeps what they already know when the update fails or comes back empty", async () => {
    streamResponse.mockRejectedValue(new Error("down"));
    const turns = [{ role: "user", text: "hello" }];
    expect(await (await post({ notes: ["Jed has two kids."], turns })).json()).toEqual({ updated: false, notes: ["Jed has two kids."] });
    streamResponse.mockResolvedValue(reply(JSON.stringify({ notes: [] })));
    expect(await (await post({ notes: ["Jed has two kids."], turns })).json()).toEqual({ updated: false, notes: ["Jed has two kids."] });
  });

  it("refuses a request with nothing Jed said, without calling the AI", async () => {
    expect((await post({ notes: [], turns: [{ role: "assistant", text: "hi" }] })).status).toBe(400);
    expect(streamResponse).not.toHaveBeenCalled();
  });

  it("puts remembered notes in front of the AI and adds nothing when there are none", () => {
    expect(memoryPromptBlock([])).toBe("");
    const block = memoryPromptBlock(["Jed has two kids.", "jed has two kids.", 5 as unknown as string]);
    expect(block).toContain("never a first meeting");
    expect(block.match(/two kids/gi)).toHaveLength(1);
    expect(sanitizeMemoryNotes(Array.from({ length: 80 }, (_, i) => `note ${i}`))).toHaveLength(60);
  });
});
