// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/lib/downloadFile", () => ({ downloadText: save }));
import { ConversationDownload } from "./conversation";

afterEach(() => { cleanup(); save.mockClear(); });

describe("reusable chat export", () => {
  it("hands a plain text transcript to the shared download helper", () => {
    render(<ConversationDownload aria-label="Save conversation" messages={[
      { id: "one", role: "user", parts: [{ type: "text", text: "Plan something constructive" }] },
      { id: "two", role: "assistant", parts: [{ type: "text", text: "Let's work on the next step." }] },
    ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Save conversation" }));
    expect(save).toHaveBeenCalledWith(
      "User: Plan something constructive\n\nAssistant: Let's work on the next step.",
      "caleb-war-room-conversation.txt",
    );
  });
});