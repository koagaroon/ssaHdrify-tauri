import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { buildFrontendNotices } from "./frontend-notices.mjs";
import { renderLicensePreview } from "./license-preview.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const notices = buildFrontendNotices(root);
const sections = notices.split("\n\n" + "=".repeat(72) + "\n\n");
const intro = readFileSync(
  new URL("../../src/assets/licenses/document-intro.txt", import.meta.url),
  "utf8"
);

const LEGAL_TEXT_SHA256 = {
  LICENSE: "605e9047a563c5c8396ffb18232aa4304ec56586aee537c45064c6fb425e44ad",
  "src/assets/fonts/inter/LICENSE.txt":
    "262481e844521b326f5ecd053e59b98c8b2da78c8ee1bdbb6e8174305e54935a",
  "src/assets/fonts/smiley-sans/LICENSE.txt":
    "9401f4050f1b66c26b6ccdc8b0e14a3c1cc37aac122eda84386f25854a9bec72",
  "src/assets/licenses/feather-LICENSE.txt":
    "308028e93fcf84972523cdf6e616f73168546b4953895f516d01287f16fe7bee",
};

describe("embedded license notices", () => {
  it("keeps the browser preview searchable and displays upstream markup literally", () => {
    const input = "<script>alert(1)</script> &lt; $&\n" + notices;
    const preview = renderLicensePreview(input);
    expect(preview).not.toContain("<script>");
    expect(preview).toContain("script-src 'none'");
    const blocks = [...preview.matchAll(/<div>([^<]*)<\/div>/gu)];
    expect(blocks.length).toBeGreaterThan(1);
    const text = blocks
      .map((match) => match[1])
      .join("")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
    expect(text).toBe(intro + "\n" + input);
  });

  it("preserves every complete legal payload byte-for-byte", () => {
    for (const [file, digest] of Object.entries(LEGAL_TEXT_SHA256)) {
      const text = readFileSync(new URL("../../" + file, import.meta.url), "utf8");
      expect(createHash("sha256").update(text, "utf8").digest("hex")).toBe(digest);
      expect(notices.includes(text), file).toBe(true);
    }
  });

  it("embeds the complete installed React-family notices in the offline viewer", () => {
    for (const name of ["react", "react-dom", "scheduler", "react-window"]) {
      const file = name === "react-window" ? "LICENSE.md" : "LICENSE";
      const license = readFileSync(
        new URL(`../../node_modules/${name}/${file}`, import.meta.url),
        "utf8"
      ).replace(/\r\n/gu, "\n");
      expect(notices).toContain(license);
      expect(notices).toContain(`Source: https://www.npmjs.com/package/${name}/v/`);
    }
  });

  it("includes the font engine and its third-party credits in the offline viewer", () => {
    for (const name of ["skera", "skrifa", "read-fonts", "write-fonts"]) {
      expect(notices).toContain(`Source: https://crates.io/crates/${name}/`);
    }
    expect(notices).toContain("HarfBuzz portions in Skera");
    expect(notices).toContain("based in part on the work of the FreeType Team");
    expect(notices).not.toContain("Source: https://crates.io/crates/fontcull");
  });

  it("ships the project GPL text and source location", () => {
    expect(intro).toContain("GPL-3.0-or-later");
    expect(intro).toContain("https://github.com/koagaroon/ssaHdrify-tauri");
    expect(intro).toContain("2021 ying, 2024–2025 gky99, 2026 koagaroon");
    expect(notices).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(notices).toContain("Version 3, 29 June 2007");
  });

  it("includes the complete published SQLite binding license and source attribution", () => {
    const nativeNotices = readFileSync(
      new URL("../../src/assets/licenses/native-notices.txt", import.meta.url),
      "utf8"
    ).replace(/\r\n/gu, "\n");
    const section = nativeNotices
      .split("\n\n" + "=".repeat(72) + "\n\n")
      .find((entry) => entry.startsWith("libsqlite3-sys "));
    const license = section?.match(
      /Copyright \(c\) 2014 The rusqlite developers\n[\s\S]*?\nTHE SOFTWARE\.\n/u
    )?.[0];
    expect(license).toBeDefined();
    expect(
      createHash("sha256")
        .update(license ?? "", "utf8")
        .digest("hex")
    ).toBe("c10c1f27337546471e5f7e4e97fdd398b35b9d4e126115dcd22de8d8e65abf6f");
    expect(notices).toContain(section);
    expect(section).toContain("Source: https://crates.io/crates/libsqlite3-sys/");
    expect(notices).toContain("SQLite's deliverable source is in the public domain.");
  });

  it("embeds the complete verified unicode-normalization code and data licenses", () => {
    for (const [file, sha256] of [
      ["LICENSE-MIT", "7b63ecd5f1902af1b63729947373683c32745c16a10e8e6292e2e2dcd7e90ae0"],
      ["LICENSE-UNICODE", "f7db81051789b729fea528a63ec4c938fdcb93d9d61d97dc8cc2e9df6d47f2a1"],
    ]) {
      const license = readFileSync(
        new URL(`../../src/assets/licenses/unicode-normalization-${file}.txt`, import.meta.url)
      );
      expect(createHash("sha256").update(license).digest("hex")).toBe(sha256);
      expect(notices).toContain(license.toString("utf8"));
    }
    expect(notices).toContain("Source: https://crates.io/crates/unicode-normalization/0.1.26");
  });

  it("preserves each bundled font's copyright header and complete OFL text", () => {
    expect(notices).toContain("Copyright (c) 2016 The Inter Project Authors");
    expect(notices).toContain("Copyright (c) 2022--2024, atelierAnchor");
    expect(notices).toContain("Reserved Font Name <Smiley> and <得意黑>");
    for (const name of ["Inter", "Smiley Sans"]) {
      const section = sections.find((entry) => entry.startsWith(name + "\nSource:"));
      expect(section).toContain("SIL OPEN FONT LICENSE Version 1.1");
      expect(section).toContain("OTHER DEALINGS IN THE FONT SOFTWARE.");
    }
  });

  it("includes the Feather MIT attribution used by interface glyphs", () => {
    const feather = sections.find((entry) => entry.startsWith("Feather icon attribution\n"));

    expect(feather).toContain("Copyright (c) 2013-2023 Cole Bemis");
    expect(feather).toContain("The MIT License (MIT)");
    expect(feather).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
  });
});
