// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

const speak = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/back-room/browser-voice", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/back-room/browser-voice")>()),
  speakWithBrowser: speak,
}));
vi.mock("@ai-sdk/react", () => ({
  useChat: (options: { messages: UIMessage[] }) => ({
    messages: options.messages,
    sendMessage: vi.fn(),
    setMessages: vi.fn(),
    status: "ready",
    error: undefined,
  }),
}));
vi.mock("streamdown", () => ({
  Streamdown: ({ children }: { children: string }) => <div>{children}</div>,
}));
vi.mock("@/components/ai-elements/conversation", () => ({
  Conversation: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ConversationContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ConversationEmptyState: () => <div>Empty</div>,
  ConversationScrollButton: () => null,
}));
import { WarRoom } from "./war-room";

// Longer than the 2,500-character cap that still protects ElevenLabs credits.
const LONG_REPLY = `${"This is one plain sentence of the plan. ".repeat(90)}The very last line.`;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("war-room:voices-pref-version:v1", "2");
  localStorage.setItem("war-room:voices-on:v1", "1");
  localStorage.setItem("war-room:voice-free-reset:2026-12-14", "done");
  localStorage.setItem("war-room:voice-lovable-switch:2026-12-16", "done");
  localStorage.setItem(
    "war-room:messages:v1",
    JSON.stringify([{ id: "long-irony", role: "assistant", parts: [{ type: "text", text: LONG_REPLY }] }]),
  );
  localStorage.setItem("war-room:message-personas:v1", JSON.stringify({ "long-irony": "irony" }));
  speak.mockClear();
  // jsdom has no audio playback; the room unlocks its player inside the tap.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("voice length", () => {
  it("free phone voice reads the whole reply with no character cap", async () => {
    localStorage.setItem("war-room:voice-engine:v1", "browser");
    vi.stubGlobal("fetch", vi.fn());
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Hear Irony" }));
    await waitFor(() => expect(speak).toHaveBeenCalled());
    const spoken = String(speak.mock.calls[0][1]);
    expect(spoken.length).toBeGreaterThan(2500);
    expect(spoken.endsWith("The very last line.")).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("ElevenLabs keeps its 2,500-character cap", async () => {
    localStorage.setItem("war-room:voice-engine:v1", "elevenlabs");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ available: false }), { headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Hear Irony" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/tts"))).toBe(true));
    const call = fetchMock.mock.calls.find(([url]) => String(url).startsWith("/api/tts"));
    const sent = JSON.parse(String((call?.[1] as RequestInit).body)) as { text: string };
    expect(sent.text.length).toBeLessThanOrEqual(2500);
    expect(speak).not.toHaveBeenCalled();
  });
});
