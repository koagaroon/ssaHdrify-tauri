import { ASCII_CONTROL_CHARS, hasUnicodeControls } from "../../lib/unicode-controls";

// Pasted rows have no Format header. Only this standard V4+ order is unambiguous.
export const ASS_PROPERTIES = [
  "Fontname",
  "Fontsize",
  "PrimaryColour",
  "SecondaryColour",
  "OutlineColour",
  "BackColour",
  "Bold",
  "Italic",
  "Underline",
  "StrikeOut",
  "ScaleX",
  "ScaleY",
  "Spacing",
  "Angle",
  "BorderStyle",
  "Outline",
  "Shadow",
  "Alignment",
  "MarginL",
  "MarginR",
  "MarginV",
  "Encoding",
] as const;

export type AssProperty = (typeof ASS_PROPERTIES)[number];
export type StyleValues = Partial<Record<AssProperty, string>>;
export const ASS_COLUMNS = ["Name", ...ASS_PROPERTIES] as const;
type Column = (typeof ASS_COLUMNS)[number];
export const MAX_STYLE_LINE = 2048;
export const EXAMPLE_STYLE =
  "Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1";

export interface Appearance {
  line: string;
  fields: readonly AssProperty[];
}

export function validSelection(fields: unknown): fields is AssProperty[] {
  return (
    Array.isArray(fields) &&
    fields.length > 0 &&
    fields.length <= ASS_PROPERTIES.length &&
    fields.every((field) => ASS_PROPERTIES.includes(field)) &&
    new Set(fields).size === fields.length
  );
}

const control = new RegExp("[" + ASCII_CONTROL_CHARS + "]", "u");
export function unsafeStyleText(text: string): boolean {
  return control.test(text) || hasUnicodeControls(text) || /[\uD800-\uDFFF]/u.test(text);
}

function validateValue(column: Column, value: string) {
  if (!value || unsafeStyleText(value)) return "text";
  if (column === "Name") return Array.from(value).length <= 256 ? null : "name";
  if (column === "Fontname") return Array.from(value).length <= 128 ? null : "family";
  if (value.length > 32) return "length";
  switch (column) {
    case "PrimaryColour":
    case "SecondaryColour":
    case "OutlineColour":
    case "BackColour":
      return /^&H[0-9A-F]{8}$/i.test(value) ? null : "colour";
    case "Bold":
    case "Italic":
    case "Underline":
    case "StrikeOut":
      return /^(?:-1|0)$/.test(value) ? null : "flag";
    case "BorderStyle":
      return /^(1|3)$/.test(value) ? null : "border";
    case "Alignment":
      return /^[1-9]$/.test(value) ? null : "alignment";
    case "MarginL":
    case "MarginR":
    case "MarginV":
      return /^\d+$/.test(value) && Number(value) <= 9999 ? null : "margin";
    case "Encoding":
      return /^\d+$/.test(value) && Number(value) <= 255 ? null : "encoding";
  }
  const n = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) ? Number(value) : NaN;
  if (!Number.isFinite(n)) return "number";
  switch (column) {
    case "Fontsize":
      return n >= 1 && n <= 200 ? null : "size";
    case "ScaleX":
    case "ScaleY":
      return n > 0 && n <= 10000 ? null : "scale";
    case "Outline":
    case "Shadow":
      return n >= 0 && n <= 1000 ? null : "width";
    case "Spacing":
    case "Angle":
      return Math.abs(n) <= 10000 ? null : "signed";
  }
}

export function validateProperty(field: AssProperty, value: string) {
  if (typeof value !== "string" || value.includes(",") || unsafeStyleText(value)) return "text";
  return validateValue(field, value.trim());
}

export function parseAssStyle(line: string) {
  if (typeof line !== "string" || line.length > MAX_STYLE_LINE) return { error: "long" } as const;
  const row = line.replace(/\r?\n$/, "");
  if (!/^ *Style: */i.test(row) || /[\r\n]/.test(row)) return { error: "row" } as const;
  const raw = row.slice(row.indexOf(":") + 1).split(",");
  if (raw.length !== ASS_COLUMNS.length) return { error: "count", count: raw.length } as const;
  const values = raw.map((s) => s.trim());
  for (const [i, column] of ASS_COLUMNS.entries()) {
    const error = unsafeStyleText(raw[i]!) ? "text" : validateValue(column, values[i]!);
    if (error) return { error, column, values } as const;
  }
  return { error: null, name: values[0]!, values } as const;
}
