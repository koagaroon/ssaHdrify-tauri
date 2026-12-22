import { sanitizeForDialog } from "./dedup-helpers";

/** Include the first non-ASCII text even after a long ASCII script header. */
export function decodedTextSample(text: string): string {
  const first = text.search(/[\u0080-\u{10ffff}]/u);
  const start = Math.max(0, first - 100);
  const sample = text.slice(start, start + 640).replace(/[\ud800-\udbff]$/u, "");
  const visible = sample
    .split(/\r\n|\n|\r/)
    .map(sanitizeForDialog)
    .join("\n")
    .trim();
  return (start ? "… " : "") + visible + (start + sample.length < text.length ? " …" : "");
}
