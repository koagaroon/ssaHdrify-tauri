/**
 * Text-cue converter tests — ported from Python tests/test_hdrify.py
 *
 * Tests cover: HTML font color preprocessing, ASS document building,
 * format detection helpers, and custom style configuration.
 */
import { describe, it, expect } from "vitest";
import { parse as parseAss } from "ass-compiler";
import {
  escapeSrtUserText,
  preprocessSrtColors,
  processSrtUserText,
  buildAssDocument,
  buildAssDocumentFromCaptions,
  convertTextCueSubtitleToAss,
  isNativeAss,
  isConvertible,
  DEFAULT_STYLE,
} from "./srt-converter";
import { parseSubtitle } from "../../lib/subtitle-parser";
import { collectFonts, collectFontsWithParser } from "../font-embed/font-collector";
import { shiftSubtitles } from "../timing-shift/timing-engine";
import { processAssContent } from "./ass-processor";

function generatedDialogueText(document: string): string {
  const match = /^Dialogue: (?:[^,\r\n]*,){9}(.*)$/m.exec(document);
  if (!match) throw new Error("Missing generated Dialogue text");
  return match[1]!;
}

// Independent text-token oracle, not a renderer: libass ass_get_next_char and
// parse_events define these escapes and block boundaries. WORD JOINER has no
// visible glyph. https://github.com/libass/libass/blob/master/libass/ass_parse.c
function readAssText(text: string): { visible: string; overrides: string[] } {
  let visible = "";
  const overrides: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === "{") {
      const close = text.indexOf("}", i + 1);
      if (close >= 0) {
        overrides.push(text.slice(i + 1, close));
        i = close;
        continue;
      }
    }
    if (char === "\\") {
      const next = text[i + 1];
      if (next === "N" || next === "n" || next === "h" || next === "{" || next === "}") {
        visible += next === "N" ? "\n" : next === "n" ? " " : next === "h" ? "\u00a0" : next;
        i++;
        continue;
      }
    }
    if (char !== "\u2060") visible += char === "\t" ? " " : char;
  }
  return { visible, overrides };
}

// ── preprocessSrtColors ──────────────────────────────────

describe("preprocessSrtColors", () => {
  it("converts <font color> to ASS inline override", () => {
    const result = preprocessSrtColors('<font color="#FF0000">Red text</font>');
    // Pin the actual BGR-converted value: SRT color is RGB hex
    // (#FF0000 = red), ASS \1c is BGR hex (&H0000FF). A bare match on
    // /\\1?c&H/ would pass even if the converter emitted &H000000.
    expect(result).toMatch(/\{\\1c&H0000FF&?\}/);
    expect(result).toContain("Red text");
    // HTML tag should be gone
    expect(result).not.toContain("<font");
  });

  it("restores the current style primary color after the outer </font>", () => {
    const result = preprocessSrtColors('<font color="#FF0000">Red</font> normal');
    expect(result).toBe("{\\1c&H0000FF&}Red{\\1c} normal");
    expect(result).not.toContain("{\\r}");
  });

  it("restores the previous inline color when colored font tags nest", () => {
    const result = preprocessSrtColors(
      '<font color="#FF0000">red <font color="#00FF00">green</font> red</font> default'
    );

    expect(result).toBe("{\\1c&H0000FF&}red {\\1c&H00FF00&}green{\\1c&H0000FF&} red{\\1c} default");
    expect(result).not.toContain("{\\r}");
  });

  it("handles multiple attributes on <font> tag", () => {
    const result = preprocessSrtColors('<font face="Arial" color="#00FF00">Green</font>');
    // RGB #00FF00 → BGR &H00FF00 (mirror of the red case above).
    expect(result).toMatch(/\{\\1c&H00FF00&?\}/);
    expect(result).toContain("Green");
  });

  it("passes through text without font tags unchanged", () => {
    const input = "Just plain text with no HTML";
    expect(preprocessSrtColors(input)).toBe(input);
  });

  it("passes through near-match patterns that should NOT trigger the regex", () => {
    // Adversarial inputs that look font-tag-shaped but aren't —
    // catches a future regex tweak that started consuming `<font` greedily
    // beyond the open-tag boundary, or that matched closing-tag-only text.
    // Each case must round-trip unchanged because preprocessSrtColors
    // only operates on `<font color="...">...</font>` openers.
    const cases = [
      "<font_size>oversized</font_size>", // dotted variant — `<font` followed by non-space
      "x < 10 && y > 20", // bare angle brackets in inequality
      "<fontFamily=Arial>Plain</fontFamily>", // misnamed tag, no color attr
    ];
    for (const c of cases) {
      expect(preprocessSrtColors(c)).toBe(c);
    }
  });

  it("handles text with no color attribute on font tag", () => {
    const input = '<font face="Arial">Styled</font>';
    const result = preprocessSrtColors(input);
    // This stage owns color only. The composed serializer strips the untouched
    // non-color HTML tags later, so neither side may inject a style reset.
    expect(result).toBe(input);
    expect(result).not.toContain("{\\r}");
    expect(result).not.toContain("{\\1c}");
  });

  it("tracks mixed color and non-color font frames without popping color early", () => {
    const result = preprocessSrtColors(
      '<font color="#FF0000">outer <font face="Arial">inner</font> outer</font> default'
    );

    expect(result).toBe('{\\1c&H0000FF&}outer <font face="Arial">inner</font> outer{\\1c} default');
  });

  it("lets a colored inner frame reset without changing its non-color outer frame", () => {
    const result = preprocessSrtColors(
      '<font face="Arial">outer <font color="#00FF00">green</font> outer</font> default'
    );

    expect(result).toBe('<font face="Arial">outer {\\1c&H00FF00&}green{\\1c} outer</font> default');
    expect(result).not.toContain("{\\r}");
  });

  it("does not match color openers beyond the bounded windows in a 100KB payload", () => {
    // ReDoS regression. SRT_COLOR_OPEN_RE has two `[^>]{0,512}` windows
    // anchored on `>`. Build a 100KB payload with crafted near-matches
    // that almost satisfy the color-attribute branch but exceed those
    // windows. Vitest's default timeout remains the hang guard; the
    // assertion stays deterministic across fast and slow runners.
    const chunk = '<font face="Arial" data-extra="x"'.repeat(40); // ~1300 bytes
    const payload = chunk.repeat(80) + ">Styled</font>"; // ~100KB
    const result = preprocessSrtColors(payload);
    expect(result).toBe(payload);
    expect(result).not.toContain("{\\1c");
  });

  it.each([
    [
      "before color=",
      (padding: number) => `<font${" ".repeat(padding)}color="#FF0000">Styled</font>`,
    ],
    [
      "after color=",
      (padding: number) => `<font color="#FF0000"${" ".repeat(padding)}>Styled</font>`,
    ],
  ])("enforces the exact 512-character window %s", (_label, makeInput) => {
    const atLimit = makeInput(512);
    const overLimit = makeInput(513);

    expect(preprocessSrtColors(atLimit)).toBe("{\\1c&H0000FF&}Styled{\\1c}");
    expect(preprocessSrtColors(overLimit)).toBe(overLimit);
  });

  it("leaves malformed and unmatched font markup non-resetting", () => {
    expect(preprocessSrtColors("before</font>after")).toBe("before</font>after");
    expect(preprocessSrtColors('<font color="#FF0000">unclosed')).toBe("{\\1c&H0000FF&}unclosed");
    expect(preprocessSrtColors("<font color='#FF0000'>unsupported quote</font>")).toBe(
      "<font color='#FF0000'>unsupported quote</font>"
    );
  });

  it("keeps overflow closers from popping the last tracked color frame", () => {
    const trackedNonColorOpeners = '<font face="Arial">'.repeat(255);
    const trackedNonColorClosers = "</font>".repeat(255);
    const input =
      '<font color="#FF0000">outer ' +
      trackedNonColorOpeners +
      '<font color="#00FF00">overflow</font> sentinel ' +
      trackedNonColorClosers +
      " outer-tail</font> default";

    const processed = processSrtUserText(input);
    const document = buildAssDocument([{ start: 0, end: 1_000, text: processed }]);
    const dialogue = document.split("\n").find((line) => line.startsWith("Dialogue:"));

    expect(dialogue).toContain("{\\1c&H0000FF&}outer overflow sentinel  outer-tail{\\1c} default");
    expect(dialogue).not.toContain("{\\1c&H00FF00&}");
    expect(dialogue).not.toContain("{\\r}");
  });

  it("keeps an overlength opener from closing its tracked outer color early", () => {
    const overlengthColorOpener = `<font ${"x".repeat(1_040)} color="#00FF00">`;
    const input =
      '<font color="#FF0000">outer ' +
      overlengthColorOpener +
      "overflow</font> sentinel</font> default";

    const processed = processSrtUserText(input);
    const document = buildAssDocument([{ start: 0, end: 1_000, text: processed }]);
    const dialogue = document.split("\n").find((line) => line.startsWith("Dialogue:"));

    expect(dialogue).toContain("{\\1c&H0000FF&}outer overflow sentinel{\\1c} default");
    expect(dialogue).not.toContain("{\\1c&H00FF00&}");
    expect(dialogue).not.toContain("{\\r}");
  });
});

// ── processSrtUserText (composed entry point) ───────────

describe("processSrtUserText", () => {
  it("escapes user braces before injecting our color tags", () => {
    // Hostile-looking input: a literal `{\\an8}` ASS override embedded in
    // user text plus a real <font color> tag. The composed entry point
    // must escape the user's braces FIRST, then inject our trusted color
    // tag — otherwise the override would survive as a libass directive.
    const input = '{\\an8}<font color="#FF0000">Red</font>';
    const out = processSrtUserText(input);
    // User's `{` got escaped — no raw `{\` of user origin remains.
    expect(readAssText(out).visible).toBe("{\\an8}Red");
    // Our injected color tag DID land in the output (real `{\1c…}`).
    expect(out).toMatch(/\{\\1c&H/);
  });

  it("does not expose a raw user override through color-tag attributes or text", () => {
    const input = '<font color="#FF0000" title="{\\an8}">Red</font>{\\pos(10,20)} after color';
    const out = processSrtUserText(input);

    expect(readAssText(out)).toEqual({
      visible: "Red{\\pos(10,20)} after color",
      overrides: ["\\1c&H0000FF&", "\\1c"],
    });
    expect(out).not.toContain("{\\an8}");
    expect(out).not.toContain("{\\pos(10,20)}");
  });

  it("keeps literal text separate from trusted formatting and line breaks", () => {
    const input = String.raw`C:\New\<b>bold</b><br>{\fnOther}`;
    expect(readAssText(processSrtUserText(input))).toEqual({
      visible: "C:\\New\\bold\n{\\fnOther}",
      overrides: ["\\b1", "\\b0"],
    });
  });

  it.each<[string, string, string[]]>([
    ["I <3 <b>you</b>", "I <3 you", ["\\b1", "\\b0"]],
    ['Price < $5 <font color="#fff">today</font>', "Price < $5 today", ["\\1c&Hffffff&", "\\1c"]],
    ["I <3", "I <3", []],
    ["<b>you</b>", "you", ["\\b1", "\\b0"]],
    ["<unknown>you</unknown>", "you", []],
    ["<00:00:01.000>you", "you", []],
  ])(
    "preserves literal prefixes and original markup boundaries: %s",
    (input, visible, overrides) => {
      expect(readAssText(processSrtUserText(input))).toEqual({ visible, overrides });
    }
  );

  it("preserves many literal less-than prefixes before one real tag", () => {
    const prefix = "<3 < $5 ".repeat(64);
    expect(readAssText(processSrtUserText(`${prefix}<i>end</i>`))).toEqual({
      visible: `${prefix}end`,
      overrides: ["\\i1", "\\i0"],
    });
  });

  it("is idempotent on text with no user braces and no color tags", () => {
    const plain = "Hello world, no markup at all.";
    expect(processSrtUserText(plain)).toBe(plain);
  });
});

describe("shared text-cue to ASS conversion", () => {
  it("parses MicroDVD structure before escaping cue text and excludes FPS metadata", () => {
    const sub = '{1}{1}25.000\n{25}{50}{\\an8}<font color="#FF0000">Red</font>\n';
    const result = convertTextCueSubtitleToAss(sub);
    const dialogues = result.content.split("\n").filter((line) => line.startsWith("Dialogue:"));

    expect(dialogues).toHaveLength(1);
    expect(dialogues[0]).toContain("0:00:01.00,0:00:02.00");
    expect(readAssText(generatedDialogueText(result.content)).visible).toBe("{\\an8}Red");
    expect(dialogues[0]).toContain("{\\1c&H0000FF&}Red");
    expect(result.content).not.toContain("25.000");
  });

  it("uses an explicit manual FPS override instead of the declaration", () => {
    const result = convertTextCueSubtitleToAss("{1}{1}25\n{25}{50}Hello\n", DEFAULT_STYLE, 50);
    const dialogue = result.content.split("\n").find((line) => line.startsWith("Dialogue:"));

    expect(dialogue).toContain("0:00:00.50,0:00:01.00");
  });

  it.each([
    ["SRT", (text: string) => `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`],
    ["WebVTT", (text: string) => `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`],
    ["MicroDVD", (text: string) => `{1}{1}25\n{25}{50}${text}\n`],
  ])(
    "rejects all-oversized %s input with the skipped count before returning empty ASS",
    (_format, makeInput) => {
      expect(() => convertTextCueSubtitleToAss(makeInput("X".repeat(65_000)))).toThrow(
        /all 1 cue.*64000/i
      );
    }
  );

  it("keeps valid cues when an oversized sibling is skipped without emitting a blank Dialogue", () => {
    const oversized = "X".repeat(65_000);
    const srt =
      `1\n00:00:01,000 --> 00:00:02,000\n${oversized}\n\n` +
      "2\n00:00:03,000 --> 00:00:04,000\nNormal\n";
    const result = convertTextCueSubtitleToAss(srt);
    const dialogues = result.content.split("\n").filter((line) => line.startsWith("Dialogue:"));

    expect(result.skippedCount).toBe(1);
    expect(dialogues).toHaveLength(1);
    expect(dialogues[0]).toContain("Normal");
  });
});

// ── buildAssDocument ─────────────────────────────────────

describe("buildAssDocument", () => {
  it("produces valid ASS with Script Info and V4+ Styles", () => {
    const entries = [{ start: 1000, end: 5000, text: "Hello World" }];
    const result = buildAssDocument(entries);
    expect(result).toContain("[Script Info]");
    expect(result).toContain("[V4+ Styles]");
    expect(result).toContain("[Events]");
    expect(result).toContain("Hello World");
  });

  it("formats timestamps correctly", () => {
    const entries = [
      { start: 3661000, end: 3665000, text: "Test" }, // 1:01:01.000
    ];
    const result = buildAssDocument(entries);
    // ASS timestamp: H:MM:SS.CC (centiseconds)
    expect(result).toContain("1:01:01.00");
  });

  it("applies custom style configuration", () => {
    const entries = [{ start: 0, end: 1000, text: "Styled" }];
    const customStyle = {
      ...DEFAULT_STYLE,
      fontName: "Noto Sans CJK",
      fontSize: 36,
    };
    const result = buildAssDocument(entries, customStyle);
    expect(result).toContain("Noto Sans CJK");
    // Anchor the font-size assertion to the Style line specifically — a bare
    // `,36,` match could also land on the Alignment or Margin fields if any
    // future default ever equals 36, producing a false green.
    expect(result).toMatch(/Style:\s*Default,Noto Sans CJK,36,/);
  });

  it("handles multiple entries", () => {
    const entries = [
      { start: 1000, end: 3000, text: "First" },
      { start: 4000, end: 6000, text: "Second" },
      { start: 7000, end: 9000, text: "Third" },
    ];
    const result = buildAssDocument(entries);
    expect(result).toContain("First");
    expect(result).toContain("Second");
    expect(result).toContain("Third");
  });

  it("handles empty entries array", () => {
    const result = buildAssDocument([]);
    expect(result).toContain("[Script Info]");
    expect(result).toContain("[Events]");
    // No Dialogue lines
    expect(result).not.toContain("Dialogue:");
  });

  it("does not reveal a second tag when nested unknown HTML-like markup is stripped", () => {
    const result = buildAssDocument([
      { start: 0, end: 1000, text: processSrtUserText("<scr<script>ipt>alert</script>") },
    ]);
    const dialogue = result.split("\n").find((line) => line.startsWith("Dialogue:"));

    expect(dialogue).toBeDefined();
    expect(dialogue).not.toMatch(/<[^>]*>/);
  });
});

// ── Format detection helpers ─────────────────────────────

describe("isNativeAss", () => {
  it("recognizes .ass files", () => {
    expect(isNativeAss("subtitle.ass")).toBe(true);
  });

  it("recognizes .ssa files", () => {
    expect(isNativeAss("subtitle.ssa")).toBe(true);
  });

  it("rejects .srt files", () => {
    expect(isNativeAss("subtitle.srt")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isNativeAss("subtitle.ASS")).toBe(true);
  });
});

describe("isConvertible", () => {
  it("accepts .srt files", () => {
    expect(isConvertible("subtitle.srt")).toBe(true);
  });

  it("accepts .sub files", () => {
    expect(isConvertible("subtitle.sub")).toBe(true);
  });

  it("rejects .ass files (native, not convertible)", () => {
    expect(isConvertible("subtitle.ass")).toBe(false);
  });

  it("accepts .vtt files", () => {
    expect(isConvertible("subtitle.vtt")).toBe(true);
  });

  it("is case-insensitive for .vtt files", () => {
    expect(isConvertible("subtitle.VTT")).toBe(true);
  });
});

describe("WebVTT HDR conversion prep", () => {
  it("builds ASS dialogue from basic WebVTT text cues", () => {
    const vtt = [
      "WEBVTT",
      "",
      "cue-a",
      "00:00:01.000 --> 00:00:02.500",
      "First line",
      "",
      "00:00:03.000 --> 00:00:04.000",
      "<i>Second</i> line",
    ].join("\n");

    const { content: doc } = convertTextCueSubtitleToAss(vtt);

    expect(doc).toContain("Dialogue: 0,0:00:01.00,0:00:02.50");
    expect(doc).toContain("First line");
    expect(doc).toContain("{\\i1}Second{\\i0} line");
  });

  it("ignores WebVTT cue settings instead of leaking them into ASS text", () => {
    const vtt = [
      "WEBVTT",
      "",
      "00:00:05.000 --> 00:00:06.000 line:90% position:50% align:center",
      "Positioned cue",
    ].join("\n");

    const { content: doc } = convertTextCueSubtitleToAss(vtt);

    expect(doc).toContain("Positioned cue");
    expect(doc).not.toContain("line:90%");
    expect(doc).not.toContain("position:50%");
  });

  it("rejects WebVTT files with no parseable cues before emitting empty ASS", () => {
    const { captions } = parseSubtitle("WEBVTT\n\nNOTE\ncomment only");

    expect(() => buildAssDocumentFromCaptions(captions)).toThrow(/No subtitle cues/);
  });

  it.each([
    ["A &amp; B &lt;3 &gt;2 &copy; &eacute; &NotEqualTilde;", "A & B <3 >2 © é \u2242\u0338"],
    ["&#65; &#x1F642; &nbsp;&lrm;&rlm;", "A 🙂 \u00a0\u200e\u200f"],
    ["&copy 2026 &amp=x", "© 2026 &=x"],
    ["&madeup; &#x; &#;", "&madeup; &#x; &#;"],
    ["&#0; &#xD800; &#1114112; &#128;", "� � � €"],
    ["&amp;amp; &amp;lt;b&amp;gt;", "&amp; &lt;b&gt;"],
    ["&#92;N &#92;h", "\\N \\h"],
  ])("decodes WebVTT references once with HTML data-state rules: %s", (input, expected) => {
    const { content } = convertTextCueSubtitleToAss(
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${input}\n`
    );
    expect(readAssText(generatedDialogueText(content))).toEqual({
      visible: expected,
      overrides: [],
    });
  });

  it("keeps nested WebVTT emphasis across class names, mixed tags and inner closes", () => {
    const cue = "<b.red>Hi <b>B</b> C</b> <i.blue.extra>World <u.a><u>1</u>2</u></i>";
    const { content } = convertTextCueSubtitleToAss(`WEBVTT\n\n00:01.000 --> 00:02.000\n${cue}\n`);
    expect(generatedDialogueText(processAssContent(content, 203, "PQ"))).toBe(
      String.raw`{\b1}Hi B C{\b0} {\i1}World {\u1}12{\u0}{\i0}`
    );
  });

  it("does not turn class names, encoded tags, or unmatched closes into ASS overrides", () => {
    const cue = String.raw`</u><b.{\an8}>text</b> &lt;i.blue&gt; <c.red>plain</c>`;
    const { content } = convertTextCueSubtitleToAss(`WEBVTT\n\n00:01.000 --> 00:02.000\n${cue}\n`);
    expect(readAssText(generatedDialogueText(content))).toEqual({
      visible: "text <i.blue> plain",
      overrides: ["\\b1", "\\b0"],
    });
  });

  it("keeps decoded markup and ASS-looking references literal while original tags remain active", () => {
    const input =
      '&lt;b&gt;literal&lt;/b&gt; &#123;&#92;an8&#125; <b>bold</b> <font color="#FFFFFF">white</font>';
    const { content } = convertTextCueSubtitleToAss(
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${input}\n`
    );
    const result = readAssText(generatedDialogueText(processAssContent(content, 203, "PQ")));
    expect(result).toEqual({
      visible: "<b>literal</b> {\\an8} bold white",
      overrides: ["\\b1", "\\b0", "\\1c&H949494&", "\\1c"],
    });
  });

  it("does not create new markup or a reference across original tag boundaries", () => {
    const input = '&am<c>p;</c> &lt;<i>b</i>&gt; <span title="<b>">tail';
    const { content } = convertTextCueSubtitleToAss(
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${input}\n`
    );
    expect(readAssText(generatedDialogueText(content))).toEqual({
      visible: '&amp; <b> ">tail',
      overrides: ["\\i1", "\\i0"],
    });
  });

  it("keeps decoded physical line breaks inside one ASS Dialogue record", () => {
    const { content } = convertTextCueSubtitleToAss(
      "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nfirst&#13;&#10;Dialogue: literal&#10;last\n"
    );
    expect(content.match(/^Dialogue:/gm)).toHaveLength(1);
    expect(readAssText(generatedDialogueText(content)).visible).toBe(
      "first\nDialogue: literal\nlast"
    );
  });

  it("preserves text and later references after an overflowing numeric WebVTT reference", () => {
    const input = `&#${"9".repeat(4_096)}; tail &amp; &#65;`;
    const { content } = convertTextCueSubtitleToAss(
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${input}\n`
    );
    expect(content.match(/^Dialogue:/gm)).toHaveLength(1);
    expect(readAssText(generatedDialogueText(content))).toEqual({
      visible: "� tail & A",
      overrides: [],
    });
  });

  it("does not decode references in SRT or MicroDVD as a side effect", () => {
    const text = "A &amp; B &#123;";
    for (const input of [`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`, `{25}{50}${text}`]) {
      const { content } = convertTextCueSubtitleToAss(input);
      expect(readAssText(generatedDialogueText(content)).visible).toBe(text);
    }
  });
});

describe("literal ASS text semantics", () => {
  it("preserves short literal escape combinations between trusted formatting tags", () => {
    const characters = ["\\", "{", "}", "N", "n", "h", "\u2060", "🙂"];
    for (const first of characters) {
      for (const second of characters) {
        for (const third of characters) {
          const input = first + second + third;
          const encoded = escapeSrtUserText(input);
          expect(readAssText(`{\\b1}${encoded}{\\b0}`)).toEqual({
            visible: input.replaceAll("\u2060", ""),
            overrides: ["\\b1", "\\b0"],
          });
        }
      }
    }
  });

  it("retains existing word joiners without duplicating or consuming them", () => {
    const input = "\u2060\\\u2060N \\\u2060\u2060🙂\u2060";
    expect(escapeSrtUserText(input)).toBe(input);
    expect(readAssText(escapeSrtUserText(input))).toEqual({
      visible: "\\N \\🙂",
      overrides: [],
    });
  });

  it.each([
    String.raw`C:\Temp`,
    String.raw`C:\New`,
    String.raw`\N \n \h`,
    String.raw`a\\b \{literal\} {\an8}`,
    "trailing\\",
  ])("preserves visible literal characters across text formats: %s", (text) => {
    const inputs = [
      `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`,
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`,
      `{25}{50}${text}`,
    ];
    for (const input of inputs) {
      const { content } = convertTextCueSubtitleToAss(input);
      expect(readAssText(generatedDialogueText(content))).toEqual({ visible: text, overrides: [] });
    }
  });

  it("keeps real breaks distinct from literal backslash-N and preserves an existing word joiner", () => {
    const input = "literal \\N<br>next\r\nlast\\\u2060N";
    const text = processSrtUserText(input);
    expect(readAssText(text)).toEqual({ visible: "literal \\N\nnext\nlast\\N", overrides: [] });
    expect(text).not.toContain("\u2060\u2060");
  });

  it("preserves glyph coverage and literal text through HDR and timing conversion", () => {
    const cue = String.raw`C:\New {\fnOther} &eacute; &#x1F642; <b>bold</b>`;
    const { content } = convertTextCueSubtitleToAss(
      `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${cue}\n`
    );
    const shifted = shiftSubtitles(processAssContent(content, 203, "PQ"), { offsetMs: 1000 });
    expect(readAssText(generatedDialogueText(shifted.content))).toEqual({
      visible: "C:\\New {\\fnOther} é 🙂 bold",
      overrides: ["\\b1", "\\b0"],
    });
    expect(parseSubtitle(shifted.content).captions[0]).toMatchObject({ start: 2000, end: 3000 });
    const usage = collectFonts(shifted.content);
    expect(collectFontsWithParser(shifted.content, parseAss)).toEqual(usage);
    expect(usage.map((font) => font.key)).toEqual([
      { family: "Arial", weight: 400, italic: false },
      { family: "Arial", weight: 700, italic: false },
    ]);
    const plainGlyphs = usage[0]!.codepoints;
    for (const char of "C:\\New{\\fnOther}é🙂") {
      expect(plainGlyphs.has(char.codePointAt(0)!)).toBe(true);
    }
    expect([...usage[1]!.codepoints]).toEqual([98, 111, 108, 100]);
  });
});

// ── SRT pipeline integration — three category-separated suites ──────
// Split into regression / security / composed so a future failure
// vitest line points directly at which property broke (the previous
// single-describe layout meant the failing test name carried the
// category in its own title; with 3 describes the file outline shows
// the three properties as siblings).

// Regression: buildAssDocument must NOT re-escape preprocessSrtColors'
// injected color tags. A past defect silently broke SRT→HDR color
// conversion when the escape pass touched our trusted overrides.
describe("SRT pipeline integration — color-tag preservation regression", () => {
  it("preserves preprocessSrtColors' injected color tags through buildAssDocument", () => {
    const srt = '<font color="#FF0000">Red text</font>';
    const escaped = escapeSrtUserText(srt);
    const withColors = preprocessSrtColors(escaped);
    const doc = buildAssDocument([{ start: 0, end: 1000, text: withColors }]);
    // The injected color tag must survive untouched — NOT escaped as
    // `\{\\1c&H...` literal text. A passing test means SRT→HDR still
    // carries user colors into the HDR color stage.
    expect(doc).toMatch(/\{\\1c&H0000FF&\}/);
    expect(doc).toContain("Red text");
    // `{` must NOT appear escaped in the Dialogue line emitted for our tag
    expect(doc).not.toMatch(/\\\{\\\\1c/);
  });

  it("restores only color while surrounding bold, italic, and underline stay active", () => {
    const processed = processSrtUserText(
      '<b><i><u><font color="#FF0000">colored</font> styled tail</u></i></b>'
    );
    const doc = buildAssDocument([{ start: 0, end: 1_000, text: processed }]);
    const dialogue = doc.split("\n").find((line) => line.startsWith("Dialogue:"));

    expect(dialogue).toContain(
      "{\\b1}{\\i1}{\\u1}{\\1c&H0000FF&}colored{\\1c} styled tail{\\u0}{\\i0}{\\b0}"
    );
    expect(dialogue).not.toContain("{\\r}");
  });
});

// Security: a crafted SRT carrying literal `{...}` must NOT be able to
// smuggle ASS overrides into the rendered output. escapeSrtUserText
// neutralizes user braces; the integration here verifies the escaped
// form survives buildAssDocument as literal text.
describe("SRT pipeline integration — override-injection security", () => {
  it("escapes user braces so a crafted SRT cannot smuggle ASS overrides", () => {
    const srt = "{\\an8}hello"; // user-supplied literal
    const escaped = escapeSrtUserText(srt);
    const doc = buildAssDocument([{ start: 0, end: 1000, text: escaped }]);
    // The emitted Dialogue must carry escaped braces — libass renders as
    // literal `{\an8}hello`, NOT as a repositioning override.
    expect(readAssText(generatedDialogueText(doc))).toEqual({
      visible: "{\\an8}hello",
      overrides: [],
    });
  });
});

// Composed: both properties hold simultaneously when user braces and
// our injected color tags are present in the same input.
describe("SRT pipeline integration — composed (braces + color tags)", () => {
  it("handles a composed SRT with both user braces and color tags correctly", () => {
    const srt = '{literal}<font color="#00FF00">green</font>{more}';
    const escaped = escapeSrtUserText(srt);
    const withColors = preprocessSrtColors(escaped);
    const doc = buildAssDocument([{ start: 0, end: 1000, text: withColors }]);
    // User braces survive as literal text
    expect(doc).toContain("\\{literal\\}");
    expect(doc).toContain("\\{more\\}");
    // Our injected color override survives unescaped (BGR order)
    expect(doc).toMatch(/\{\\1c&H00FF00&\}/);
    expect(doc).toContain("green");
  });
});

describe("unknown HTML stripping", () => {
  function convert(text: string): string {
    return convertTextCueSubtitleToAss(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`)
      .content.split("\n")
      .at(-1)!;
  }

  it("strips unknown complete tags while keeping supported tags and unmatched tails", () => {
    expect(convert("<unknown>before</unknown><b>bold</b><br>after <<unfinished")).toBe(
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,before{\\b1}bold{\\b0}\\Nafter <<unfinished"
    );
  });

  it("retains the existing first-opener-to-next-closer behavior", () => {
    expect(convert("a<outer<inner>b<>c>tail<")).toBe(
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,abc>tail<"
    );
  });

  it("handles repeated unmatched openers at the accepted cue boundary across a batch", () => {
    const text = "<".repeat(64000);
    const input = Array.from(
      { length: 8 },
      (_, i) => `${i + 1}\n00:00:01,000 --> 00:00:02,000\n${text}`
    ).join("\n\n");
    const result = convertTextCueSubtitleToAss(input);
    expect(result.skippedCount).toBe(0);
    const dialogues = result.content.split("\n").filter((line) => line.startsWith("Dialogue:"));
    expect(dialogues).toHaveLength(8);
    for (const line of dialogues)
      expect(line).toBe(`Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,${text}`);
    expect(() => convertTextCueSubtitleToAss(`1\n00:00:01,000 --> 00:00:02,000\n${text}<`)).toThrow(
      /64000-character limit/
    );
  });
});
