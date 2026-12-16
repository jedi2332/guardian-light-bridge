import { beforeEach, describe, expect, it, vi } from "vitest";

const generateSpeech = vi.fn();
vi.mock("@lovable.dev/ai-gateway", () => ({ generateSpeech }));

async function post(body: unknown) {
  const { Route } = await import("./ai-voice");
  const handlers = (Route.options as unknown as { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } }).server.handlers;
  return handlers.POST({
    request: new Request("http://localhost/api/ai-voice", { method: "POST", body: JSON.stringify(body) }),
  });
}

describe("Lovable AI voice endpoint", () => {
  beforeEach(() => {
    generateSpeech.mockReset();
  });

  it("voices each persona with its own stand-in voice and never caches the response", async () => {
    generateSpeech.mockResolvedValue({ blob: async () => new Blob(["RIFFxxxxWAVE"]) });
    const res = await post({ persona: "irony", text: "**Hello** Jed" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Voice-Provider")).toBe("lovable");
    expect(res.headers.get("Content-Type")).toBe("audio/wav");
    const sent = generateSpeech.mock.calls[0]?.[0];
    expect(sent.model).toBe("google/gemini-3.8-flash-tts");
    expect(sent.contents[0].parts[0].text).toBe("Hello Jed");
    expect(sent.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Zephyr");
    await post({ persona: "kaleb", text: "Hi" });
    expect(generateSpeech.mock.calls[1]?.[0].generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Achird");
  });

  it("uses a voice Jed picked for that speaker and refuses any other voice", async () => {
    generateSpeech.mockResolvedValue({ blob: async () => new Blob(["RIFFxxxxWAVE"]) });
    await post({ persona: "kaleb", text: "Hi", voice: "Charon" });
    expect(generateSpeech.mock.calls[0]?.[0].generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Charon");
    expect((await post({ persona: "kaleb", text: "Hi", voice: "Zephyr" })).status).toBe(400);
    expect((await post({ persona: "irony", text: "Hi", voice: "NotAVoice" })).status).toBe(400);
    expect(generateSpeech).toHaveBeenCalledTimes(1);
  });

  it("rejects other personas and empty text without spending credits", async () => {
    expect((await post({ persona: "vee", text: "Hi" })).status).toBe(400);
    const empty = await post({ persona: "irony", text: "  " });
    expect(empty.status).toBe(400);
    expect(empty.headers.get("Cache-Control")).toBe("no-store");
    expect(generateSpeech).not.toHaveBeenCalled();
  });

  it("reports the voice unavailable on a provider failure, with no audio and no error text", async () => {
    generateSpeech.mockRejectedValue(new Error("private provider detail"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const res = await post({ persona: "kaleb", text: "Hi" });
    expect(res.headers.get("X-Voice-Available")).toBe("false");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).not.toContain("private provider detail");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private provider detail");
    warn.mockRestore();
  });
});
