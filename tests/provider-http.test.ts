import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProviderMetadata } from "../server/provider-http";
afterEach(() => vi.unstubAllGlobals());
describe("只读模型连接重试", () => {
  it("短暂繁忙只重试一次，并保持 GET", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("busy", { status: 503, headers: { "retry-after": "0" } }),
      )
      .mockResolvedValueOnce(new Response("{}"));
    vi.stubGlobal("fetch", request);
    expect(
      (await fetchProviderMetadata("https://example.test/models", {})).status,
    ).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.every((c) => c[1].method === "GET")).toBe(true);
  });
  it("认证错误或较长 Retry-After 不重试", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response("denied", { status: 403 }))
      .mockResolvedValueOnce(
        new Response("busy", { status: 429, headers: { "retry-after": "30" } }),
      );
    vi.stubGlobal("fetch", request);
    expect(
      (await fetchProviderMetadata("https://example.test/models", {})).status,
    ).toBe(403);
    expect(
      (await fetchProviderMetadata("https://example.test/models", {})).status,
    ).toBe(429);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("取消中的连接不触发新请求", async () => {
    const controller = new AbortController();
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    controller.abort();
    await expect(
      fetchProviderMetadata(
        "https://example.test/models",
        {},
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(request).not.toHaveBeenCalled();
  });
});
