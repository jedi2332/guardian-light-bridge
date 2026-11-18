// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

const chatState = vi.hoisted(() => ({
  onData: null as ((part: { type: string; data: unknown }) => void) | null,
  messages: [] as UIMessage[],
  transport: null as unknown,
}));
vi.mock("@ai-sdk/react", () => ({
  useChat: (options: {
    onData: typeof chatState.onData;
    messages: UIMessage[];
    transport: unknown;
  }) => {
    chatState.transport = options.transport;
    chatState.onData = options.onData;
    chatState.messages = options.messages;
    return {
      messages: options.messages,
      sendMessage: vi.fn(),
      setMessages: vi.fn(),
      status: "ready",
      error: undefined,
    };
  },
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

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("war-room:voices-pref-version:v1", "2");
  localStorage.setItem("war-room:voices-on:v1", "1");
  localStorage.setItem("war-room:draft:v1", "Preserve this draft");
  localStorage.setItem(
    "war-room:messages:v1",
    JSON.stringify([
      {
        id: "old-vee",
        role: "assistant",
        parts: [{ type: "text", text: "Vee: historical words preserved" }],
      },
      {
        id: "old-irony",
        role: "assistant",
        parts: [{ type: "text", text: "Irony's saved words" }],
      },
    ]),
  );
  localStorage.setItem(
    "war-room:message-personas:v1",
    JSON.stringify({ "old-vee": "vee", "old-irony": "irony" }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          personaName: "The Room",
          model: "mock",
          lockLabel: "locked",
          systemPrompt: "standing",
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    ),
  );
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-mp3");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("room preservation", () => {
  it("restores old chat/draft keys, historical Vee text, and never offers Vee speech", async () => {
    render(<WarRoom />);
    expect(screen.getByText("Vee: historical words preserved")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hear Vee|Prepare vee|^Vee$/ })).toBeNull();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Preserve this draft");
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("war-room:messages:v1") ?? "[]")).toHaveLength(2),
    );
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
    const stop = vi.fn();
    window.addEventListener("war-room:voice-stop", stop);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Turn voices off" }));
    expect(localStorage.getItem("war-room:voices-on:v1")).toBe("0");
    expect(stop).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Hear Irony" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    window.removeEventListener("war-room:voice-stop", stop);
  });
  const mp3AndLink = () =>
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/clip-link")) {
        const name = new URL(url, "http://x").searchParams.get("name");
        return new Response(
          JSON.stringify({ url: "https://storage.example/signed.mp3", filename: name }),
          { headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("ID3mock", {
        headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" },
      });
    });
  it("never-voiced reply: makes the clip and link first, then Save MP3 hands the private link over inside the tap", async () => {
    mp3AndLink();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    await screen.findByText("Save MP3");
    expect(click).not.toHaveBeenCalled();
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0]))).toEqual([
      "/api/tts",
      expect.stringMatching(/^\/api\/clip-link\?name=caleb-irony-/),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.href).toBe("https://storage.example/signed.mp3");
    expect(anchor.download).toMatch(/^caleb-irony-\d{4}-\d{2}-\d{2}-\d{6}\.mp3$/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("already-voiced reply: link is prepared before the tap, so one tap saves with no network wait", async () => {
    mp3AndLink();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Hear Irony" }));
    await screen.findByText("Save MP3");
    const callsBefore = vi.mocked(fetch).mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).href).toBe(
      "https://storage.example/signed.mp3",
    );
    expect(vi.mocked(fetch).mock.calls.length).toBe(callsBefore);
  });
  it("keeps the combined MP3 control visible while both room voices are playing", async () => {
    localStorage.setItem(
      "war-room:messages:v1",
      JSON.stringify([
        {
          id: "room-playback",
          role: "assistant",
          parts: [{ type: "text", text: "Kaleb: First part.\nIrony: Second part." }],
        },
      ]),
    );
    localStorage.setItem(
      "war-room:message-personas:v1",
      JSON.stringify({ "room-playback": "room" }),
    );
    vi.stubGlobal(
      "Audio",
      class {
        src = "";
        playbackRate = 1;
        play = vi.fn(() => new Promise<void>(() => undefined));
        pause = vi.fn();
      },
    );
    mp3AndLink();
    render(<WarRoom />);
    expect(screen.getByRole("button", { name: "Download room MP3" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "▶ Play the Room" }));
    await screen.findByRole("button", { name: "Stop (kaleb)" });
    expect(screen.getByRole("button", { name: "Download room MP3" })).toBeTruthy();
  });
  it("falls back to the in-page save when the save link is unavailable", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).startsWith("/api/clip-link")
        ? new Response("Save link unavailable", { status: 503 })
        : new Response("ID3mock", {
            headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" },
          }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    await screen.findByText("Save MP3");
    fireEvent.click(screen.getByRole("button", { name: "Download irony MP3" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).href).toBe("blob:mock-mp3");
  });
  it("retains text after unavailable voice and never requests another provider", async () => {
    localStorage.setItem(
      "war-room:messages:v1",
      JSON.stringify([
        {
          id: "old-irony",
          role: "assistant",
          parts: [{ type: "text", text: "Saved words for failure check" }],
        },
      ]),
    );
    vi.mocked(fetch).mockResolvedValue(new Response("Branded voice unavailable", { status: 503 }));
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Hear Irony" }));
    await screen.findByRole("button", { name: "Voice unavailable — retry" });
    expect(screen.getByText("Saved words for failure check")).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("exports a phone chat backup including the draft without clearing history", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Download room export" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toMatch(
      /^caleb-war-room-\d{4}-\d{2}-\d{2}\.txt$/,
    );
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
    const reader = new FileReader();
    const result = new Promise<string>((resolve) => {
      reader.onload = () => resolve(String(reader.result));
    });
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
    act(() =>
      chatState.onData?.({
        type: "data-send-payload",
        data: {
          at: "now",
          persona: "irony",
          model: "mock",
          system: "standing",
          messages: [{ role: "user", content: "request-local-only" }],
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Show the instructions the AI sees" }));
    await screen.findByText("standing");
    fireEvent.click(screen.getByRole("button", { name: "Full last send" }));
    expect(screen.getByText(/request-local-only/)).toBeTruthy();
    expect(JSON.stringify(localStorage)).not.toContain("request-local-only");
    unmount();
    render(<WarRoom />);
    fireEvent.click(screen.getByRole("button", { name: "Show the instructions the AI sees" }));
    fireEvent.click(screen.getByRole("button", { name: "Full last send" }));
    expect(screen.queryByText(/request-local-only/)).toBeNull();
  });
});

describe("voice input turn boundaries", () => {
  it("stops dictation on send and cannot reinsert an earlier transcript", async () => {
    localStorage.setItem("war-room:voices-on:v1", "0");
    localStorage.setItem("war-room:draft:v1", "");
    type VoiceResult = { isFinal: boolean; 0: { transcript: string } };
    type VoiceEvent = { results: VoiceResult[] };
    class MockRecognition {
      continuous = false;
      interimResults = false;
      lang = "en-US";
      onresult: ((e: VoiceEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        instances.push(this);
      }
    }
    const instances: MockRecognition[] = [];
    vi.stubGlobal("webkitSpeechRecognition", MockRecognition);
    render(<WarRoom />);
    const composer = screen.getByRole("textbox") as HTMLTextAreaElement;

    fireEvent.click(screen.getByRole("button", { name: "Start voice input" }));
    expect(instances).toHaveLength(1);
    const oldHandler = instances[0].onresult!;
    oldHandler({ results: [{ isFinal: true, 0: { transcript: "This was already sent" } }] });
    await waitFor(() => expect(composer.value).toBe("This was already sent"));

    fireEvent.submit(composer.closest("form")!);
    await waitFor(() => expect(instances[0].stop).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(composer.value).toBe(""));
    oldHandler({ results: [{ isFinal: true, 0: { transcript: "This was already sent again" } }] });
    expect(composer.value).toBe("");
    expect(localStorage.getItem("war-room:draft:v1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Start voice input" }));
    expect(instances).toHaveLength(2);
    instances[1].onresult!({ results: [{ isFinal: true, 0: { transcript: "Brand new words" } }] });
    await waitFor(() => expect(composer.value).toBe("Brand new words"));
  });
});

describe("speech selection", () => {
  it("uses Riley and lower-cost synthesis at normal playback speed, and isolates cached profiles", async () => {
    localStorage.setItem(
      "war-room:messages:v1",
      JSON.stringify([
        {
          id: "riley-test",
          role: "assistant",
          parts: [{ type: "text", text: "Unique Riley voice selection fixture" }],
        },
      ]),
    );
    localStorage.setItem("war-room:message-personas:v1", JSON.stringify({ "riley-test": "kaleb" }));
    // A leftover Turbo playback preference must never accelerate audio again.
    localStorage.setItem("war-room:voice-speed:v1", "turbo");
    const audios: Array<{
      playbackRate: number;
      pause: ReturnType<typeof vi.fn>;
      play: ReturnType<typeof vi.fn>;
    }> = [];
    vi.stubGlobal(
      "Audio",
      class {
        playbackRate = 1;
        src = "";
        play = vi.fn().mockResolvedValue(undefined);
        pause = vi.fn();
        constructor() {
          audios.push(this);
        }
      },
    );
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).startsWith("/api/clip-link")
        ? new Response(
            JSON.stringify({ url: "https://storage.example/riley.mp3", filename: "riley.mp3" }),
            { headers: { "Content-Type": "application/json" } },
          )
        : new Response("ID3mock", {
            headers: { "Content-Type": "audio/mpeg", "X-Voice-Provider": "elevenlabs" },
          }),
    );
    render(<WarRoom />);
    expect(
      (screen.getByRole("combobox", { name: "Speech model" }) as HTMLSelectElement).value,
    ).toBe("turbo");
    fireEvent.change(screen.getByRole("combobox", { name: "Caleb voice" }), {
      target: { value: "riley" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Hear Kaleb" }));
    await waitFor(() => expect(audios).toHaveLength(1));
    expect(audios[0].playbackRate).toBe(1);
    const firstPlayCount = audios[0].play.mock.calls.length;
    const synthesisCalls = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => String(url) === "/api/tts");
    expect(JSON.parse(String(synthesisCalls()[0][1]?.body))).toMatchObject({
      persona: "kaleb",
      mode: "turbo",
      calebVoice: "riley",
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Speech model" }), {
      target: { value: "original" },
    });
    expect(audios[0].pause).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Hear Kaleb" }));
    // The same primed audio element handles every voice profile on phones.
    await waitFor(() => expect(audios[0].play.mock.calls.length).toBeGreaterThan(firstPlayCount));
    expect(audios).toHaveLength(1);
    const secondPlayCount = audios[0].play.mock.calls.length;
    expect(synthesisCalls()).toHaveLength(2);
    expect(JSON.parse(String(synthesisCalls()[1][1]?.body))).toMatchObject({
      mode: "original",
      calebVoice: "riley",
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Speech model" }), {
      target: { value: "turbo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Hear Kaleb" }));
    await waitFor(() => expect(audios[0].play.mock.calls.length).toBeGreaterThan(secondPlayCount));
    expect(audios).toHaveLength(1);
    expect(synthesisCalls()).toHaveLength(2);
    expect(localStorage.getItem("war-room:caleb-voice:v1")).toBe("riley");
    expect(localStorage.getItem("war-room:voice-speed:v1")).toBe("turbo");
    expect(JSON.parse(localStorage.getItem("war-room:messages:v1") ?? "[]")).toHaveLength(1);
  });
});

describe("normal room requests", () => {
  it("leaves policy selection to the server instead of sending testing controls", () => {
    render(<WarRoom />);
    const transport = chatState.transport as {
      prepareSendMessagesRequest: (options: { messages: UIMessage[] }) => {
        body: Record<string, unknown>;
      };
    };
    const prepared = transport.prepareSendMessagesRequest({ messages: [] });
    expect(prepared.body).not.toHaveProperty("guardian");
    expect(prepared.body.persona).toBe("room");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("still prevents speech for a server-blocked reply without persisting diagnostic data", async () => {
    const { act } = await import("@testing-library/react");
    render(<WarRoom />);
    act(() =>
      chatState.onData?.({
        type: "data-guardian-mode",
        data: { mode: "enforce", result: "input_blocked", replyId: "old-irony" },
      }),
    );
    expect(screen.queryByRole("button", { name: "Hear Irony" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Download irony MP3" })).toBeNull();
    expect(JSON.parse(localStorage.getItem("war-room:messages:v1") ?? "[]")).toHaveLength(2);
    expect(fetch).not.toHaveBeenCalled();
  });
});
