import { useState } from "react";
import { useI18n } from "./i18n/useI18n";
import { openLicenseDocument } from "./lib/tauri-api";

export default function LicenseLink({ disabled }: { disabled: boolean }) {
  const { t, lang } = useI18n();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  async function open() {
    setOpening(true);
    setFailed(false);
    try {
      await openLicenseDocument(lang === "zh");
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      {failed && <span role="alert">{t("licenses_failed")}</span>}
      <button
        type="button"
        role="link"
        className="footer-license-link"
        title={t("licenses_hint")}
        aria-description={t("licenses_hint")}
        disabled={disabled || opening}
        onClick={() => void open()}
      >
        {t("licenses_open")}
      </button>
    </>
  );
}
