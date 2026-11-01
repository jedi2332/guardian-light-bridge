import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { mergeSavedMessages } from "./room-recovery";

const message = (id: string, text = id): UIMessage => ({ id, role: "user", parts: [{ type: "text", text }] });
describe("saved room recovery", () => {
  it("retains divergent histories even with the same count and final ID", () => {
    expect(mergeSavedMessages([message("db"), message("last")], [message("local"), message("last")]).map(m => m.id))
      .toEqual(["db", "last", "local"]);
  });
  it("keeps newer live messages and the longest interrupted reply", () => {
    const result = mergeSavedMessages([message("reply", "complete reply")], [message("reply", "partial"), message("new")]);
    expect(result).toEqual([message("reply", "complete reply"), message("new")]);
  });
  it("restores an attachment URL omitted from the compact backup", () => {
    const full: UIMessage = { id: "file", role: "user", parts: [{ type: "file", filename: "pic.png", mediaType: "image/png", url: "data:image/png;base64,YQ==" }] };
    const compact: UIMessage = { ...full, parts: [{ type: "file", filename: "pic.png", mediaType: "image/png", url: "" }] };
    expect(mergeSavedMessages([full], [compact])).toEqual([full]);
  });
});