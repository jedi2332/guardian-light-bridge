import { describe, expect, it } from "vitest";
import { parseRecognizedTurn } from "./use-war-room-hands-free";

describe("hands-free recognition transcript", () => {
  it("keeps interim text visible but not eligible to send", () => {
    expect(parseRecognizedTurn([{ isFinal: false, 0: { transcript: "Hello, Kaleb" } }])).toEqual({
      text: "Hello, Kaleb",
      finalText: "",
      hasInterim: true,
    });
  });

  it("accumulates multiple final phrases into one turn", () => {
    expect(
      parseRecognizedTurn([
        { isFinal: true, 0: { transcript: "Hello" } },
        { isFinal: true, 0: { transcript: "can you hear me?" } },
      ]),
    ).toEqual({
      text: "Hello can you hear me?",
      finalText: "Hello can you hear me?",
      hasInterim: false,
    });
  });

  it("waits for interim speech to finish before submitting", () => {
    expect(
      parseRecognizedTurn([
        { isFinal: true, 0: { transcript: "I was thinking" } },
        { isFinal: false, 0: { transcript: "about something" } },
      ]),
    ).toEqual({
      text: "I was thinking about something",
      finalText: "I was thinking",
      hasInterim: true,
    });
  });

  it("ignores empty recognition events", () => {
    expect(parseRecognizedTurn([])).toEqual({ text: "", finalText: "", hasInterim: false });
  });
});
