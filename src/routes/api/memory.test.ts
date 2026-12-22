import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyMemoryChanges,
  memoryPromptBlock,
  memoryUpdateDue,
  sanitizeMemoryChanges,
  sanitizeMemoryNotes,
} from "@/lib/back-room/room-memory";

const streamChatCompletion = vi.fn();
vi.mock("@lovable.dev/ai-gateway", () => ({ streamChatCompletion }));

function reply(json: string) {
  return (async function* () {
    yield { choices: [{ delta: { content: json } }] };
  })();
}

async function post(body: unknown) {
  const { Route } = await import("./memory");
  const handlers = (Route.options as unknown as { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } }).server.handlers;
  return handlers.POST({
    request: new Request("http://localhost/api/memory", { method: "POST", body: JSON.stringify(body) }),
  });
}

const NONE = { added: [], edited: [], removed: [] };

describe("room memory", () => {
  beforeEach(() => {
    streamChatCompletion.mockReset();
  });

  it("uses Gemini Flash, never an expensive model", async () => {
    streamChatCompletion.mockResolvedValue(reply(JSON.stringify(NONE)));
    await post({ notes: [], turns: [{ role: "user", text: "hello" }] });
    expect(streamChatCompletion.mock.calls[0]?.[0].model).toBe("google/gemini-3.8-flash");
  });

  it("returns only what changed and never caches the response", async () => {
    const changes = { added: ["Jed is building apps for Google Play."], edited: [], removed: [] };
    streamChatCompletion.mockResolvedValue(reply(JSON.stringify(changes)));
    const res = await post({ notes: ["Jed has two kids."], turns: [{ role: "user", text: "I'm building apps for Google Play." }] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ updated: true, changes });
    expect(JSON.stringify(streamChatCompletion.mock.calls[0]?.[0].messages)).toContain("1. Jed has two kids.");
  });

  it("keeps what they already know when the update fails or would wipe the notes", async () => {
    streamChatCompletion.mockRejectedValue(new Error("down"));
    const turns = [{ role: "user", text: "hello" }];
    expect(await (await post({ notes: ["Jed has two kids."], turns })).json()).toEqual({ updated: false, changes: NONE });
    streamChatCompletion.mockResolvedValue(reply(JSON.stringify({ added: [], edited: [], removed: [1] })));
    expect(await (await post({ notes: ["Jed has two kids."], turns })).json()).toEqual({ updated: false, changes: NONE });
  });

  it("refuses a request with nothing Jed said, without calling the AI", async () => {
    expect((await post({ notes: [], turns: [{ role: "assistant", text: "hi" }] })).status).toBe(400);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it("waits for five new messages from Jed unless he asks for something to be remembered", () => {
    expect(memoryUpdateDue(["a", "b", "c", "d"])).toBe(false);
    expect(memoryUpdateDue(["a", "b", "c", "d", "e"])).toBe(true);
    expect(memoryUpdateDue(["Remember that my son's game is Friday"])).toBe(true);
    expect(memoryUpdateDue(["don't forget I hate long answers"])).toBe(true);
  });

  it("applies added, edited and removed notes, and ignores a large purge", () => {
    const notes = ["a", "b", "c", "d", "e"];
    expect(applyMemoryChanges(notes, { added: ["f"], edited: [{ n: 2, note: "B" }], removed: [1] })).toEqual(["B", "c", "d", "e", "f"]);
    expect(applyMemoryChanges(notes, { added: [], edited: [], removed: [1, 2, 3, 4] })).toEqual(notes);
    expect(sanitizeMemoryChanges({ added: [5, " x "], edited: [{ n: 9, note: "z" }], removed: [0, 2, 2] }, 5)).toEqual({
      added: ["x"],
      edited: [],
      removed: [2],
    });
  });

  it("puts remembered notes in front of the AI and adds nothing when there are none", () => {
    expect(memoryPromptBlock([])).toBe("");
    const block = memoryPromptBlock(["Jed has two kids.", "jed has two kids.", 5 as unknown as string]);
    expect(block).toContain("never a first meeting");
    expect(block.match(/two kids/gi)).toHaveLength(1);
    expect(sanitizeMemoryNotes(Array.from({ length: 80 }, (_, i) => `note ${i}`))).toHaveLength(60);
  });
});
