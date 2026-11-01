import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
const store = vi.hoisted(() => ({
  list: vi.fn().mockResolvedValue({ data: [
    { name: "old.mp3", created_at: new Date(Date.now() - 60 * 60 * 1000).toISOString() },
    { name: "new.mp3", created_at: new Date().toISOString() },
  ] }),
  remove: vi.fn().mockResolvedValue({}),
  upload: vi.fn().mockResolvedValue({ error: null }),
  createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: "https://storage.example/signed" }, error: null }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { storage: { from: () => store } } }));

import { Route, cleanClipName } from "./clip-link";

type Handler = (input: { request: Request }) => Promise<Response>;
const POST = (Route.options as unknown as { server: { handlers: { POST: Handler } } }).server.handlers.POST;
const mp3 = new Uint8Array(200); mp3.set([0x49, 0x44, 0x33]);

describe("private MP3 save link", () => {
  it("stores the exact MP3 privately and returns a short signed download link with the chosen name", async () => {
    const res = await POST({ request: new Request("http://x/api/clip-link?name=caleb-irony-2026-11-01-114200.mp3", { method: "POST", body: mp3 }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ url: "https://storage.example/signed", filename: "caleb-irony-2026-11-01-114200.mp3", size: 200 });
    expect((store.upload.mock.calls[0][1] as Uint8Array).length).toBe(200);
    expect(store.createSignedUrl.mock.calls[0][1]).toBe(300);
    expect(store.createSignedUrl.mock.calls[0][2]).toEqual({ download: "caleb-irony-2026-11-01-114200.mp3" });
    expect(store.remove).toHaveBeenCalledWith(["old.mp3"]);
  });
  it("rejects non-MP3 bodies before storing anything", async () => {
    store.upload.mockClear();
    const res = await POST({ request: new Request("http://x/api/clip-link?name=a.mp3", { method: "POST", body: "not audio at all" }) });
    expect(res.status).toBe(400);
    expect(store.upload).not.toHaveBeenCalled();
  });
  it("sanitizes names and avoids a doubled .mp3", () => {
    expect(cleanClipName("my clip/../x.mp3")).toBe("my-clip-..-x.mp3");
    expect(cleanClipName("take.MP3")).toBe("take.mp3");
  });
});
