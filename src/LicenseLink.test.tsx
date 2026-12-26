import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import LicenseLink from "./LicenseLink";
import { I18nContext } from "./i18n/useI18n";
import { openLicenseDocument } from "./lib/tauri-api";

vi.mock("./lib/tauri-api", () => ({ openLicenseDocument: vi.fn() }));

describe("license link", () => {
  it.each([
    ["en", "Licenses"],
    ["zh", "许可证"],
  ] as const)("offers search instructions in %s without opening the document", (lang, label) => {
    const html = renderToStaticMarkup(
      <I18nContext.Provider value={{ lang, setLang: vi.fn() }}>
        <LicenseLink disabled={false} />
      </I18nContext.Provider>
    );
    expect(html).toContain('role="link"');
    expect(html).toContain(label);
    expect(html).toContain("Ctrl+F");
    expect(html).not.toContain("disabled");
    expect(openLicenseDocument).not.toHaveBeenCalled();
  });

  it("disables the link while the cache review dialog is open", () => {
    expect(renderToStaticMarkup(<LicenseLink disabled />)).toContain("disabled");
  });
});
