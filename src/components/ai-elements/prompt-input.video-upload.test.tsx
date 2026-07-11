// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  PromptInput,
  PromptInputProvider,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "./prompt-input";

describe("PromptInput video uploads", () => {
  it("keeps video files as local blob URLs instead of base64 payloads", async () => {
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-video");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const onSubmit = vi.fn<(message: PromptInputMessage) => void>();

    render(
      <PromptInputProvider>
        <PromptInput onSubmit={(message) => onSubmit(message)} accept="video/*" multiple maxFileSize={500 * 1024 * 1024}>
          <PromptInputTextarea />
          <PromptInputSubmit />
        </PromptInput>
      </PromptInputProvider>,
    );

    const input = screen.getByLabelText("Upload files") as HTMLInputElement;
    const file = new File([new Uint8Array([0, 1, 2, 3])], "dummy.mp4", { type: "video/mp4" });

    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const message = onSubmit.mock.calls[0][0];

    expect(createObjectURL).toHaveBeenCalledWith(file);
    expect(message.files).toHaveLength(1);
    expect(message.files[0]).toMatchObject({
      filename: "dummy.mp4",
      mediaType: "video/mp4",
      type: "file",
      url: "blob:test-video",
    });
    expect(message.files[0].url).not.toMatch(/^data:/);
  });
});