import { describe, expect, it } from "vitest";

import {
  applyCliStyleEdit,
  applyFontEmbed,
  convertHdr,
  convertShift,
  parseTimingMap,
  planFontEmbed,
  planRename,
  resolveStyleEditOutputPath,
  validateStyleEditCliOperations,
} from "./cli-engine-entry";

const SIMPLE_ASS = `[Script Info]
Title: CLI Font Test

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hello
`;

const SIMPLE_SRT = [
  "1",
  "00:00:01,000 --> 00:00:02,000",
  "one",
  "",
  "2",
  "00:00:05,000 --> 00:00:06,000",
  "two",
  "",
].join("\n");

describe("planRename", () => {
  const video = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].mkv";
  const subSc = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.ass";
  const subTc = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].tc.ass";
  const subJp = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].jp.srt";

  it("auto mode plans the GUI-style first selected pairing", () => {
    const plan = planRename({
      paths: [video, subSc, subTc],
      mode: "copy_to_video",
      langs: "auto",
    });

    expect(plan.videoCount).toBe(1);
    expect(plan.subtitleCount).toBe(2);
    expect(plan.pairings).toHaveLength(1);
    expect(plan.pairings[0]).toMatchObject({
      inputPath: subSc,
      outputPath: "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].ass",
      videoPath: video,
      language: "sc",
      noOp: false,
    });
  });

  it("auto mode pairs a mixed language-suffix and revision-tail batch", () => {
    const videoOne = "C:\\media\\Show - 01v2.mkv";
    const videoTwo = "C:\\media\\Show.S01E02v3.mkv";
    const subtitleOne = "C:\\subs\\Show - 01.sc.ass";
    const subtitleTwo = "C:\\subs\\Show.S01E02v1.eng.ass";

    const plan = planRename({
      paths: [videoOne, videoTwo, subtitleOne, subtitleTwo],
      mode: "copy_to_video",
      langs: "auto",
    });

    expect(plan.pairings.map((row) => row.inputPath)).toEqual([subtitleOne, subtitleTwo]);
    expect(plan.pairings.map((row) => row.videoPath)).toEqual([videoOne, videoTwo]);
    expect(plan.pairings.map((row) => row.language)).toEqual(["sc", "en"]);
  });

  it("filters explicit language aliases before planning", () => {
    const plan = planRename({
      paths: [video, subSc, subTc, subJp],
      mode: "copy_to_video",
      langs: "zh-CN,jpn",
    });

    expect(plan.pairings.map((row) => row.inputPath)).toEqual([subSc, subJp]);
    expect(plan.pairings.map((row) => row.language)).toEqual(["sc", "jp"]);
    expect(plan.pairings.map((row) => row.outputPath)).toEqual([
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.ass",
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].jp.srt",
    ]);
  });

  it("all mode can plan multiple language rows for one unambiguous video", () => {
    const plan = planRename({
      paths: [video, subSc, subTc, subJp],
      mode: "copy_to_video",
      langs: "all",
    });

    expect(plan.pairings).toHaveLength(3);
    expect(plan.pairings.map((row) => row.outputPath)).toEqual([
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.ass",
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].tc.ass",
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].jp.srt",
    ]);
    // Pin per-row language values so a future pairing-engine
    // refactor that merged the two rows into one (or duplicated a
    // single language across rows) would surface here instead of
    // sliding past the length + path-array checks above.
    expect(plan.pairings.map((row) => row.language)).toEqual(["sc", "tc", "jp"]);
    expect(plan.pairings.map((row) => row.inputPath)).toEqual([subSc, subTc, subJp]);
  });

  it("all mode keeps already matched untagged subtitles as no-op", () => {
    const untagged = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].ass";
    const plan = planRename({
      paths: [video, untagged],
      mode: "copy_to_video",
      langs: "all",
    });

    expect(plan.pairings[0]).toMatchObject({
      inputPath: untagged,
      outputPath: "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].ass",
      language: "",
      noOp: true,
    });
  });

  it("canonical language aliases surface duplicate output keys for the Rust CLI guard", () => {
    const subScAlias = "C:\\media\\[SubsA][Show Title][01][1080P][BDRip].sc.ass";
    const subZhCn = "C:\\media\\[SubsB][Show Title][01][1080P][BDRip].zh-CN.ass";
    const plan = planRename({
      paths: [video, subScAlias, subZhCn],
      mode: "copy_to_video",
      langs: "all",
    });

    expect(plan.pairings.map((row) => row.language)).toEqual(["sc", "sc"]);
    expect(plan.pairings.map((row) => row.noOp)).toEqual([false, false]);
    expect(plan.pairings.map((row) => row.outputPath)).toEqual([
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.ass",
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.ass",
    ]);
  });

  it("all mode preserves language suffixes for opaque .sup sidecars", () => {
    const subScSup = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.sup";
    const subTcSup = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].tc.sup";
    const plan = planRename({
      paths: [video, subScSup, subTcSup],
      mode: "copy_to_video",
      langs: "all",
    });

    expect(plan.pairings.map((row) => row.outputPath)).toEqual([
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sc.sup",
      "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].tc.sup",
    ]);
  });

  it("supports copy-to-chosen output directories", () => {
    const plan = planRename({
      paths: [video, subSc],
      mode: "copy_to_chosen",
      outputDir: "D:\\out",
      langs: "auto",
    });

    expect(plan.pairings[0]!.outputPath).toBe("D:\\out\\[RawsX][Show Title][01][1080P][BDRip].ass");
  });

  it("preserves explicit language suffixes in copy-to-chosen mode", () => {
    const plan = planRename({
      paths: [video, subSc, subTc],
      mode: "copy_to_chosen",
      outputDir: "D:\\out",
      langs: "all",
    });

    expect(plan.pairings.map((row) => row.outputPath)).toEqual([
      "D:\\out\\[RawsX][Show Title][01][1080P][BDRip].sc.ass",
      "D:\\out\\[RawsX][Show Title][01][1080P][BDRip].tc.ass",
    ]);
  });

  it("marks already matched subtitles as no-op", () => {
    const alreadyMatched = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].ass";
    const plan = planRename({
      paths: [video, alreadyMatched],
      mode: "copy_to_video",
      langs: "auto",
    });

    expect(plan.pairings[0]!.noOp).toBe(true);
  });

  it("plans .sup as an opaque Batch Rename subtitle sidecar", () => {
    const sup = "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sup";
    const plan = planRename({
      paths: [video, sup],
      mode: "copy_to_video",
      langs: "auto",
    });

    expect(plan.subtitleCount).toBe(1);
    expect(plan.pairings[0]).toMatchObject({
      inputPath: sup,
      outputPath: "C:\\media\\[RawsX][Show Title][01][1080P][BDRip].sup",
      videoPath: video,
      noOp: true,
    });
  });

  it("marks both endpoints of an ambiguous two-file rename swap", () => {
    const video1080 = "C:\\media\\[Raw][Show][01][1080p].mkv";
    const video720 = "C:\\media\\[Raw][Show][01][720p].mkv";
    const sub720 = "C:\\media\\[Raw][Show][01][720p].ass";
    const sub1080 = "C:\\media\\[Raw][Show][01][1080p].ass";

    const plan = planRename({
      paths: [video1080, video720, sub720, sub1080],
      mode: "rename",
      langs: "auto",
    });

    expect(plan.pairings.map((row) => row.inputPath)).toEqual([sub720, sub1080]);
    expect(plan.pairings.map((row) => row.outputPath)).toEqual([sub1080, sub720]);
    expect(plan.pairings.map((row) => row.source)).toEqual(["warning", "warning"]);
    expect(plan.pairings.map((row) => row.inputConflict)).toEqual([true, true]);
  });

  it("protects a loaded subtitle that auto pairing leaves without a row", () => {
    const video = "C:\\media\\[Raw][Show][01][1080p].mkv";
    const chosenSub = "C:\\media\\[Subs][Show][01][source].ass";
    const unpairedProtectedSub = "C:\\media\\[Raw][Show][01][1080p].ass";

    const plan = planRename({
      paths: [video, chosenSub, unpairedProtectedSub],
      mode: "copy_to_video",
      langs: "auto",
    });

    expect(plan.pairings).toHaveLength(1);
    expect(plan.pairings[0]).toMatchObject({
      inputPath: chosenSub,
      outputPath: unpairedProtectedSub,
      inputConflict: true,
    });
  });
});

describe("HDR text-cue engine helpers", () => {
  it("converts declared-FPS MicroDVD through the CLI surface without a metadata Dialogue", () => {
    const result = convertHdr({
      inputPath: "C:\\subs\\sample.sub",
      content: "{1}{1}25.000\n{25}{50}{\\an8}Hello\n",
      eotf: "PQ",
    });
    const dialogues = result.content.split("\n").filter((line) => line.startsWith("Dialogue:"));

    expect(result.skippedCount).toBe(0);
    expect(dialogues).toHaveLength(1);
    expect(dialogues[0]).toContain("0:00:01.00,0:00:02.00");
    const dialogueText = dialogues[0]!.split(",").slice(9).join(",");
    // This literal-only cue must have no real override block. Decode libass's
    // text escapes independently so an escaping change cannot bless itself.
    expect(dialogueText).not.toMatch(/(?<!\\)\{/u);
    const visibleText = dialogueText
      .replace(/\\([Nnh{}])/gu, (_, escaped: string) =>
        escaped === "N" ? "\n" : escaped === "n" ? " " : escaped === "h" ? "\u00a0" : escaped
      )
      .replaceAll("\u2060", "");
    expect(visibleText).toBe("{\\an8}Hello");
    expect(result.content).not.toContain("25.000");
  });

  it("throws when every parsed text cue is oversized", () => {
    expect(() =>
      convertHdr({
        inputPath: "C:\\subs\\sample.sub",
        content: `{1}{1}25\n{25}{50}${"X".repeat(65_000)}\n`,
        eotf: "PQ",
      })
    ).toThrow(/all 1 cue.*64000/i);
  });
});

describe("time shift timing-map engine helpers", () => {
  it("parses timing maps and converts through the CLI engine surface", () => {
    const map = parseTimingMap({
      content: [
        "start,end,offset,label,enabled",
        "00:00:00.000,00:00:05.000,+1s,opening,true",
        "00:00:05.000,,-500ms,main,true",
      ].join("\n"),
    });

    const result = convertShift({
      inputPath: "C:\\subs\\sample.srt",
      content: SIMPLE_SRT,
      offsetMs: 0,
      timingMapRules: map.rules,
    });

    expect(result.outputPath).toBe("C:\\subs\\sample.shifted.srt");
    expect(result.shiftedCount).toBe(2);
    expect(result.content).toContain("00:00:02,000 --> 00:00:03,000");
    expect(result.content).toContain("00:00:04,500 --> 00:00:05,500");
  });

  it("treats a runtime-null timing map as an absent global-shift option", () => {
    const result = convertShift({
      inputPath: "C:\\subs\\sample.srt",
      content: SIMPLE_SRT,
      offsetMs: 1000,
      timingMapRules: null as never,
    });

    expect(result.content).toBe(
      [
        "1",
        "00:00:02,000 --> 00:00:03,000",
        "one",
        "",
        "2",
        "00:00:06,000 --> 00:00:07,000",
        "two",
        "",
      ].join("\n")
    );
  });

  it("uses and preserves a MicroDVD FPS declaration for standalone shift", () => {
    const result = convertShift({
      inputPath: "C:\\subs\\sample.sub",
      content: "{1}{1}25.000\r\n{25}{50}Hello\r\n",
      offsetMs: 1000,
    });

    expect(result.captionCount).toBe(1);
    expect(result.shiftedCount).toBe(1);
    expect(result.content).toBe("{1}{1}25.000\r\n{50}{75}Hello\r\n");
  });

  it("treats a runtime-null threshold as absent for a timing-map shift", () => {
    const result = convertShift({
      inputPath: "C:\\subs\\sample.srt",
      content: SIMPLE_SRT,
      offsetMs: 0,
      thresholdMs: null as never,
      timingMapRules: [{ startMs: 0, offsetMs: 500 }],
    });

    expect(result.shiftedCount).toBe(2);
    expect(result.content).toContain("00:00:01,500 --> 00:00:02,500");
    expect(result.content).toContain("00:00:05,500 --> 00:00:06,500");
  });

  it.each([
    [
      "SRT",
      "C:\\subs\\sample.srt",
      "1\n00:00:01,000 --> 00:00:02,000\n" +
        "Z".repeat(65_000) +
        "\n\n2\n00:00:03,000 --> 00:00:04,000\nNORMAL\n",
      "1\n00:00:04,000 --> 00:00:05,000\nNORMAL\n",
    ],
    [
      "SUB",
      "C:\\subs\\sample.sub",
      `{0}{24}${"Z".repeat(65_000)}\n{48}{72}NORMAL\n`,
      "{72}{96}NORMAL\n",
    ],
  ])(
    "omits oversized %s captions from exact rebuilt output and reports the skip",
    (_label, inputPath, content, expected) => {
      const result = convertShift({ inputPath, content, offsetMs: 1000 });

      expect(result.skippedCount).toBe(1);
      expect(result.content).toBe(expected);
    }
  );

  it("rejects accidental mixing of timing map and global shift controls", () => {
    expect(() =>
      convertShift({
        inputPath: "C:\\subs\\sample.srt",
        content: SIMPLE_SRT,
        offsetMs: 1000,
        timingMapRules: [{ startMs: 0, offsetMs: 500 }],
      })
    ).toThrow(/non-zero offsetMs/);
    expect(() =>
      convertShift({
        inputPath: "C:\\subs\\sample.srt",
        content: SIMPLE_SRT,
        offsetMs: 0,
        thresholdMs: 1000,
        timingMapRules: [{ startMs: 0, offsetMs: 500 }],
      })
    ).toThrow(/thresholdMs/);
  });
});

describe("font embed engine helpers", () => {
  it("keeps numeric weights separate through labels, attachment names and glyph collection", () => {
    const plan = planFontEmbed({
      inputPath: "C:/subs/example.ass",
      content: SIMPLE_ASS.replace("Hello", String.raw`{\b400}A{\b600}B{\b700}C{\b900}D{\r}E{\b1}F`),
    });
    expect(
      plan.fonts.map(({ weight, label, fontName, codepoints }) => [
        weight,
        label,
        fontName,
        codepoints,
      ])
    ).toEqual([
      [400, "Arial", "arial.ttf", [65, 69]],
      [600, "Arial 600", "arial_600.ttf", [66]],
      [700, "Arial Bold", "arial_bold.ttf", [67, 70]],
      [900, "Arial 900", "arial_900.ttf", [68]],
    ]);
  });

  it("plans font usage with embed output naming", () => {
    const plan = planFontEmbed({
      inputPath: "C:\\subs\\episode.ass",
      content: SIMPLE_ASS,
      outputTemplate: "{name}.embed.ass",
    });

    expect(plan.outputPath).toBe("C:\\subs\\episode.embed.ass");
    expect(plan.fonts).toHaveLength(1);
    expect(plan.fonts[0]!).toMatchObject({
      family: "Arial",
      weight: 400,
      italic: false,
      fontName: "arial.ttf",
    });
    expect(plan.fonts[0]!.codepoints).toEqual([72, 101, 108, 111]);
  });

  it("rejects malformed ASS before font collection", () => {
    const noScriptInfo = `[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hello
`;

    expect(() =>
      planFontEmbed({
        inputPath: "C:\\subs\\malformed.ass",
        content: noScriptInfo,
      })
    ).toThrow(/\[Script Info\]/);
  });

  it("rejects line-heavy ASS before font collection", () => {
    const lineHeavyAss = `[Script Info]\n${"x\n".repeat(501_100)}`;

    expect(() =>
      planFontEmbed({
        inputPath: "C:\\subs\\line-heavy.ass",
        content: lineHeavyAss,
      })
    ).toThrow(/File too large: >501024 lines/);
  });

  it("rejects separator-only ASS over the line cap before [Fonts] rewriting", () => {
    for (const separator of ["\n", "\r", "\u2028", "\u2029"]) {
      const lineHeavyAss = `[Script Info]\n${separator.repeat(501_100)}`;

      expect(() =>
        applyFontEmbed({
          content: lineHeavyAss,
          fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
        })
      ).toThrow(/File too large: >501024 lines/);
    }
  });

  it("applies uuencoded font entries before the events section", () => {
    const result = applyFontEmbed({
      content: SIMPLE_ASS,
      fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
    });

    expect(result.embeddedCount).toBe(1);
    expect(result.content.indexOf("[Fonts]")).toBeLessThan(result.content.indexOf("[Events]"));
    expect(result.content).toContain("fontname: arial.ttf");
  });

  it("applies uuencoded font entries before the events section in bare-CR ASS", () => {
    const result = applyFontEmbed({
      content: SIMPLE_ASS.replace(/\n/g, "\r"),
      fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
    });

    expect(result.embeddedCount).toBe(1);
    expect(result.content.indexOf("[Fonts]")).toBeLessThan(result.content.indexOf("[Events]"));
    expect(result.content).toContain("fontname: arial.ttf");
  });
});

describe("font embed engine helpers — gap coverage", () => {
  it("planFontEmbed collects every distinct (family, weight, italic) tuple referenced in dialogue", () => {
    const multiFontAss = `[Script Info]
Title: Multi Font Test

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0
Style: BoldStyle,Arial,20,1,0
Style: Other,Times New Roman,20,0,1

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hello
Dialogue: 0,0:00:01.00,0:00:02.00,BoldStyle,World
Dialogue: 0,0:00:02.00,0:00:03.00,Other,Italic
`;
    const plan = planFontEmbed({
      inputPath: "C:\\subs\\multi.ass",
      content: multiFontAss,
    });

    expect(plan.fonts).toHaveLength(3);
    const tuples = plan.fonts.map((f) => `${f.family}|${f.weight}|${f.italic}`);
    expect(new Set(tuples).size).toBe(3);
  });

  it("planFontEmbed falls back to FNV hash when family strips to empty (non-ASCII case)", () => {
    const cjkAss = `[Script Info]
Title: CJK Font Test

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,思源黑体,20,0,0

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,中文
`;
    const plan = planFontEmbed({
      inputPath: "C:\\subs\\cjk.ass",
      content: cjkAss,
    });

    expect(plan.fonts).toHaveLength(1);
    // CJK family strips to empty under [^a-z0-9_-]; fontName must
    // engage the FNV fallback (font_<8 hex chars>.ttf).
    expect(plan.fonts[0]!.fontName).toMatch(/^font_[0-9a-f]{8}\.ttf$/);
  });

  it("applyFontEmbed short-circuits to embeddedCount=0 with an empty fonts array", () => {
    const result = applyFontEmbed({
      content: SIMPLE_ASS,
      fonts: [],
    });

    expect(result.embeddedCount).toBe(0);
    expect(result.content).toBe(SIMPLE_ASS);
  });

  it("applyFontEmbed rejects malformed ASS even on the zero-fonts early-return path", () => {
    // Pre-fix the zero-fontEntries early-return bypassed assertAssShape
    // (insertFontsSection runs the gate, but the zero-fonts branch
    // returned verbatim content without ever invoking it). Result:
    // standalone embed CLI flow (process_embed_file's
    // subset_payloads.is_empty() short-circuit) could write a
    // 50 MB pure-newline blob to disk untouched. The fix moved
    // assertAssShape ABOVE the early-return — even zero-font calls
    // now run the shape + byte + line-count gate.
    const noScriptInfo = `[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hello
`;
    expect(() =>
      applyFontEmbed({
        content: noScriptInfo,
        fonts: [],
      })
    ).toThrow(/\[Script Info\]/);
  });

  it("applyFontEmbed rejects malformed ASS containing multiple [Fonts] sections", () => {
    const malformedAss = `[Script Info]
Title: Two Fonts

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Fonts]
fontname: a.ttf
abc==

[Fonts]
fontname: b.ttf
def==

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,Hi
`;
    expect(() =>
      applyFontEmbed({
        content: malformedAss,
        fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
      })
    ).toThrow(/2 \[Fonts\] sections/);
  });

  it("applyFontEmbed rejects malformed ASS containing multiple [Events] sections", () => {
    // Parity with the duplicate-[Fonts] reject above. libass reads only
    // the first [Events]; other consumers (Aegisub, mpv) may pick the
    // second; silently inserting [Fonts] before the first leaves the
    // second's dialogues intact downstream → corrupted ASS.
    const twoEvents = `[Script Info]
Title: Two Events

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,A

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:02.00,0:00:03.00,Default,B
`;
    expect(() =>
      applyFontEmbed({
        content: twoEvents,
        fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
      })
    ).toThrow(/2 \[Events\] sections/);
  });

  it("applyFontEmbed rejects duplicate [Events] even when replacing existing [Fonts]", () => {
    const existingFontsWithTwoEvents = `[Script Info]
Title: Existing Fonts Two Events

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Fonts]
fontname: stale.ttf
abc==

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:01.00,Default,A

[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:02.00,0:00:03.00,Default,B
`;
    expect(() =>
      applyFontEmbed({
        content: existingFontsWithTwoEvents,
        fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
      })
    ).toThrow(/2 \[Events\] sections/);
  });

  it("applyFontEmbed rejects duplicate [Events] on the zero-font path", () => {
    const twoEventsNoFonts = `[Script Info]
Title: Zero Fonts Two Events

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Events]
Format: Layer, Start, End, Style, Text

[Events]
Format: Layer, Start, End, Style, Text
`;
    expect(() =>
      applyFontEmbed({
        content: twoEventsNoFonts,
        fonts: [],
      })
    ).toThrow(/2 \[Events\] sections/);
  });

  it("applyFontEmbed rejects bare-CR duplicate [Events] on the zero-font path", () => {
    const twoEventsNoFonts = `[Script Info]\r[Events]\r[Events]\r`;

    expect(() =>
      applyFontEmbed({
        content: twoEventsNoFonts,
        fonts: [],
      })
    ).toThrow(/2 \[Events\] sections/);
  });

  it("applyFontEmbed replaces existing [Fonts] section even when [Events] is absent", () => {
    const noEventsAss = `[Script Info]
Title: No Events

[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Arial,20,0,0

[Fonts]
fontname: stale.ttf
abc==
`;
    const result = applyFontEmbed({
      content: noEventsAss,
      fonts: [{ fontName: "arial.ttf", dataB64: "AAEC" }],
    });

    expect(result.embeddedCount).toBe(1);
    expect(result.content).toContain("fontname: arial.ttf");
    expect(result.content).not.toContain("fontname: stale.ttf");
  });
});

describe("CLI Style Edit entry", () => {
  it("validates operations, derives .styled sibling path, and updates Style: rows", () => {
    expect(
      validateStyleEditCliOperations({
        fontFamily: "LXGW WenKai",
        sourceFamily: "arial",
        fontSize: "52.5",
      })
    ).toEqual({ valid: true });

    expect(resolveStyleEditOutputPath({ inputPath: "C:\\subs\\ep01.ass" })).toBe(
      "C:\\subs\\ep01.styled.ass"
    );

    const applied = applyCliStyleEdit({
      inputPath: "C:\\subs\\ep01.ass",
      content: SIMPLE_ASS,
      fontFamily: "LXGW WenKai",
      fontSize: "52.5",
    });

    expect(applied.outputPath).toBe("C:\\subs\\ep01.styled.ass");
    expect(applied.changedStyleCount).toBe(1);
    expect(applied.changedFieldCount).toBe(2);
    expect(applied.content).toContain("Style: Default,LXGW WenKai,52.5,0,0");
  });

  it("rejects missing or invalid style edit parameters and non-ASS extensions", () => {
    expect(() => validateStyleEditCliOperations({})).toThrow(/at least one/);
    expect(() => validateStyleEditCliOperations({ fontFamily: "Bad,Name" })).toThrow(/comma/);
    expect(() => validateStyleEditCliOperations({ fontSize: "250" })).toThrow(/between 1 and 200/);
    expect(() => resolveStyleEditOutputPath({ inputPath: "C:\\subs\\ep01.srt" })).toThrow(
      /\.ass or \.ssa/
    );
  });

  it("classifies control-bearing and stemless rename paths as unknown instead of valid media", () => {
    const plan = planRename({
      paths: [
        "C:\\media\\Show - 01.mkv",
        "C:\\media\\Show - 01\x00.ass",
        "C:\\media\\Show - 01\u202e.ass",
        "C:\\media\\.ass",
      ],
      mode: "rename",
    });
    expect(plan.videoCount).toBe(1);
    expect(plan.subtitleCount).toBe(0);
    expect(plan.unknownCount).toBe(3);
  });
});
