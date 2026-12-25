import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkFontCache, updateFontCache } from "./font-cache-ui-state";
import {
  clearFontCache,
  detectFontCacheDrift,
  openFontCache,
  rescanFontCacheDrift,
} from "./tauri-api";

vi.mock("./tauri-api", () => ({
  openFontCache: vi.fn(),
  detectFontCacheDrift: vi.fn(),
  clearFontCache: vi.fn(),
  rescanFontCacheDrift: vi.fn(),
}));

const ready = { available: true, schemaMismatch: false, path: "cache.sqlite" };
const empty = { added: [], modified: [], removed: [] };

describe("font cache checks", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(openFontCache).mockResolvedValue(ready);
  });

  it("never reads or clears incompatible entries during the check", async () => {
    vi.mocked(openFontCache).mockResolvedValue({
      ...ready,
      available: false,
      schemaMismatch: true,
    });
    expect(await checkFontCache()).toEqual({ kind: "incompatible" });
    expect(detectFontCacheDrift).not.toHaveBeenCalled();
    expect(clearFontCache).not.toHaveBeenCalled();
    expect(rescanFontCacheDrift).not.toHaveBeenCalled();
  });

  it("does not report zero changed sources as out of date", async () => {
    vi.mocked(detectFontCacheDrift).mockResolvedValue(empty);
    expect(await checkFontCache()).toEqual({ kind: "ready" });
  });

  it.each(["modified", "removed"])(
    "offers a review for a %s source without rescanning",
    async (key) => {
      const drift = { ...empty, [key]: [{ sourceRoot: "fonts", scope: "recursive" }] };
      vi.mocked(detectFontCacheDrift).mockResolvedValue(drift);
      expect(await checkFontCache()).toEqual({ kind: "changed", drift });
      expect(rescanFontCacheDrift).not.toHaveBeenCalled();
    }
  );

  it("separates a failed folder check from a missing or inaccessible index", async () => {
    vi.mocked(openFontCache)
      .mockRejectedValueOnce(new Error("open failed"))
      .mockResolvedValueOnce({ ...ready, available: false });
    vi.mocked(detectFontCacheDrift).mockRejectedValue(new Error("folder unavailable"));
    expect(await checkFontCache()).toEqual({ kind: "unavailable" });
    expect(await checkFontCache()).toEqual({ kind: "unavailable" });
    expect(await checkFontCache()).toEqual({ kind: "checkFailed" });
    expect(detectFontCacheDrift).toHaveBeenCalledOnce();
  });

  it("keeps failed refreshes distinct from completed operations", async () => {
    vi.mocked(rescanFontCacheDrift).mockRejectedValue(new Error("failed to rescan"));
    await expect(updateFontCache("rescan")).rejects.toThrow("failed to rescan");
    expect(clearFontCache).not.toHaveBeenCalled();
  });
});
