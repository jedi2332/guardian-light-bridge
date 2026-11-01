// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

const chatState = vi.hoisted(() => ({ onData: null as ((part: { type: string; data: unknown }) => void) | null, messages: [] as UIMessage[] }));
vi.mock("@ai-sdk/react", () => ({ useChat: (options: { onData: typeof chatState.onData; messages: UIMessage[] }) => {
  chatState.onData = options.onData;
  chatState.messages = options.messages;
  return { messages: options.messages, sendMessage: vi.fn(), setMessages: vi.fn(), status: "ready", error: undefined };
} }));
vi.mock("streamdown", () => ({ Streamdown: ({ children }: { children: string }) => <div>{children}</div> }));
vi.mock("@/components/ai-elements/conversation", () => ({
  Conversation: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ConversationContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ConversationEmptyState: () => <div>Empty</div>, ConversationScrollButton: () => null,
}));
import { WarRoom } from "./war-room";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("war-room:voices-pref-version:v1", "2");
  localStorage.setItem("war-room:voices-on:v1", "1");
  localStorage.setItem("war-room:draft:v1", "Preserve this draft");
  localStorage.setItem("war-room:messages:v1", JSON.stringify([
    { id: "old-vee", role: "assistant", parts: [{ type: "text", text: "Vee: historical words preserved" }] },
    { id: "old-irony", role: "assistant", parts: [{ type: "text", text: "Irony's saved words" }] },
  ]));
  localStorage.setItem("war-room:message-personas:v1", JSON.stringify({ "old-vee": "vee", "old-irony": "irony" }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ personaName: "The Room", model: "mock", lockLabel: "locked", systemPrompt: "standing" }), { headers: { "Content-Type": "application/json" } })));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-mp3");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("room preservation", () => {
  it("restores old chat/draft keys, historical Vee text, and never offers Vee speech", async () => {
    render(<WarRoom />);
    expect(screen.getByText("Vee: historical words preserved")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hear Vee|Prepare vee|^Vee$/ })).toBeNull();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Preserve this draft");
    await waitFor(() => expect(JSON.parse(localStorage.getItem("war-room:messages:v1") ?? "[]")).toHaveLength(2));
    expect(localStorage.getItem("war-room:draft:v1")).toBe("Preserve this draft");
    expect(localStorage.getItem("war-room:message-personas:v1")).toContain('"old-vee":"vee"');
    expect(fetch).not.toHaveBeenCalled();
  });
  it("copies preserved text and keeps native attachment selection", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Copy conversation" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toContain("Vee: historical words preserved");
    const file = new File(["local upload"], "review.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("Upload files"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText("review.txt")).toBeTruthy());
    expect(fetch).not.toHaveBeenCalled();
  });
  it("mute persists, stops playback, and suppresses new synthesis", async () => {
    const stop = vi.fn(); window.addEventListener("war-room:voice-stop", stop);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Turn voices off" }));
    expect(localStorage.getItem("war-room:voices-on:v1")).toBe("0");
    expect(stop).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Hear Irony" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    window.removeEventListener("war-room:voice-stop", stop);
  });
  const mp3AndLink = () => vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    if (url.startsWith("/api/clip-link")) {
      const name = new URL(url, "http://x").searchParams.get("name");
      return new Response(JSON.stringify({ url: "https://storage.example/signed.mp3", filename: name }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response("ID3mock", { headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" } });
  });
  it("downloads a branded MP3 in one tap through a real private save link with a dated filename", async () => {
    mp3AndLink();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const anchor = click.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.href).toBe("https://storage.example/signed.mp3");
    expect(anchor.download).toMatch(/^caleb-irony-\d{4}-\d{2}-\d{2}-\d{6}\.mp3$/);
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0]))).toEqual(["/api/tts", expect.stringMatching(/^\/api\/clip-link\?name=caleb-irony-/)]);
  });
  it("falls back to the in-page save when the save link is unavailable", async () => {
    vi.mocked(fetch).mockImplementation(async (input) => String(input).startsWith("/api/clip-link")
      ? new Response("Save link unavailable", { status: 503 })
      : new Response("ID3mock", { headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" } }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect((click.mock.instances[0] as HTMLAnchorElement).href).toBe("blob:mock-mp3");
  });
  it("offers a fresh-tap Save MP3 when making the clip is slow, then saves without refetching", async () => {
    localStorage.setItem("war-room:messages:v1", JSON.stringify([{ id: "slow-irony", role: "assistant", parts: [{ type: "text", text: "Fresh words never voiced before" }] }]));
    localStorage.setItem("war-room:message-personas:v1", JSON.stringify({ "slow-irony": "irony" }));
    const realNow = Date.now.bind(Date);
    let offset = 0;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => realNow() + offset);
    mp3AndLink();
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => { offset = 6000; return base(input, init); });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    await screen.findByText("Save MP3");
    expect(click).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).href).toBe("https://storage.example/signed.mp3");
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toMatch(/^caleb-irony-\d{4}-\d{2}-\d{2}-\d{6}\.mp3$/);
    expect(fetch).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
  });
  it("retains text after unavailable voice and never requests another provider", async () => {
    localStorage.setItem("war-room:messages:v1", JSON.stringify([{ id: "old-irony", role: "assistant", parts: [{ type: "text", text: "Saved words for failure check" }] }]));
    vi.mocked(fetch).mockResolvedValue(new Response("Branded voice unavailable", { status: 503 }));
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Hear Irony" }));
    await screen.findByRole("button", { name: "Voice unavailable — retry" });
    expect(screen.getByText("Saved words for failure check")).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("exports a phone chat backup including the draft without clearing history", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Export room" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toMatch(/^caleb-war-room-\d{4}-\d{2}-\d{2}\.txt$/);
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    const reader = new FileReader();
    const result = new Promise<string>((resolve) => { reader.onload = () => resolve(String(reader.result)); });
    reader.readAsText(blob);
    const text = await result;
    expect(text).toContain('"draft": "Preserve this draft"');
    expect(text).toContain("Vee: historical words preserved");
    expect(localStorage.getItem("war-room:draft:v1")).toBe("Preserve this draft");
    expect(JSON.parse(localStorage.getItem("war-room:messages:v1") ?? "[]")).toHaveLength(2);
  });
  it("holds transient exact send in this room only, with no browser persistence", async () => {
    const { unmount } = render(<WarRoom />);
    const { act } = await import("@testing-library/react");
    act(() => chatState.onData?.({ type: "data-send-payload", data: { at: "now", persona: "irony", model: "mock", system: "standing", messages: [{ role: "user", content: "request-local-only" }] } }));
    fireEvent.click(screen.getByRole("button", { name: "Show the instructions the AI sees" }));
    await screen.findByText("standing");
    fireEvent.click(screen.getByRole("button", { name: "Full last send" }));
    expect(screen.getByText(/request-local-only/)).toBeTruthy();
    expect(JSON.stringify(localStorage)).not.toContain("request-local-only");
    unmount(); render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Show the instructions the AI sees" }));
    fireEvent.click(screen.getByRole("button", { name: "Full last send" }));
    expect(screen.queryByText(/request-local-only/)).toBeNull();
  });
});