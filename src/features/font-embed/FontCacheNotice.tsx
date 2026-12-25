import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/useI18n";
import { sanitizeForDialog } from "../../lib/dedup-helpers";
import {
  checkFontCache,
  type FontCacheResult,
  type FontCacheState,
} from "../../lib/font-cache-ui-state";
import { openFontCache } from "../../lib/tauri-api";
import FontCacheDriftModal from "./FontCacheDriftModal";

interface Props {
  active: boolean;
  open: boolean;
  disabled: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => Promise<void>;
}

export default function FontCacheNotice({
  active,
  open,
  disabled,
  onOpenChange,
  onChanged,
}: Props) {
  const { t } = useI18n();
  const [state, setState] = useState<FontCacheState | null>(null);
  const probe = useRef<Promise<FontCacheState> | null>(null);

  useEffect(() => {
    if (!active || state !== null) return;
    let cancelled = false;
    // Tab switches and StrictMode retries share one directory check.
    probe.current ??= checkFontCache();
    void probe.current.then((result) => {
      if (!cancelled) setState(result);
    });
    return () => {
      cancelled = true;
    };
  }, [active, state]);

  function finish(outcome: FontCacheResult) {
    onOpenChange(false);
    // The operation already succeeded. A status read must never reopen the old warning.
    setState({ kind: "complete", outcome, available: true });
    void onChanged();
    void openFontCache().then(
      (status) => {
        if (!status.available) setState({ kind: "complete", outcome, available: false });
      },
      () => setState({ kind: "complete", outcome, available: false })
    );
  }

  if (!state || state.kind === "ready") return null;
  if (state.kind === "unavailable" || state.kind === "checkFailed") {
    return (
      <p className="text-sm" role="status">
        {t(
          state.kind === "unavailable" ? "font_cache_unavailable_banner" : "font_cache_check_failed"
        )}
      </p>
    );
  }
  if (state.kind === "complete") {
    const result = state.outcome.kind === "rescanned" ? state.outcome.result : null;
    const skippedFolders = result?.skipped ?? [];
    return (
      <div className="font-cache-notice" role="status">
        <div>
          <p>
            {result
              ? t("font_cache_rescan_done", result.modifiedRescanned, result.removedEvicted)
              : t("font_cache_cleared")}
          </p>
          {!state.available && <p>{t("font_cache_unavailable_banner")}</p>}
          {skippedFolders.length > 0 && (
            <>
              <p>{t("font_cache_rescan_skipped_label", skippedFolders.length)}</p>
              <ul className="list-disc pl-4">
                {skippedFolders.slice(0, 8).map((sk, i) => (
                  <li key={i}>
                    {sanitizeForDialog(sk.folder)} (
                    {t(
                      sk.scope === "recursive"
                        ? "font_cache_source_scope_recursive"
                        : "font_cache_source_scope_shallow"
                    )}
                    ){" — "}
                    {sanitizeForDialog(sk.reason)}
                  </li>
                ))}
                {skippedFolders.length > 8 && <li>… +{skippedFolders.length - 8}</li>}
              </ul>
            </>
          )}
        </div>
        {state.available && (
          <button type="button" onClick={() => setState({ kind: "ready" })}>
            {t("btn_dismiss")}
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="font-cache-notice">
        <p role="status">
          {state.kind === "incompatible"
            ? t("font_cache_incompatible_hint")
            : t(
                "font_cache_drift_summary",
                state.drift.modified.length + state.drift.removed.length,
                state.drift.modified.length,
                state.drift.removed.length
              )}
        </p>
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={disabled}
          onClick={() => onOpenChange(true)}
        >
          {t("font_cache_review")}
        </button>
      </div>
      {open && (
        <FontCacheDriftModal
          issue={state}
          onClose={() => onOpenChange(false)}
          onComplete={finish}
        />
      )}
    </>
  );
}
