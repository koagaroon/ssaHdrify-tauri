import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASS_PROPERTIES, EXAMPLE_STYLE, type Appearance } from "./ass-style";
import { changeStylePreset, loadStylePresets, PRESET_LIMIT } from "./style-presets";

const outline: Appearance = { line: EXAMPLE_STYLE, fields: ["Outline"] };
const full: Appearance = { line: EXAMPLE_STYLE, fields: ASS_PROPERTIES };
const saved = { name: "Captions", ...outline };
let data: string | null;
const store = {
  getItem: () => data,
  setItem: vi.fn((_key: string, value: string) => {
    data = value;
  }),
};

beforeEach(() => {
  data = null;
  store.setItem.mockClear();
  vi.stubGlobal("localStorage", store);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("device-local style presets", () => {
  it("persists, renames, copies, updates and deletes without changing the original", () => {
    function contents() {
      return loadStylePresets().presets;
    }
    expect(changeStylePreset(loadStylePresets(), "save", "", "Captions", outline).error).toBeNull();
    expect(contents()).toEqual([saved]);
    expect(
      changeStylePreset(loadStylePresets(), "duplicate", "Captions", "Copy", full).error
    ).toBeNull();
    expect(contents()[1]).toEqual({ ...saved, name: "Copy" });
    expect(changeStylePreset(loadStylePresets(), "rename", "Copy", "Other", full).error).toBeNull();
    expect(contents()[1]).toEqual({ ...saved, name: "Other" });
    expect(changeStylePreset(loadStylePresets(), "update", "Other", "", full).error).toBeNull();
    expect(contents()).toEqual([saved, { ...full, name: "Other" }]);
    expect(changeStylePreset(loadStylePresets(), "delete", "Other", "", full).error).toBeNull();
    expect(contents()).toEqual([saved]);
  });
  it("rejects invalid, duplicate and visually equivalent names", () => {
    data = JSON.stringify([{ ...saved, name: "Café" }]);
    for (const name of ["   ", "foo\nbar", "\u200b", "X".repeat(257), "  CAFE\u0301  "]) {
      expect(changeStylePreset(loadStylePresets(), "save", "", name, outline).error).not.toBeNull();
    }
    expect(store.setItem).not.toHaveBeenCalled();
  });
  it("does not overwrite concurrent changes", () => {
    const original = loadStylePresets();
    data = JSON.stringify([saved]);
    expect(changeStylePreset(original, "save", "", "New", outline).error).toBe("stale");
    expect(store.setItem).not.toHaveBeenCalled();
  });
  it.each([
    "{",
    "null",
    "{}",
    "[null]",
    JSON.stringify([saved, saved]),
    JSON.stringify([{ ...saved, unexpected: { nested: true } }]),
    JSON.stringify([{ ...saved, fields: ["Name"] }]),
    JSON.stringify([{ ...saved, line: "Style: invalid" }]),
  ])("does not overwrite corrupt entry %#", (bad) => {
    data = bad;
    const library = loadStylePresets();
    expect(library.error).toBe("corrupt");
    expect(changeStylePreset(library, "save", "", "New", outline).error).toBe("corrupt");
    expect(store.setItem).not.toHaveBeenCalled();
  });
  it("surfaces failed reads and writes without reporting success", () => {
    store.setItem.mockImplementationOnce(() => {
      throw new Error("Quota");
    });
    const library = loadStylePresets();
    expect(changeStylePreset(library, "save", "", "New", outline).error).toBe("storage");
    expect(library.presets).toEqual([]);
    vi.stubGlobal("localStorage", undefined);
    expect(loadStylePresets().error).toBe("storage");
  });
  it("limits the library but permits removal when full", () => {
    data = JSON.stringify(
      Array.from({ length: PRESET_LIMIT - 1 }, (_, i) => ({ ...saved, name: String(i) }))
    );
    expect(changeStylePreset(loadStylePresets(), "save", "", "Last", full).error).toBeNull();
    expect(changeStylePreset(loadStylePresets(), "duplicate", "Last", "Overflow", full).error).toBe(
      "limit"
    );
    expect(changeStylePreset(loadStylePresets(), "delete", "Last", "", full).error).toBeNull();
  });
});
