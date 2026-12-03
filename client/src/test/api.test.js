import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiFetch, registerUnauthorizedHandler } from "../lib/api.js";

describe("apiFetch", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ success: true }),
      })
    );
  });

  it("sends credentials and JSON Content-Type header", async () => {
    await apiFetch("/api/health", {
      method: "POST",
      body: JSON.stringify({ ping: true }),
    });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/health$/),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
      })
    );
  });

  it("does not force Content-Type when sending FormData", async () => {
    const formData = new FormData();
    formData.append("file", new Blob(["hello"]), "note.txt");

    await apiFetch("/api/documents/upload", {
      method: "POST",
      body: formData,
    });

    const [, options] = fetch.mock.calls[0];
    expect(options.headers["Content-Type"]).toBeUndefined();
    expect(options.credentials).toBe("include");
  });

  it("triggers registered unauthorized handler on 401 when refresh fails", async () => {
    const onUnauth = vi.fn();
    registerUnauthorizedHandler(onUnauth);
    fetch.mockResolvedValue({ status: 401, ok: false });

    const res = await apiFetch("/api/auth/me");
    expect(res.status).toBe(401);
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });

  it("refreshes access token on 401 and retries request once", async () => {
    const onUnauth = vi.fn();
    registerUnauthorizedHandler(onUnauth);
    fetch
      .mockResolvedValueOnce({ status: 401, ok: false })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ data: { accessToken: "new-token-123" } }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ data: { id: 1 } }),
      });

    const res = await apiFetch("/api/auth/me");
    expect(res.status).toBe(200);
    expect(onUnauth).not.toHaveBeenCalled();
  });
});
