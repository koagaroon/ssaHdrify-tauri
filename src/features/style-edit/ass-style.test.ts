import { describe, it, expect } from "vitest";
import {
  ASS_COLUMNS,
  ASS_PROPERTIES,
  parseAssStyle,
  EXAMPLE_STYLE,
  MAX_STYLE_LINE,
  type AssProperty,
} from "./ass-style";
import { applyStyleEdit, createStyleDocumentPlanner, planStyleEdit } from "./style-editor";
import { translate } from "../../i18n/useI18n";

const sample =
  "Style: Body,Example Serif,80,&H00FFFFFF,&H00FFFFFF,&H00404040,&H00000000,0,0,0,0,95,100,3,0,1,0,0,8,10,10,10,1";

function change(column: (typeof ASS_COLUMNS)[number], value: string) {
  const fields = sample.slice("Style: ".length).split(",");
  return "Style: " + fields.with(ASS_COLUMNS.indexOf(column), value).join(",");
}

function apply(fields: readonly AssProperty[], line = sample) {
  return { appearance: { line, fields } };
}

const text = [
  "\uFEFF[Script Info]",
  "[V4+ Styles]",
  "Format: Shadow, Name, OUTLINE, Extra, Fontsize",
  "Style: 1, Subtitles, 2 , untouched, 44",
  "Style: 4, Signs, 6,keep,18",
  "[Events]",
  "Dialogue: 0,0:00:00.00,0:00:01.00,Subtitles,{\\bord3}Hello, world",
].join("\r\n");

describe("standalone ASS style input", () => {
  it("reads a complete V4+ line including a trailing newline", () => {
    expect(parseAssStyle(sample + "\r\n")).toMatchObject({ error: null, name: "Body" });
    expect(parseAssStyle(EXAMPLE_STYLE).error).toBeNull();
    for (const field of ASS_COLUMNS) {
      for (const lang of ["en", "zh"] as const) {
        const key = "style_field_" + field;
        expect(translate(lang, key)).not.toBe(key);
      }
    }
  });
  it.each([
    sample.slice(7),
    sample + ",1",
    sample.slice(0, -2),
    sample + "\n" + sample,
    sample + "\r[Events]",
    sample + "\u2028",
    sample.replace("Serif", "Se\u200Brif"),
    sample.replace("Serif", "Se\uDFFF"),
  ])("rejects ambiguous or hidden input %#", (line) => {
    expect(parseAssStyle(line).error).not.toBeNull();
  });
  it("limits text before splitting fields", () => {
    const padded = sample.padEnd(MAX_STYLE_LINE);
    expect(parseAssStyle(padded).error).toBeNull();
    expect(parseAssStyle(padded + " ").error).toBe("long");
  });
  it.each([
    ["Name", "A".repeat(256), "A".repeat(257)],
    ["Fontname", "字".repeat(128), "字".repeat(129)],
    ["Fontsize", "200", "200.01"],
    ["Fontsize", "1", "0.9"],
    ["PrimaryColour", "&H00ff00FF", "&H00GG00FF"],
    ["SecondaryColour", "&HFF000000", "#000000"],
    ["OutlineColour", "&H00000000", "&H000000000"],
    ["BackColour", "&H01020304", "&H010203"],
    ["Bold", "-1", "2"],
    ["Italic", "0", "true"],
    ["Underline", "-1", "1"],
    ["StrikeOut", "0", ""],
    ["ScaleX", "100.5", "0"],
    ["ScaleY", "10000", "10001"],
    ["Spacing", "-2.5", "NaN"],
    ["Angle", "-360.25", "1e309"],
    ["BorderStyle", "3", "2"],
    ["Outline", "2.5", "abc"],
    ["Shadow", "0", "-1"],
    ["Alignment", "9", "10"],
    ["MarginL", "9999", "10000"],
    ["MarginR", "0", "-1"],
    ["MarginV", "0012", "12.5"],
    ["Encoding", "255", "256"],
  ] as const)("validates %s and identifies its error", (column, ok, bad) => {
    expect(parseAssStyle(change(column, ok)).error).toBeNull();
    const invalid = parseAssStyle(change(column, bad));
    expect(invalid).toMatchObject({ column });
    const key = "style_invalid_" + invalid.error;
    expect(translate("zh", key)).not.toBe(key);
    expect(translate("en", key)).not.toBe(key);
  });
});

describe("editing an existing ASS row", () => {
  it("reads the declared columns and pending edits, leaving other rows, extra fields and spacing untouched", () => {
    const base = createStyleDocumentPlanner(text);
    const id = base.styles[0]!.id;
    const ids = new Set([id]);
    expect(base.readProperties(id)).toEqual({ Shadow: "1", Outline: "2", Fontsize: "44" });
    const quick = base.stage({ fontSize: { enabled: true, targetSize: 48 } }, ids);
    const staged = quick.stageProperties({ Outline: " 3.5 " }, ids);
    expect(staged.readProperties(id)).toEqual({ Shadow: "1", Outline: "3.5", Fontsize: "48" });
    expect(staged.render().content).toBe(
      text.replace(" 2 , untouched, 44", " 3.5 , untouched, 48")
    );
    expect(staged.stageProperties({ Outline: "2", Fontsize: "44" }, ids).stagedRows).toEqual([]);
    expect(base.render().content).toBe(text);
  });

  it("reads all standard fields and edits one of two rows sharing a name by exact row ID", () => {
    const input = [
      "[V4+ Styles]",
      "Format: " + ASS_COLUMNS.join(","),
      sample,
      change("Fontsize", "45"),
    ].join("\n");
    const base = createStyleDocumentPlanner(input);
    const id = base.styles[1]!.id;
    expect(Object.keys(base.readProperties(id))).toEqual(ASS_PROPERTIES);
    const next = base.stageProperties({ OutlineColour: "&H00010203" }, new Set([id]));
    expect(next.render().content).toBe(
      input.slice(0, input.lastIndexOf("Style:")) +
        change("Fontsize", "45").replace("&H00404040", "&H00010203")
    );
    expect(next.stagedRows).toHaveLength(1);
  });

  it("rejects unknown rows, unavailable fields, unsafe input and legacy formats", () => {
    const base = createStyleDocumentPlanner(text);
    const ids = new Set([base.styles[0]!.id]);
    expect(() => base.readProperties("unknown")).toThrow(/Unknown/);
    expect(() => base.stageProperties({ Outline: "3" }, new Set(["unknown"]))).toThrow(
      /does not exist/
    );
    expect(() => base.stageProperties({ OutlineColour: "&H00000000" }, ids)).toThrow(
      /Missing selected column/
    );
    for (const value of ["Other,0", "Other\nStyle: Injected", "A\u202e", "", "A".repeat(129)]) {
      expect(() => base.stageProperties({ Fontname: value }, ids)).toThrow(/Invalid ASS/);
    }
    for (const changes of [{}, { Name: "Rename" }, { Outline: "-1" }, { Shadow: "1,2" }]) {
      expect(() => base.stageProperties(changes, ids)).toThrow(/Invalid ASS/);
    }
    const legacy = createStyleDocumentPlanner(text.replace("V4+ Styles", "V4 Styles"));
    const legacyId = legacy.styles[0]!.id;
    expect(() => legacy.readProperties(legacyId)).toThrow(/SSA/);
    expect(() => legacy.stageProperties({ Outline: "1" }, new Set([legacyId]))).toThrow(/SSA/);
    expect(base.render().content).toBe(text);
  });

  it("keeps nonstandard untouched values and refuses invisible controls in displayed fields", () => {
    const source = text.replace("1, Subtitles", "custom, Subtitles");
    const base = createStyleDocumentPlanner(source);
    const id = base.styles[0]!.id;
    expect(base.readProperties(id).Shadow).toBe("custom");
    expect(base.stageProperties({ Outline: "3" }, new Set([id])).render().content).toBe(
      source.replace(" 2 ,", " 3 ,")
    );
    const unsafe = createStyleDocumentPlanner(text.replace("1, Subtitles", "1\u200b, Subtitles"));
    expect(() => unsafe.readProperties(unsafe.styles[0]!.id)).toThrow(/control/);
  });
});

describe("advanced ASS projection", () => {
  it("previews just the selected properties in the destination's column order and applies only checked rows", () => {
    const planner = createStyleDocumentPlanner(text);
    const ops = apply(["Outline", "Shadow"]);
    const plan = planner.plan(ops);
    expect(plan.changedFieldCount).toBe(4);
    expect(plan.rows[0]!.fieldChanges).toEqual([
      { field: "Outline", before: "2", after: "0" },
      { field: "Shadow", before: "1", after: "0" },
    ]);
    const result = planner.apply(ops, [plan.rows[0]!.id]);
    expect(result.content).toBe(text.replace("1, Subtitles, 2 ", "0, Subtitles, 0 "));
    expect(result.changedFieldCount).toBe(2);
    expect(result.changedStyleCount).toBe(1);
    expect(planner.apply(ops, []).content).toBe(text);
  });
  it("merges properties against the original row and drops fields that were restored", () => {
    const base = createStyleDocumentPlanner(text);
    const ids = new Set([base.styles[0]!.id]);
    const first = base.stage(apply(["Shadow", "Outline"]), ids);
    const second = first.stage(apply(["Outline"], change("Outline", "5")), ids);
    const third = second.stage(apply(["Shadow"], change("Shadow", "1")), ids);
    expect(first.render().content).toBe(text.replace("1, Subtitles, 2 ", "0, Subtitles, 0 "));
    expect(second.stagedRows[0]!.fieldChanges).toEqual([
      { field: "Shadow", before: "1", after: "0" },
      { field: "Outline", before: "2", after: "5" },
    ]);
    expect(third.render().content).toBe(text.replace("1, Subtitles, 2 ", "1, Subtitles, 5 "));
    const reverted = third.stage(apply(["Outline"], change("Outline", "2")), ids);
    expect(reverted.stagedRows).toEqual([]);
    expect(reverted.render().content).toBe(text);
    expect(second.reset().render().content).toBe(text);
    expect(base.render().content).toBe(text);
  });

  it("matches a quick font filter against the applied value and preserves unrelated edits", () => {
    const source = text.replace("Extra", "Fontname");
    const base = createStyleDocumentPlanner(source);
    const ids = new Set([base.styles[0]!.id]);
    const staged = base.stage(apply(["Fontname", "Shadow"]), ids);
    const quick = {
      fontFamily: { enabled: true, sourceFamily: "Example Serif", targetFamily: "Replacement" },
    };
    expect(staged.plan(quick).rows[0]!.fontFamilyBefore).toBe("Example Serif");
    const next = staged.stage(quick, ids);
    expect(next.render().content).toBe(
      source.replace("1, Subtitles, 2 , untouched", "0, Subtitles, 2 , Replacement")
    );
    expect(next.plan(quick).changedStyleCount).toBe(0);
    expect(() => next.stage(quick, new Set(["missing"]))).toThrow(/does not exist/);
  });

  it("replaces all 22 properties, never names, references or inline overrides", () => {
    const source =
      "Style: Keep,Other,36,&H00123456,&H00123456,&H00123456,&H00123456,-1,-1,-1,-1,10,20,0,-45,3,1,2,2,100,200,300,128";
    const doc = [
      "[V4+ Styles]",
      "Format: " + ASS_COLUMNS.join(", "),
      source,
      "[Events]",
      "Dialogue: 0,0:00:00.00,0:00:01.00,Keep,{\\rKeep}Text",
    ].join("\n");
    const result = applyStyleEdit(doc, apply(ASS_PROPERTIES));
    expect(result.content).toBe(doc.replace(source, sample.replace("Body", "Keep")));
    expect(result.plan.rows[0]).toMatchObject({
      styleName: "Keep",
      fontFamilyAfter: "Example Serif",
      fontSizeAfter: "80",
    });
    expect(result.changedFieldCount).toBe(22);
    expect(applyStyleEdit(result.content, apply(ASS_PROPERTIES)).changedStyleCount).toBe(0);
  });
  it("rejects a malformed draft even for an unselected property and blocks a forged selection", () => {
    for (const fields of [[], ["Outline", "Outline"], ["Name"], ["__proto__"]]) {
      expect(() => planStyleEdit(text, apply(fields as AssProperty[]))).toThrow();
    }
    expect(() => applyStyleEdit(text, apply(["Shadow"], change("Outline", "abc")))).toThrow();
    expect(() =>
      applyStyleEdit(text, { ...apply(["Outline"]), fontSize: { enabled: true, targetSize: 12 } })
    ).toThrow();
  });
  it("does not silently skip unsupported fields or reinterpret legacy SSA", () => {
    expect(() => planStyleEdit(text, apply(ASS_PROPERTIES))).toThrow(/Fontname/);
    const legacy = text.replace("V4+", "V4");
    expect(() => planStyleEdit(legacy, apply(["Outline"]))).toThrow(/V4\+/);
    expect(
      applyStyleEdit(legacy, { fontSize: { enabled: true, targetSize: 21 } }).changedFieldCount
    ).toBe(2);
  });
  it("keeps unsafe existing fields out of the preview and leaves unrelated fields alone", () => {
    const bad = text.replace("1, Subtitles", "1\u202e, Subtitles");
    expect(() => planStyleEdit(bad, apply(["Shadow"]))).toThrow();
    expect(applyStyleEdit(bad, apply(["Outline"])).content).toContain("1\u202e, Subtitles");
  });
});
