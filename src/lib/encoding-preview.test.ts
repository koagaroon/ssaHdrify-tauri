import { describe, expect, it } from "vitest";
import { decodedTextSample } from "./encoding-preview";

describe("decoded subtitle preview", () => {
  it("finds text after an ASCII script header and bounds the preview", () => {
    const sample = decodedTextSample("header\r\n".repeat(5000) + "谢谢" + "A".repeat(10000));
    expect(sample).toContain("谢谢");
    expect(sample.length).toBeLessThan(660);
  });

  it("preserves separate lines, removes invisible controls and never splits a surrogate pair", () => {
    expect(decodedTextSample("one\r\ntwo\u202e\rthree")).toBe("one\ntwo\nthree");
    const crossing = "é" + "a".repeat(638) + "🌅";
    expect(decodedTextSample(crossing)).toContain("…");
    expect(decodedTextSample(crossing)).not.toMatch(/[\ud800-\udfff]/u);
    expect(decodedTextSample("")).toBe("");
  });
});
