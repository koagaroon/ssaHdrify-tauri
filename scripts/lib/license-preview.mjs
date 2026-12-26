import { readFileSync } from "node:fs";

const assets = new URL("../../src/assets/licenses/", import.meta.url);

/**
 * Vite dev requests bypass the native resource handler in license_document.rs.
 * @param {string} notices
 */
export function renderLicensePreview(notices) {
  const template = readFileSync(new URL("document.html", assets), "utf8");
  const intro = readFileSync(new URL("document-intro.txt", assets), "utf8");
  const lines = (intro + "\n" + notices)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .split(/(?<=\n)/u);
  /** @type {string[]} */
  const blocks = [];
  for (let i = 0; i < lines.length; i += 64) {
    blocks.push("<div>" + lines.slice(i, i + 64).join("") + "</div>");
  }
  return template.replace("<!--notices-->", () => blocks.join(""));
}
