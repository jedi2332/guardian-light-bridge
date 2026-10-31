import { afterEach, describe, expect, it, vi } from "vitest";
import { reportLovableError } from "./lovable-error-reporting";

const handler = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start/server-entry", () => ({ default: { fetch: handler } }));
import server from "../server";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); handler.mockReset(); });

describe("content-free operational diagnostics", () => {
  it("does not forward error content, prompt context or dynamic paths to operational reporting", () => {
    const captureException = vi.fn();
    vi.stubGlobal("window", { __lovableEvents: { captureException }, location: { pathname: "/private-secret" } });
    reportLovableError(new Error("chat-secret"), { body: "prompt-secret" });
    expect(captureException).toHaveBeenCalledOnce();
    const [error, context] = captureException.mock.calls[0];
    expect(error.message).toBe("Room page failed; private error details omitted.");
    expect(context).toEqual({ source: "react_error_boundary" });
  });

  it("keeps all API responses no-store without changing streamed content", async () => {
    handler.mockResolvedValue(new Response("private stream", { headers: { "Cache-Control": "public, max-age=3600" } }));
    const response = await server.fetch(new Request("http://localhost/api/chat"), {}, {});
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("private stream");
  });

  it("does not log raw thrown request errors or return them to another request", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    handler.mockRejectedValueOnce(new Error("private-request-secret"));
    const response = await server.fetch(new Request("http://localhost/api/tts"), {}, {});
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(log).toHaveBeenCalledWith("[room] Server request failed; content omitted.");
    expect(await response.text()).not.toContain("private-request-secret");
    handler.mockResolvedValueOnce(new Response("next-request"));
    expect(await (await server.fetch(new Request("http://localhost/api/chat"), {}, {})).text()).toBe("next-request");
  });
});