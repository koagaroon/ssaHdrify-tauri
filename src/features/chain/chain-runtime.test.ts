/**
 * Chain runtime tests — pin the contract that `runChain` produces
 * the same output as manual sequential calls to the underlying
 * transforms. If a future refactor drifts the chain executor's call
 * sequence (different argument shape, missing intermediate, double-
 * application), these tests fail before any user sees it.
 *
 * Embed-step tests cover the pre-resolved-subset contract: missing
 * params throws, empty subsets array short-circuits, and a populated
 * subsets array inserts a [Fonts] section with the supplied bytes.
 */

import { describe, expect, it } from "vitest";

import { runChain, resolveChainOutputPath } from "./chain-runtime";
import type { ChainPlan } from "./chain-types";
import { processAssContent } from "../hdr-convert/ass-processor";
import { shiftSubtitles } from "../timing-shift/timing-engine";
import { buildFontEntry } from "../font-embed/ass-uuencode";

// ── Fixtures ───────────────────────────────────────────────

const ASS_FIXTURE = [
  "[Script Info]",
  "ScriptType: v4.00+",
  "",
  "[V4+ Styles]",
  "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
  "Style: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,2,2,10,10,10,1",
  "",
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  "Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Hello world",
  "Dialogue: 0,0:00:04.00,0:00:06.00,Default,,0,0,0,,Second line",
  "",
].join("\n");

const INPUT_PATH = "C:\\subs\\episode01.ass";

// ── HDR-only chain ──────────────────────────────────────────

describe("runChain — single HDR step", () => {
  it("produces same content as direct processAssContent call", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 1000 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    const expected = processAssContent(ASS_FIXTURE, 1000, "PQ");
    expect(result.content).toBe(expected);
  });

  it("HLG variant matches direct call", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "HLG", brightness: 1000 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    const expected = processAssContent(ASS_FIXTURE, 1000, "HLG");
    expect(result.content).toBe(expected);
  });

  it("rejects an HLG step just above the reference peak", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "HLG", brightness: 1001 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    expect(() => runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE })).toThrow(
      /HLG.*1000/
    );
  });

  it("emits no notes for a single HDR step", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 203 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    expect(result.notes).toEqual([]);
  });
});

// ── Shift-only chain ────────────────────────────────────────

describe("runChain — single shift step", () => {
  it("produces same content as direct shiftSubtitles call", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: 2000 } }],
      outputTemplate: "{name}.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    const expected = shiftSubtitles(ASS_FIXTURE, { offsetMs: 2000 });
    expect(result.content).toBe(expected.content);
  });

  it("threshold variant matches direct call", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: -500, thresholdMs: 60000 } }],
      outputTemplate: "{name}.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    const expected = shiftSubtitles(ASS_FIXTURE, {
      offsetMs: -500,
      thresholdMs: 60000,
    });
    expect(result.content).toBe(expected.content);
  });

  it("inherits and preserves a MicroDVD FPS declaration", () => {
    const content = "{1}{1}25.000\r\n{25}{50}Hello\r\n";
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: 1000 } }],
      outputTemplate: "{name}.shifted.sub",
    };
    const result = runChain({
      plan,
      inputPath: "C:\\subs\\episode01.sub",
      content,
    });

    expect(result.content).toBe("{1}{1}25.000\r\n{50}{75}Hello\r\n");
    expect(result.notes[0]).toMatch(/format: sub/i);
  });

  it("rejects a non-finite shift offset in a chain step (no misleading zero-shift)", () => {
    // Same CLI-boundary guard as the standalone convertShift: a NaN offset
    // would be silently clamped to a zero-shift success. The chain shift
    // transform must reject it up front.
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: NaN } }],
      outputTemplate: "{name}.shifted.ass",
    };
    expect(() => runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE })).toThrow(
      /Invalid offsetMs/
    );
  });

  it("emits a diagnostic note with shift counts and detected format", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: 2000 } }],
      outputTemplate: "{name}.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    expect(result.notes).toHaveLength(1);
    // `format` value is lowercase per `SubtitleFormat` (e.g., "ass") —
    // case-insensitive match so the test doesn't pin the format-token
    // casing to a particular convention.
    expect(result.notes[0]).toMatch(/shift: \d+\/\d+ entries shifted \(format: ass\)/i);
  });

  it("reports skippedCount = 0 on a clean shift (no oversized captions)", () => {
    // Pin the structured skippedCount field that replaced the
    // previous note-suffix shape. The Rust shell
    // routes this through its oversized-caption warning when > 0;
    // the zero case must NOT trigger any warning, which the Rust
    // side guarantees only if the field is structurally a number
    // (not a string-parsed suffix).
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: 1000 } }],
      outputTemplate: "{name}.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    expect(result.skippedCount).toBe(0);
  });

  it("reports skippedCount without recounting preserved cues across shifts", () => {
    // Companion to the standalone-side oversized SRT test in
    // cli-engine-roundtrip.test.ts. The chain runs against ASS, so
    // the fixture stuffs one Dialogue line with text exceeding
    // MAX_CAPTION_TEXT_LEN (64,000 chars). parseAss emits a skipped
    // placeholder for that line, shiftTransform forwards the count
    // to TransformResult.skippedCount, and runChain promotes it into
    // ChainResult.skippedCount without recounting it. The note must NOT carry the count
    // as a string suffix (the earlier shape this replaced) —
    // it's structurally separate now.
    const huge = "A".repeat(65_000);
    const oversizedAss = [
      "[Script Info]",
      "ScriptType: v4.00+",
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
      "Style: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,2,2,10,10,10,1",
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      `Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,${huge}`,
      "Dialogue: 0,0:00:04.00,0:00:06.00,Default,,0,0,0,,Normal caption",
      "",
    ].join("\n");
    const plan: ChainPlan = {
      steps: [{ kind: "shift", params: { offsetMs: 1000 } }],
      outputTemplate: "{name}.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: oversizedAss });
    expect(result.skippedCount).toBe(1);
    // Note stays clean — no string-embedded skipped count.
    expect(result.notes[0]).not.toMatch(/oversized/i);
    expect(result.notes[0]).not.toMatch(/skipped/i);

    const repeatedShiftPlan: ChainPlan = {
      steps: [
        { kind: "shift", params: { offsetMs: 1000 } },
        { kind: "shift", params: { offsetMs: 2000 } },
      ],
      outputTemplate: "{name}.shifted-twice.ass",
    };
    const repeated = runChain({
      plan: repeatedShiftPlan,
      inputPath: INPUT_PATH,
      content: oversizedAss,
    });
    expect(repeated.skippedCount).toBe(1);
  });
});

// ── Multi-step chains: HDR + Shift in both orders ───────────

describe("runChain — HDR + Shift composition", () => {
  it("hdr then shift matches manual sequential calls", () => {
    const plan: ChainPlan = {
      steps: [
        { kind: "hdr", params: { eotf: "PQ", brightness: 1000 } },
        { kind: "shift", params: { offsetMs: 2000 } },
      ],
      outputTemplate: "{name}.hdr.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });

    const afterHdr = processAssContent(ASS_FIXTURE, 1000, "PQ");
    const afterShift = shiftSubtitles(afterHdr, { offsetMs: 2000 });
    expect(result.content).toBe(afterShift.content);
  });

  it("shift then hdr matches manual sequential calls (different order, different result)", () => {
    const plan: ChainPlan = {
      steps: [
        { kind: "shift", params: { offsetMs: 2000 } },
        { kind: "hdr", params: { eotf: "PQ", brightness: 1000 } },
      ],
      outputTemplate: "{name}.shifted.hdr.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });

    const afterShift = shiftSubtitles(ASS_FIXTURE, { offsetMs: 2000 });
    const afterHdr = processAssContent(afterShift.content, 1000, "PQ");
    expect(result.content).toBe(afterHdr);
  });

  it("collects notes from each step in order", () => {
    const plan: ChainPlan = {
      steps: [
        { kind: "hdr", params: { eotf: "PQ", brightness: 1000 } },
        { kind: "shift", params: { offsetMs: 2000 } },
      ],
      outputTemplate: "{name}.hdr.shifted.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    // HDR currently emits no notes; shift emits one. If HDR adds
    // notes later, this assertion's shape stays — just the count
    // changes.
    expect(result.notes).toHaveLength(1);
    expect(result.notes[0]).toMatch(/shift:/);
  });
});

// ── Embed step (pre-resolved subsets contract) ──────────────

describe("runChain — embed step", () => {
  it("throws a clear error when params.subsets is undefined", () => {
    // Rust shell didn't pre-resolve — defensive error pointing at
    // the contract violation rather than crashing in applyFontEmbed.
    const plan: ChainPlan = {
      steps: [
        {
          kind: "embed",
          params: {
            fontDirs: [],
            recursiveFontDirs: [],
            fontFiles: [],
            noSystemFonts: false,
            onMissing: "warn",
            // subsets intentionally omitted
          },
        },
      ],
      outputTemplate: "{name}.embed.ass",
    };
    // pin the FULL actionable message,
    // not just the "requires pre-resolved font subsets" prefix. The
    // tail "(params.subsets is undefined — likely a CLI/runtime
    // version mismatch…)" is the diagnostic half of the message;
    // dropping it would leave debug-readers without the
    // CLI/runtime-mismatch hint that says where to look. Same shape
    // as the pin on the hdr-step error.
    expect(() => runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE })).toThrow(
      /step 1 \(embed\) failed: embed step in chain requires pre-resolved font subsets[\s\S]*?CLI\/runtime version mismatch/
    );
  });

  it("annotates a MID-chain (step 2) failure with the correct step number", () => {
    // Step 1 (hdr) succeeds; step 2 (embed) throws because no subsets were
    // pre-resolved. Pins the `i + 1` numbering at step >= 2 AND the
    // abort-on-first-failure model (the throw aborts the chain) — the
    // single-step tests above only ever exercise "step 1 (...) failed".
    const plan: ChainPlan = {
      steps: [
        { kind: "hdr", params: { eotf: "PQ", brightness: 203 } },
        {
          kind: "embed",
          params: {
            fontDirs: [],
            recursiveFontDirs: [],
            fontFiles: [],
            noSystemFonts: false,
            onMissing: "warn",
            // subsets intentionally omitted → step 2 throws
          },
        },
      ],
      outputTemplate: "{name}.embed.ass",
    };
    expect(() => runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE })).toThrow(
      /step 2 \(embed\) failed: embed step in chain requires pre-resolved font subsets/
    );
  });

  it("returns input content unchanged when subsets array is empty", () => {
    // Legit case: subtitle has no font references, or all lookups
    // failed under --on-missing warn. Skip the [Fonts] insertion.
    const plan: ChainPlan = {
      steps: [
        {
          kind: "embed",
          params: {
            fontDirs: [],
            recursiveFontDirs: [],
            fontFiles: [],
            noSystemFonts: false,
            onMissing: "warn",
            subsets: [],
          },
        },
      ],
      outputTemplate: "{name}.embed.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    expect(result.content).toBe(ASS_FIXTURE);
    expect(result.notes).toEqual(["embed: 0 fonts embedded (no resolvable references)"]);
  });

  it("inserts a [Fonts] section with the production-decoded subset bytes", () => {
    // Pins the wire contract through the REAL decoder: chain-runtime's
    // production decodeBase64 must turn "AAECAw==" into exactly
    // [0,1,2,3] before buildFontEntry UU-encodes it. The byte-level assertion
    // below catches a decodeBase64 regression.
    const plan: ChainPlan = {
      steps: [
        {
          kind: "embed",
          params: {
            fontDirs: [],
            recursiveFontDirs: [],
            fontFiles: [],
            noSystemFonts: false,
            onMissing: "warn",
            // base64("\x00\x01\x02\x03") === "AAECAw==". Decoded by
            // chain-runtime via the local decoder -> matches the Rust shell's
            // serde-base64 wire format. (Not atob: the CLI runtime is bare
            // deno_core without Web APIs.)
            subsets: [{ fontName: "Arial.ttf", dataB64: "AAECAw==" }],
          },
        },
      ],
      outputTemplate: "{name}.embed.ass",
    };
    const result = runChain({ plan, inputPath: INPUT_PATH, content: ASS_FIXTURE });
    expect(result.content).toContain("[Fonts]");
    // Full entry (header + UU body) for the decoded bytes — if decodeBase64
    // produced the wrong bytes, this exact-substring match fails.
    expect(result.content).toContain(buildFontEntry("Arial.ttf", new Uint8Array([0, 1, 2, 3])));
    expect(result.notes).toEqual(["embed: 1 font(s) embedded"]);
  });
});

// ── Output path resolution ──────────────────────────────────

describe("resolveChainOutputPath", () => {
  it("substitutes {name} and {ext} from the input path", () => {
    expect(resolveChainOutputPath("C:\\subs\\episode01.ass", "{name}.hdr.shifted.ass")).toBe(
      "C:\\subs\\episode01.hdr.shifted.ass"
    );
  });

  it("preserves backslash style on Windows-shape inputs", () => {
    expect(resolveChainOutputPath("C:\\subs\\ep01.ass", "{name}.processed.ass")).toBe(
      "C:\\subs\\ep01.processed.ass"
    );
  });

  it("preserves forward-slash style on Windows paths", () => {
    expect(resolveChainOutputPath("C:/subs/ep01.ass", "{name}.processed.ass")).toBe(
      "C:/subs/ep01.processed.ass"
    );
  });

  it("accepts drive-root input (regression for Z:\\file.ass)", () => {
    // Same regression class as the bug fixed in commit d01402b — the
    // shared decomposeInputPath helper guarantees drive-root is
    // accepted consistently here too.
    expect(resolveChainOutputPath("Z:\\cat.ass", "{name}.hdr.shifted.embed.ass")).toBe(
      "Z:\\cat.hdr.shifted.embed.ass"
    );
  });

  it("substitutes {ext} preserving the dot", () => {
    expect(resolveChainOutputPath("C:\\subs\\ep01.ass", "{name}.shifted{ext}")).toBe(
      "C:\\subs\\ep01.shifted.ass"
    );
  });

  it("collapses adjacent dots from empty token substitutions", () => {
    // A template like `{name}.{lang}.ass` with no `{lang}` token
    // support at chain level leaves `{lang}` literal — but if a user
    // writes a deliberate `{name}..ass`, substituteTemplate normalizes
    // it (template-literal dot-run collapse, Phase A).
    expect(resolveChainOutputPath("C:\\subs\\ep01.ass", "{name}..processed.ass")).toBe(
      "C:\\subs\\ep01.processed.ass"
    );
  });

  it("preserves intentional `..` inside user content", () => {
    // Fan-sub filenames legitimately carry `..` in the baseName — e.g.,
    // `[Group]Show..special.ass`. The blanket post-substitution
    // collapse used previously fused those into a single dot, corrupting
    // the output filename. The boundary-aware substituteTemplate now
    // touches dots only at value↔literal junctions and inside template
    // literals; value-internal `..` survives.
    expect(
      resolveChainOutputPath("C:\\subs\\[Group]Show..special.ass", "{name}.shifted{ext}")
    ).toBe("C:\\subs\\[Group]Show..special.shifted.ass");
    expect(
      resolveChainOutputPath("C:\\subs\\[Group]Show..special.ass", "{name}.shifted.{ext}")
    ).toBe("C:\\subs\\[Group]Show..special.shifted.ass");
  });

  it("substitutes values containing `$` literally", () => {
    // String#replace with $-bearing replacement strings interprets
    // `$&` / `$'` / `` $` `` / `$<N>` as backref tokens. Filenames
    // with `$` are rare but legal (Windows admin shares like `c$`,
    // batch scripts named `build_$1.ass`, etc.). substituteTemplate
    // routes values through split-join so `$&` stays literal.
    expect(resolveChainOutputPath("C:\\subs\\build_$&_v2.ass", "{name}.shifted{ext}")).toBe(
      "C:\\subs\\build_$&_v2.shifted.ass"
    );
  });

  it("rejects relative-path inputs (must be absolute)", () => {
    expect(() => resolveChainOutputPath("ep01.ass", "{name}.processed.ass")).toThrow(
      /must be absolute/
    );
  });

  it("rejects unsafe output filenames (e.g., reserved names)", () => {
    expect(() => resolveChainOutputPath("C:\\subs\\CON.ass", "{name}.processed.ass")).toThrow(
      /reserved name/
    );
  });

  // ── Chain template + shape pins ──

  it("rejects unknown template tokens (chain-level allowlist)", () => {
    // chain-level templates support only {name} / {ext}.
    // Per-step tokens like {eotf} / {format} previously substituted
    // to "" silently; now they throw at resolve time so users see the
    // mismatch instead of getting a path with collapsed dots.
    expect(() => resolveChainOutputPath(INPUT_PATH, "{name}.{eotf}.ass")).toThrow(/unknown token/);
    expect(() => resolveChainOutputPath(INPUT_PATH, "{name}.{format}.ass")).toThrow(
      /unknown token/
    );
  });

  it("rejects uppercase / mixed-case unknown tokens", () => {
    // The chain validator's regex is widened to
    // [a-zA-Z_][a-zA-Z0-9_]{0,31} (case-insensitive) so capitalized
    // typos like {Eotf} / {NAME} / {Format} hit the chain-level
    // error path with a clear "unknown token 'X'" message, instead
    // of falling through to substituteTemplate's lowercase-only
    // lexer + brace-gate downstream. Pin this so a future refactor
    // dropping the case-widening would surface here.
    expect(() => resolveChainOutputPath(INPUT_PATH, "{name}.{Eotf}.ass")).toThrow(/unknown token/);
    expect(() => resolveChainOutputPath(INPUT_PATH, "{NAME}.processed.ass")).toThrow(
      /unknown token/
    );
    expect(() => resolveChainOutputPath(INPUT_PATH, "{name}.{Format}.ass")).toThrow(
      /unknown token/
    );
  });

  it("rejects over-cap unknown tokens via the downstream brace gate", () => {
    // 33-char lowercase tokens exceed both the chain
    // validator's {0,31} bound AND substituteTemplate's matching
    // {0,31} bound — they fall through both lexers as literal text.
    // assertSafeOutputFilename then catches the `{` / `}` characters
    // and surfaces the failure. Pre-fix the substituter regex was
    // unbounded, silently collapsing 33+ char tokens to "" and
    // producing a hidden output filename.
    const longToken = "a".repeat(33);
    expect(() => resolveChainOutputPath(INPUT_PATH, `{name}.{${longToken}}.processed.ass`)).toThrow(
      /illegal characters/
    );
  });

  it("hdr step rejects non-ASS input with an actionable message", () => {
    // feeding raw SRT to a chain HDR step previously
    // produced garbage output silently. The shape guard now throws
    // with guidance pointing at standalone `hdr` first.
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 1000 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    const srt = "1\n00:00:01,000 --> 00:00:02,000\nHello\n";
    // pin the FULL actionable message, not just the
    // "requires ASS ... SSA content" prefix. The guidance "Run hdr
    // standalone first" is the action-taking half of the message; a
    // refactor that drops it would leave users with "ASS required" but
    // no idea what to do. `[\s\S]*?` (lazy) crosses the newline between
    // sentence one and the guidance.
    expect(() => runChain({ plan, inputPath: INPUT_PATH, content: srt })).toThrow(
      /requires ASS.*SSA content[\s\S]*?Run `hdr` standalone first/
    );
  });

  it("keeps standalone conversion guidance for MicroDVD input to a chain HDR step", () => {
    const plan: ChainPlan = {
      steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 1000 } }],
      outputTemplate: "{name}.hdr.ass",
    };
    const sub = "{1}{1}25.000\n{25}{50}Hello\n";

    expect(() => runChain({ plan, inputPath: "C:\\subs\\episode01.sub", content: sub })).toThrow(
      /requires ASS.*SSA content[\s\S]*?Run `hdr` standalone first/
    );
  });

  it.each([" [Script Info]", "\t[V4+ Styles]", "[ Script Info]", "[Script Info ]"])(
    "hdr step rejects malformed whitespace in an ASS-like header: %j",
    (header) => {
      const plan: ChainPlan = {
        steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 1000 } }],
        outputTemplate: "{name}.hdr.ass",
      };
      const malformed = [
        header,
        "ScriptType: v4.00+",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Text",
        "Dialogue: 0,0:00:01.00,0:00:02.00,Default,Hello",
        "",
      ].join("\n");

      expect(() => runChain({ plan, inputPath: INPUT_PATH, content: malformed })).toThrow(
        /requires ASS.*SSA content/
      );
    }
  );

  it("rejects empty chain plans and invalid HDR step eotf while accepting BOM-prefixed ASS", () => {
    expect(() =>
      runChain({
        plan: { steps: [], outputTemplate: "{name}.out.ass" },
        inputPath: INPUT_PATH,
        content: ASS_FIXTURE,
      })
    ).toThrow(/at least one step/);

    expect(() =>
      runChain({
        plan: {
          steps: [{ kind: "hdr", params: { eotf: "BOGUS" as "PQ", brightness: 203 } }],
          outputTemplate: "{name}.out.ass",
        },
        inputPath: INPUT_PATH,
        content: ASS_FIXTURE,
      })
    ).toThrow(/Invalid eotf/);

    const bomResult = runChain({
      plan: {
        steps: [{ kind: "hdr", params: { eotf: "PQ", brightness: 203 } }],
        outputTemplate: "{name}.out.ass",
      },
      inputPath: INPUT_PATH,
      content: `\uFEFF${ASS_FIXTURE}`,
    });
    expect(bomResult.content.startsWith("\uFEFF[Script Info]")).toBe(true);
  });
});
