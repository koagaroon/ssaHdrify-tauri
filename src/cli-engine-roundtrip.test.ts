/**
 * Round-trip GUI ↔ CLI byte-equivalence tests.
 *
 * Contract: same input + same arguments → GUI's full-flow output and
 * CLI's full-flow output must be byte-identical.
 * This file pins that contract so a future refactor that drifts the CLI
 * wrapper (default resolution, output-path computation, intermediate
 * argument shape) fails before it ships.
 *
 * Both sides import from the same shared engine modules
 * (hdr-convert/*, timing-shift/*), so byte equality is a structural
 * property — but only as long as both wrappers keep calling the same
 * functions with the same arguments. These tests assert that property
 * by replaying the GUI's call sequence inline and comparing.
 */
import { describe, it, expect } from "vitest";

import {
  convertHdr,
  convertShift,
  planFontEmbed,
  planRename,
  resolveEmbedOutputPath,
  resolveHdrOutputPath,
  resolveShiftOutputPath,
} from "./cli-engine-entry";
import { DEFAULT_BRIGHTNESS, type Eotf } from "./features/hdr-convert/color-engine";
import { processAssContent } from "./features/hdr-convert/ass-processor";
import {
  DEFAULT_STYLE,
  convertTextCueSubtitleToAss,
  isConvertible,
  isNativeAss,
} from "./features/hdr-convert/srt-converter";
import { DEFAULT_TEMPLATE, resolveOutputPath } from "./features/hdr-convert/output-naming";
import { deriveShiftedPath, shiftSubtitles } from "./features/timing-shift/timing-engine";
import { deriveEmbeddedPath } from "./features/font-embed/font-embedder";
import {
  buildPairings,
  deriveRenameOutputPath,
  parseFilename,
} from "./features/batch-rename/pairing-engine";

// ── Fixtures ─────────────────────────────────────────────

const ASS_FIXTURE = [
  "[Script Info]",
  "ScriptType: v4.00+",
  "",
  "[V4+ Styles]",
  "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
  "Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,10,10,10,1",
  "",
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  "Dialogue: 0,0:00:00.00,0:00:05.00,Default,,0,0,0,,{\\c&H00FF00&}Hello world",
  "Dialogue: 0,0:00:05.00,0:00:10.00,Default,,0,0,0,,Plain dialogue line",
].join("\n");

const SRT_FIXTURE = [
  "1",
  "00:00:00,000 --> 00:00:01,500",
  '<font color="#FF0000">Red</font> opening',
  "",
  "2",
  "00:00:01,500 --> 00:00:03,000",
  "Plain second line",
  "",
].join("\n");

const VTT_FIXTURE = [
  "WEBVTT",
  "",
  "cue-a",
  "00:00:00.000 --> 00:00:01.500 line:90% position:50%",
  "<i>Web</i> cue",
  "",
  "00:00:01.500 --> 00:00:03.000",
  "Plain second cue",
  "",
].join("\n");

// GUI replay of the HDR-Convert tab's per-file imperative flow
// (HdrConvert.tsx:365-397). Mirrors what processAssContent /
// text-cue conversion produces for a given (content, brightness, eotf)
// tuple.
function guiHdrFlow(
  inputPath: string,
  content: string,
  eotf: Eotf,
  brightness: number,
  outputTemplate: string
): { outputPath: string; content: string } {
  const fileName = inputPath.replace(/\\/g, "/").split("/").pop() ?? inputPath;
  const outputPath = resolveOutputPath(inputPath, outputTemplate, eotf);

  if (isNativeAss(fileName)) {
    return { outputPath, content: processAssContent(content, brightness, eotf) };
  }

  if (isConvertible(fileName)) {
    const { content: rawAss } = convertTextCueSubtitleToAss(content, DEFAULT_STYLE);
    return { outputPath, content: processAssContent(rawAss, brightness, eotf) };
  }

  throw new Error(`Unsupported subtitle format: ${fileName}`);
}

describe("HDR convert — GUI ↔ CLI byte equivalence", () => {
  const inputAss = "C:\\subs\\episode01.ass";
  const inputSrt = "C:\\subs\\episode02.srt";
  const inputVtt = "C:\\subs\\episode03.vtt";
  const inputSub = "C:\\subs\\episode04.sub";

  it("ASS path produces byte-identical output for shared (content, brightness, eotf)", () => {
    const cli = convertHdr({
      inputPath: inputAss,
      content: ASS_FIXTURE,
      eotf: "PQ",
      brightness: 1000,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputAss, ASS_FIXTURE, "PQ", 1000, DEFAULT_TEMPLATE);

    expect(cli.outputPath).toBe(gui.outputPath);
    expect(cli.content).toBe(gui.content);
  });

  it("SRT path produces byte-identical output through the same conversion chain", () => {
    const cli = convertHdr({
      inputPath: inputSrt,
      content: SRT_FIXTURE,
      eotf: "HLG",
      brightness: 1000,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputSrt, SRT_FIXTURE, "HLG", 1000, DEFAULT_TEMPLATE);

    expect(cli.outputPath).toBe(gui.outputPath);
    expect(cli.content).toBe(gui.content);
  });

  it("WebVTT path produces byte-identical generated ASS output", () => {
    const cli = convertHdr({
      inputPath: inputVtt,
      content: VTT_FIXTURE,
      eotf: "PQ",
      brightness: 203,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputVtt, VTT_FIXTURE, "PQ", 203, DEFAULT_TEMPLATE);

    expect(cli.outputPath).toBe(gui.outputPath);
    expect(cli.outputPath).toBe("C:\\subs\\episode03.hdr.ass");
    expect(cli.content).toBe(gui.content);
    expect(cli.content).toContain("Web");
    expect(cli.content).not.toContain("line:90%");
  });

  it("MicroDVD Auto FPS produces byte-identical GUI and CLI output", () => {
    const content = "{1}{1}25.000\r\n{25}{50}Declared timing\r\n";
    const cli = convertHdr({
      inputPath: inputSub,
      content,
      eotf: "PQ",
      brightness: 1000,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputSub, content, "PQ", 1000, DEFAULT_TEMPLATE);

    expect(cli.outputPath).toBe(gui.outputPath);
    expect(cli.content).toBe(gui.content);
    expect(cli.content).toContain("0:00:01.00,0:00:02.00");
    expect(cli.content.match(/^Dialogue:/gm)).toHaveLength(1);
  });

  it("CLI applies DEFAULT_BRIGHTNESS when brightness is omitted, matching GUI default state", () => {
    const cli = convertHdr({
      inputPath: inputAss,
      content: ASS_FIXTURE,
      eotf: "PQ",
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputAss, ASS_FIXTURE, "PQ", DEFAULT_BRIGHTNESS, DEFAULT_TEMPLATE);

    expect(cli.content).toBe(gui.content);
  });

  it("native-ASS input returns skippedCount = 0 regardless of content", () => {
    // The CLI HDR ASS branch routes through processAssContent (line-
    // based), NOT through parseSubtitle's MAX_CAPTION_TEXT_LEN
    // placeholder path. So the `skippedCount` field's documented
    // invariant ("Always 0 for native-ASS input") must hold for any
    // ASS content this branch accepts. A future refactor that swapped
    // the ASS path to route through parseSubtitle would change this
    // behavior without surfacing — pinning the invariant here makes
    // the regression visible at test time.
    const cli = convertHdr({
      inputPath: inputAss,
      content: ASS_FIXTURE,
      eotf: "PQ",
      brightness: 1000,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    expect(cli.skippedCount).toBe(0);
  });

  it("oversized SRT caption produces byte-identical filtered output + non-zero skippedCount", () => {
    // Exercise the `.filter(c => !c.skipped)` introduced in dba6445.
    // Without an oversized fixture, the byte-equivalence test runs
    // through the filter on inputs that produce zero placeholders;
    // a regression dropping the filter from production XOR mirror
    // wouldn't fail. This fixture has one >64 KB caption + one
    // ordinary caption, so the parser emits a skipped placeholder
    // for the first and a real caption for the second. The filter
    // drops the placeholder; both CLI and mirror must produce
    // identical output AND the CLI must report skippedCount = 1.
    const huge = "A".repeat(65_000); // > MAX_CAPTION_TEXT_LEN (64,000)
    const oversizedSrt = [
      "1",
      "00:00:00,000 --> 00:00:01,000",
      huge,
      "",
      "2",
      "00:00:01,000 --> 00:00:02,000",
      "Normal caption",
      "",
    ].join("\n");

    const cli = convertHdr({
      inputPath: inputSrt,
      content: oversizedSrt,
      eotf: "PQ",
      brightness: 1000,
      outputTemplate: DEFAULT_TEMPLATE,
    });
    const gui = guiHdrFlow(inputSrt, oversizedSrt, "PQ", 1000, DEFAULT_TEMPLATE);

    expect(cli.outputPath).toBe(gui.outputPath);
    expect(cli.content).toBe(gui.content);
    expect(cli.skippedCount).toBe(1);
    // The kept caption survives into the rendered ASS; the skipped
    // one does not. Both halves matter — pinning only "skippedCount
    // > 0" without checking the kept caption made it through would
    // pass a buggy filter that dropped everything.
    expect(cli.content).toContain("Normal caption");
    expect(cli.content).not.toContain(huge);
  });

  it("ASS GUI and CLI paths convert colors and preserve LF, CRLF, and bare CR", () => {
    for (const eol of ["\n", "\r\n", "\r"]) {
      const content = ASS_FIXTURE.replace(/\n/g, eol);
      const cli = convertHdr({
        inputPath: inputAss,
        content,
        eotf: "PQ",
        brightness: 203,
        outputTemplate: DEFAULT_TEMPLATE,
      });
      const gui = guiHdrFlow(inputAss, content, "PQ", 203, DEFAULT_TEMPLATE);
      expect(cli.outputPath).toBe(gui.outputPath);
      expect(cli.content).toBe(gui.content);
      expect(cli.content).toContain("&H00949494");
      expect(cli.content).not.toContain("&H00FFFFFF");
      expect(cli.content.match(/\r\n|\r|\n/g)).toEqual(content.match(/\r\n|\r|\n/g));
    }
  });
});

describe("Time shift — GUI ↔ CLI byte equivalence", () => {
  const input = "C:\\subs\\episode01.ass";

  it("default output path matches deriveShiftedPath exactly when no template is given", () => {
    const cli = convertShift({
      inputPath: input,
      content: ASS_FIXTURE,
      offsetMs: 2500,
    });
    const guiResult = shiftSubtitles(ASS_FIXTURE, { offsetMs: 2500 });
    const guiOutputPath = deriveShiftedPath(input);

    expect(cli.outputPath).toBe(guiOutputPath);
    expect(cli.content).toBe(guiResult.content);
    expect(cli.format).toBe(guiResult.format);
    expect(cli.captionCount).toBe(guiResult.captionCount);
  });

  it("threshold-gated shift produces same content as direct shiftSubtitles call", () => {
    const cli = convertShift({
      inputPath: input,
      content: ASS_FIXTURE,
      offsetMs: -500,
      thresholdMs: 5_000,
    });
    const gui = shiftSubtitles(ASS_FIXTURE, {
      offsetMs: -500,
      thresholdMs: 5_000,
    });

    expect(cli.content).toBe(gui.content);
    expect(cli.shiftedCount).toBe(gui.preview.filter((p) => p.wasShifted).length);
  });

  it("template-driven shift path matches deriveShiftedPath for the default template", () => {
    // Production CLI always supplies output_template (clap's default is
    // "{name}.shifted{ext}"); the no-template branch above only covers
    // the API-internal fallback. This pins the template-driven branch
    // in resolveShiftOutputPath so a future refactor that drifts it
    // from deriveShiftedPath surfaces here.
    const cli = convertShift({
      inputPath: input,
      content: ASS_FIXTURE,
      offsetMs: 1000,
      outputTemplate: "{name}.shifted{ext}",
    });
    const guiResult = shiftSubtitles(ASS_FIXTURE, { offsetMs: 1000 });

    expect(cli.outputPath).toBe(deriveShiftedPath(input));
    expect(cli.content).toBe(guiResult.content);
  });

  it("MicroDVD declaration drives both GUI and CLI shift timing", () => {
    const inputPath = "C:\\subs\\episode02.sub";
    const content = "{1}{1}25.000\r\n{25}{50}Hello\r\n";
    const cli = convertShift({ inputPath, content, offsetMs: 1000 });
    const gui = shiftSubtitles(content, { offsetMs: 1000 });

    expect(cli.content).toBe(gui.content);
    expect(cli.content).toBe("{1}{1}25.000\r\n{50}{75}Hello\r\n");
    expect(cli.captionCount).toBe(1);
  });
});

// Helper: extract the filename with either Windows separator style.
function fileNameOf(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  return slash >= 0 ? normalized.slice(slash + 1) : normalized;
}

describe("Rename plan — GUI ↔ CLI byte equivalence", () => {
  const video = "C:\\media\\[Group][Show][01][1080p].mkv";
  const subSc = "C:\\media\\[Group][Show][01][1080p].sc.ass";
  const subTc = "C:\\media\\[Group][Show][01][1080p].tc.ass";

  it("auto mode produces the same outputPath the GUI's BatchRename flow would write", () => {
    const cli = planRename({
      paths: [video, subSc, subTc],
      mode: "copy_to_video",
      langs: "auto",
    });

    // GUI replay (BatchRename.tsx): parseFilename → buildPairings → take
    // selected rows → deriveRenameOutputPath. Both wrappers route
    // through pairing-engine, so byte equality is structural — this
    // test pins it against drift in the CLI wrapper's call sequence.
    const guiVideos = [video].map((p) => parseFilename(p, fileNameOf(p)));
    const guiSubtitles = [subSc, subTc].map((p) => parseFilename(p, fileNameOf(p)));
    const guiOutputs = buildPairings(guiVideos, guiSubtitles)
      .filter((row) => row.selected && row.video && row.subtitle)
      .map((row) =>
        deriveRenameOutputPath(row.video!.path, row.subtitle!.path, "copy_to_video", null)
      );

    expect(cli.pairings.map((p) => p.outputPath)).toEqual(guiOutputs);
  });
});

describe("Cheap resolver ↔ heavy converter byte equivalence", () => {
  // The CLI shell calls cheap path-only resolvers (resolveHdrOutputPath,
  // resolveShiftOutputPath, resolveEmbedOutputPath) BEFORE the heavy
  // conversion call to dedup outputs and skip-on-exists. This contract
  // — cheap and heavy must produce identical outputPath bytes for the
  // same inputs — is load-bearing: a drift in template defaulting
  // between resolver and converter would silently break dedup/exists
  // semantics. These tests pin it.
  const inputAss = "C:\\subs\\episode01.ass";

  it("resolveHdrOutputPath matches convertHdr.outputPath for the default template", () => {
    const req = {
      inputPath: inputAss,
      eotf: "PQ" as const,
      outputTemplate: DEFAULT_TEMPLATE,
    };
    const cheap = resolveHdrOutputPath(req);
    const heavy = convertHdr({
      ...req,
      content: ASS_FIXTURE,
      brightness: 1000,
    });
    expect(cheap).toBe(heavy.outputPath);
  });

  it("rejects 1001 nits for HLG but keeps PQ at 10000 nits", () => {
    const request = { inputPath: inputAss, content: ASS_FIXTURE };
    expect(() => convertHdr({ ...request, eotf: "HLG", brightness: 1001 })).toThrow(/HLG.*1000/);
    expect(convertHdr({ ...request, eotf: "PQ", brightness: 10000 }).content).toBe(
      processAssContent(ASS_FIXTURE, 10000, "PQ")
    );
  });

  it("resolveHdrOutputPath matches convertHdr.outputPath for HLG / custom template / brightness defaults", () => {
    const req = {
      inputPath: inputAss,
      eotf: "HLG" as const,
      outputTemplate: "{name}.{eotf}.ass",
    };
    const cheap = resolveHdrOutputPath(req);
    const heavy = convertHdr({ ...req, content: ASS_FIXTURE });
    expect(cheap).toBe(heavy.outputPath);
  });

  it("resolveShiftOutputPath matches convertShift.outputPath for the default template", () => {
    const req = {
      inputPath: inputAss,
      outputTemplate: "{name}.shifted{ext}",
    };
    const cheap = resolveShiftOutputPath(req);
    const heavy = convertShift({
      ...req,
      content: ASS_FIXTURE,
      offsetMs: 500,
    });
    expect(cheap).toBe(heavy.outputPath);
  });

  it("resolveShiftOutputPath rejects output names ending in an ASCII dot or space", () => {
    for (const outputTemplate of ["{name}{ext}.", "{name}{ext} "]) {
      expect(() => resolveShiftOutputPath({ inputPath: inputAss, outputTemplate })).toThrow(
        /cannot end with an ASCII space or dot/
      );
    }
  });

  it("resolveEmbedOutputPath matches planFontEmbed.outputPath for the default template", () => {
    const embedAss = [
      "[Script Info]",
      "Title: Embed Cheap-vs-Heavy",
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname, Fontsize, Bold, Italic",
      "Style: Default,Arial,20,0,0",
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Text",
      "Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hi",
      "",
    ].join("\n");
    const req = {
      inputPath: inputAss,
      outputTemplate: "{name}.embed.ass",
    };
    const cheap = resolveEmbedOutputPath(req);
    const heavy = planFontEmbed({ ...req, content: embedAss });
    expect(cheap).toBe(heavy.outputPath);
  });

  // Regression: 2026-05-09 forum tester reported HDR failing on
  // `cat.ass` from cwd `Z:\` — Rust shell joined to `Z:\cat.ass` →
  // resolver rejected because the prior decomposition extracted dir as
  // `Z:` and a stray `^[A-Za-z]:$/` check conflated drive-rooted with
  // drive-relative. After the shared-helper extraction, all three
  // resolvers must accept drive-rooted files at byte parity with their
  // heavy counterparts.
  describe("drive-root file regression (Z:\\cat.ass)", () => {
    const driveRootInput = "Z:\\cat.ass";

    it("HDR resolver/converter accept and produce Z:\\cat.hdr.ass", () => {
      const req = {
        inputPath: driveRootInput,
        eotf: "PQ" as const,
        outputTemplate: DEFAULT_TEMPLATE,
      };
      const cheap = resolveHdrOutputPath(req);
      const heavy = convertHdr({ ...req, content: ASS_FIXTURE });
      expect(cheap).toBe("Z:\\cat.hdr.ass");
      expect(heavy.outputPath).toBe("Z:\\cat.hdr.ass");
    });

    it("Shift resolver/converter accept and produce Z:\\cat.shifted.ass", () => {
      const req = {
        inputPath: driveRootInput,
        outputTemplate: "{name}.shifted{ext}",
      };
      const cheap = resolveShiftOutputPath(req);
      const heavy = convertShift({ ...req, content: ASS_FIXTURE, offsetMs: 500 });
      expect(cheap).toBe("Z:\\cat.shifted.ass");
      expect(heavy.outputPath).toBe("Z:\\cat.shifted.ass");
    });

    it("Embed resolver/planner accept and produce Z:\\cat.embed.ass", () => {
      const embedAss = [
        "[Script Info]",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, Bold, Italic",
        "Style: Default,Arial,20,0,0",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Text",
        "Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hi",
        "",
      ].join("\n");
      const req = {
        inputPath: driveRootInput,
        outputTemplate: "{name}.embed.ass",
      };
      const cheap = resolveEmbedOutputPath(req);
      const heavy = planFontEmbed({ ...req, content: embedAss });
      expect(cheap).toBe("Z:\\cat.embed.ass");
      expect(heavy.outputPath).toBe("Z:\\cat.embed.ass");
    });

    it("GUI deriveShiftedPath accepts drive-root input", () => {
      expect(deriveShiftedPath(driveRootInput)).toBe("Z:\\cat.shifted.ass");
    });

    it("GUI deriveEmbeddedPath accepts drive-root input", () => {
      expect(deriveEmbeddedPath(driveRootInput)).toBe("Z:\\cat.embedded.ass");
    });
  });
});

describe("Font embed plan — GUI ↔ CLI byte equivalence", () => {
  const ASS_FOR_EMBED = [
    "[Script Info]",
    "Title: Embed Roundtrip",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, Bold, Italic",
    "Style: Default,Arial,20,0,0",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Text",
    "Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hello",
    "",
  ].join("\n");

  it("default template produces the same outputPath the GUI's deriveEmbeddedPath would write", () => {
    const inputPath = "C:\\subs\\episode.ass";

    // CLI uses cli-engine-entry's resolveEmbedOutputPath for the
    // default "{name}.embed.ass" template; GUI uses deriveEmbeddedPath
    // which produces "{name}.embedded.ass". They differ deliberately
    // (CLI defaults to a shorter infix, GUI defaults to the longer
    // one) — but if a caller passes the GUI's "{name}.embedded.ass"
    // template explicitly, the two paths must match exactly.
    const cli = planFontEmbed({
      inputPath,
      content: ASS_FOR_EMBED,
      outputTemplate: "{name}.embedded.ass",
    });

    expect(cli.outputPath).toBe(deriveEmbeddedPath(inputPath));
  });
});

describe("Shift / Embed resolvers — strict-throw on unknown tokens", () => {
  // Companion to output-naming.test.ts's HDR coverage. Pins that the
  // strict-throw introduced in path-validation.ts surfaces
  // through the CLI engine's Shift and Embed entry points, not just at
  // the substituteTemplate helper level. A future regression that
  // re-loosened either resolver wouldn't fail without this.
  const INPUT = "C:\\subs\\episode01.ass";

  it("resolveShiftOutputPath throws on unknown token", () => {
    expect(() => resolveShiftOutputPath({ inputPath: INPUT, outputTemplate: "{xyz}.ass" })).toThrow(
      /unknown token/
    );
  });

  it("resolveEmbedOutputPath throws on unknown token", () => {
    expect(() => resolveEmbedOutputPath({ inputPath: INPUT, outputTemplate: "{xyz}.ass" })).toThrow(
      /unknown token/
    );
  });

  it("resolveShiftOutputPath / resolveEmbedOutputPath accept their full known-token sets", () => {
    // Sanity counter-tests: ensure strict-throw doesn't fire on the
    // documented token sets (Shift: {name}, {ext}, {format}; Embed:
    // {name}, {ext}). resolveShiftOutputPath flows through the cheap
    // resolver which substitutes format="" — known-but-empty, not
    // missing.
    expect(() =>
      resolveShiftOutputPath({ inputPath: INPUT, outputTemplate: "{name}.shifted{ext}" })
    ).not.toThrow();
    expect(() =>
      resolveEmbedOutputPath({ inputPath: INPUT, outputTemplate: "{name}.embed.ass" })
    ).not.toThrow();
  });
});

describe("CLI engine entry — input boundary validation", () => {
  const inputAss = "C:\\subs\\episode01.ass";

  it("rejects a bogus eotf rather than emitting a mislabeled file", () => {
    // eotf arrives as a JSON string from the deno_core op layer; the TS Eotf
    // type isn't enforced at runtime. A bogus value would flow into the
    // {eotf} filename token as wrong-but-legal. Cast through unknown to
    // simulate the unvalidated wire value.
    const bogus = "P9" as unknown as Eotf;
    expect(() =>
      convertHdr({ inputPath: inputAss, content: ASS_FIXTURE, eotf: bogus, brightness: 1000 })
    ).toThrow(/Invalid eotf/);
    expect(() => resolveHdrOutputPath({ inputPath: inputAss, eotf: bogus })).toThrow(
      /Invalid eotf/
    );
    // Valid eotfs still pass.
    expect(() =>
      convertHdr({ inputPath: inputAss, content: ASS_FIXTURE, eotf: "PQ", brightness: 1000 })
    ).not.toThrow();
  });

  it("rejects a non-finite shift offset / threshold (no misleading zero-shift)", () => {
    // NaN / Infinity would be silently clamped to 0 by the formatter,
    // producing a success whose shiftedCount disagrees with the rendered
    // (unchanged) times. Reject at the boundary instead.
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(() =>
        convertShift({ inputPath: inputAss, content: ASS_FIXTURE, offsetMs: bad })
      ).toThrow(/Invalid offsetMs/);
    }
    expect(() =>
      convertShift({ inputPath: inputAss, content: ASS_FIXTURE, offsetMs: 1000, thresholdMs: NaN })
    ).toThrow(/Invalid thresholdMs/);
    // A finite offset with no threshold passes in both the typed omitted
    // (`undefined`) shape and a defensive direct/future JSON `null` shape.
    // The current Rust wire omits `None` optionals rather than sending null.
    expect(() =>
      convertShift({ inputPath: inputAss, content: ASS_FIXTURE, offsetMs: 1000 })
    ).not.toThrow();
    expect(() =>
      convertShift({
        inputPath: inputAss,
        content: ASS_FIXTURE,
        offsetMs: 1000,
        thresholdMs: null as unknown as number,
      })
    ).not.toThrow();
  });
});
