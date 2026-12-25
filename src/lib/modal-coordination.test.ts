import { describe, expect, it } from "vitest";
import { resolveAppModalVisibility } from "./modal-coordination";

describe("app modal coordination", () => {
  it("shows neither dialog when neither is requested", () => {
    expect(resolveAppModalVisibility(false, false)).toEqual({ cache: false, licenses: false });
  });

  it("keeps the license dialog in front of a requested cache review", () => {
    expect(resolveAppModalVisibility(false, true)).toEqual({ cache: false, licenses: true });
    expect(resolveAppModalVisibility(true, true)).toEqual({ cache: false, licenses: true });
    expect(resolveAppModalVisibility(true, false)).toEqual({ cache: true, licenses: false });
  });

  it("shows the cache dialog only on request", () => {
    expect(resolveAppModalVisibility(true, false)).toEqual({ cache: true, licenses: false });
  });
});
