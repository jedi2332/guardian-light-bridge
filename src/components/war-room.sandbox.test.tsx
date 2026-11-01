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
  it("prepares a branded MP3 with a persistent save link", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("ID3mock", { headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" } }));
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Prepare irony voice clip download" }));
    const link = await screen.findByRole("link", { name: "Save irony MP3 file" });
    expect(link.getAttribute("download")).toMatch(/^irony-.*\.mp3$/);
    expect(link.getAttribute("href")).toBe("blob:mock-mp3");
    const filename = screen.getByRole("textbox", { name: "irony MP3 filename" });
    fireEvent.change(filename, { target: { value: 'My / clip: take.mp3.MP3' } });
    expect(link.getAttribute("download")).toBe("My - clip- take.mp3");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(link);
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe("My - clip- take.mp3");
    await screen.findByText(/Download requested: My - clip- take.mp3/);
    fireEvent.change(filename, { target: { value: "... .mp3" } });
    expect(link.getAttribute("download")).toMatch(/^irony-\d{4}-\d{2}-\d{2}T.*\.mp3$/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("shares the complete named MP3 on phones and keeps download/open fallbacks after rejection", async () => {
    const bytes = new Uint8Array([73, 68, 51, 0, 255, 1, 128, 2]);
    const response = new Response(bytes, { headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" } });
    // Response is Node-native in this harness; use a DOM Blob for DOM File/FileReader.
    vi.spyOn(response, "blob").mockResolvedValue(new Blob([bytes], { type: "audio/mpeg" }));
    vi.mocked(fetch).mockResolvedValue(response);
    const share = vi.fn().mockRejectedValue(new DOMException("Blocked", "NotAllowedError"));
    const canShare = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", Object.create(navigator, {
      share: { configurable: true, value: share },
      canShare: { configurable: true, value: canShare },
    }));
    localStorage.setItem("war-room:messages:v1", JSON.stringify([{ id: "phone-mp3", role: "assistant", parts: [{ type: "text", text: "Unique phone download test" }] }]));
    localStorage.setItem("war-room:message-personas:v1", JSON.stringify({ "phone-mp3": "irony" }));
    render(<WarRoom />);
    expect(share).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Prepare irony voice clip download" }));
    const button = await screen.findByRole("button", { name: "Share or save irony MP3 file" });
    fireEvent.change(screen.getByRole("textbox", { name: "irony MP3 filename" }), { target: { value: "Phone clip.mp3.mp3" } });
    fireEvent.click(button);
    expect(share).toHaveBeenCalledTimes(1);
    const file = share.mock.calls[0][0].files[0] as File;
    expect(file.name).toBe("Phone clip.mp3");
    expect(file.type).toBe("audio/mpeg");
    expect(file.size).toBe(bytes.length);
    const reader = new FileReader();
    const read = new Promise<ArrayBuffer>((resolve) => { reader.onload = () => resolve(reader.result as ArrayBuffer); });
    reader.readAsArrayBuffer(file);
    expect(new Uint8Array(await read)).toEqual(bytes);
    await screen.findByText(/Sharing unavailable/);
    expect(screen.getByRole("link", { name: "Save irony MP3 file" }).getAttribute("download")).toBe("Phone clip.mp3");
    expect(screen.getByRole("link", { name: "Open irony MP3 file" }).getAttribute("href")).toBe("blob:mock-mp3");
    expect(fetch).toHaveBeenCalledTimes(1);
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