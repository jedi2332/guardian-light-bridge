// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";
import { isLikelyPlaybackEcho, useWarRoomHandsFree } from "./use-war-room-hands-free";

type Result = { isFinal: boolean; 0: { transcript: string } };
type ResultEvent = { results: Result[] };

const recognizers: MockRecognition[] = [];
class MockRecognition {
  continuous = false;
  interimResults = false;
  lang = "en-US";
  onresult: ((event: ResultEvent) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    recognizers.push(this);
  }
  say(text: string, final = true) {
    this.onresult?.({ results: [{ isFinal: final, 0: { transcript: text } }] });
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  recognizers.length = 0;
  vi.stubGlobal("webkitSpeechRecognition", MockRecognition);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("barge-in candidate detection", () => {
  it("does not interrupt when the microphone hears the speaker", () => {
    expect(isLikelyPlaybackEcho("Here is the answer", "Kaleb: Here is the answer to that.")).toBe(
      true,
    );
    expect(isLikelyPlaybackEcho("could you please", "Irony: Could you please clarify?")).toBe(true);
  });
  it("treats a new phrase or a clear stop command as user interruption", () => {
    expect(isLikelyPlaybackEcho("Wait hold on", "Irony: I was going to explain the app.")).toBe(
      false,
    );
    expect(isLikelyPlaybackEcho("Stop", "Irony: Stop and think a moment.")).toBe(false);
    expect(isLikelyPlaybackEcho("I completely disagree", "Kaleb: Here is what I think.")).toBe(
      false,
    );
  });
});

describe("hands-free conversational turn switching", () => {
  const reply: UIMessage = {
    id: "reply-1",
    role: "assistant",
    parts: [{ type: "text", text: "Irony: Here's what I wanted to explain to you." }],
  };

  it("stops an active reply on interim speech, then sends finalized speech without pressing Send", async () => {
    const onSend = vi.fn(async (_text: string) => undefined);
    const onCancelGeneration = vi.fn(async () => undefined);
    let playbackSignal: AbortSignal | null = null;
    const speakReply = vi.fn((_reply: UIMessage, signal: AbortSignal): Promise<void> => {
      playbackSignal = signal;
      return new Promise<void>((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    });
    const props = {
      enabled: true,
      messages: [] as UIMessage[],
      status: "ready",
      hasChatError: false,
      onSend,
      onCancelGeneration,
      onReplyStarted: vi.fn(),
      speakReply,
    };
    const { result, rerender, unmount } = renderHook((p: typeof props) => useWarRoomHandsFree(p), {
      initialProps: props,
    });
    expect(recognizers).toHaveLength(1);
    act(() => recognizers[0].say("Tell me about Ironclad"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onSend).toHaveBeenCalledWith("Tell me about Ironclad");
    expect(recognizers.length).toBeGreaterThanOrEqual(2);

    rerender({ ...props, messages: [reply] });
    expect(speakReply).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe("speaking");
    const microphone = recognizers[recognizers.length - 1];
    act(() => microphone.say("Here is what I wanted to explain", false));
    expect(playbackSignal!.aborted).toBe(false);
    expect(result.current.phase).toBe("speaking");

    act(() => microphone.say("Wait hold on", false));
    expect(playbackSignal!.aborted).toBe(true);
    expect(result.current.phase).toBe("listening");
    act(() => microphone.say("Wait hold on please", true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onSend).toHaveBeenNthCalledWith(2, "Wait hold on please");
    expect(onCancelGeneration).not.toHaveBeenCalled();
    unmount();
  });

  it("can cancel a still-generating answer and submit the next utterance", async () => {
    const onSend = vi.fn(async (_text: string) => undefined);
    const onCancelGeneration = vi.fn(async () => undefined);
    const props = {
      enabled: true,
      messages: [] as UIMessage[],
      status: "ready",
      hasChatError: false,
      onSend,
      onCancelGeneration,
      onReplyStarted: vi.fn(),
      speakReply: vi.fn(async (_reply: UIMessage, _signal: AbortSignal) => undefined),
    };
    const { unmount } = renderHook((p: typeof props) => useWarRoomHandsFree(p), {
      initialProps: props,
    });
    act(() => recognizers[0].say("First question", true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onSend).toHaveBeenCalledTimes(1);
    const liveMic = recognizers[recognizers.length - 1];
    act(() => liveMic.say("Actually change that", false));
    expect(onCancelGeneration).toHaveBeenCalledTimes(1);
    act(() => liveMic.say("Actually change that question", true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onSend).toHaveBeenNthCalledWith(2, "Actually change that question");
    unmount();
  });

  it("aborts speech and releases microphone when live talk is switched off", async () => {
    const onSend = vi.fn(async (_text: string) => undefined);
    const speakReply = vi.fn(
      (_reply: UIMessage, signal: AbortSignal) =>
        new Promise<void>((resolve, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
        ),
    );
    const props = {
      enabled: true,
      messages: [] as UIMessage[],
      status: "ready",
      hasChatError: false,
      onSend,
      onCancelGeneration: vi.fn(async () => undefined),
      onReplyStarted: vi.fn(),
      speakReply,
    };
    const { rerender } = renderHook((p: typeof props) => useWarRoomHandsFree(p), {
      initialProps: props,
    });
    act(() => recognizers[0].say("Please say something"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    rerender({ ...props, messages: [reply] });
    expect(speakReply).toHaveBeenCalledTimes(1);
    const signal = speakReply.mock.calls[0][1];
    rerender({ ...props, messages: [reply], enabled: false });
    expect(signal.aborted).toBe(true);
    expect(recognizers.some((r) => r.stop.mock.calls.length > 0)).toBe(true);
  });
});
