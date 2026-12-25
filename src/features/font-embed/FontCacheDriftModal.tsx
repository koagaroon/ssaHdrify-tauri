import { useCallback, useId, useRef, useState } from "react";
import {
  updateFontCache,
  type FontCacheIssue,
  type FontCacheResult,
} from "../../lib/font-cache-ui-state";
import { sanitizeError, sanitizeForDialog } from "../../lib/dedup-helpers";
import { useModalFocusTrap } from "../../lib/useModalFocusTrap";
import { useI18n } from "../../i18n/useI18n";

interface Props {
  issue: FontCacheIssue;
  onClose: () => void;
  onComplete: (outcome: FontCacheResult) => void;
}

export default function FontCacheDriftModal({ issue, onClose, onComplete }: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const [working, setWorking] = useState<"clear" | "rescan" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Lock immediately, before React disables the buttons on the next render.
  const busyRef = useRef(false);
  const requestClose = useCallback(() => {
    if (!busyRef.current) onClose();
  }, [onClose]);

  useModalFocusTrap({
    open: true,
    dialogRef,
    initialFocusRef: closeButtonRef,
    onEscape: requestClose,
  });

  async function run(action: "clear" | "rescan") {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    setWorking(action);
    let outcome: FontCacheResult;
    try {
      outcome = await updateFontCache(action);
    } catch (e) {
      setError(sanitizeError(e));
      busyRef.current = false;
      setWorking(null);
      return;
    }
    onComplete(outcome);
  }

  const schemaMismatch = issue.kind === "incompatible";
  const drift = issue.kind === "changed" ? issue.drift : null;
  const modifiedCount = drift?.modified.length ?? 0;
  const removedCount = drift?.removed.length ?? 0;
  const totalChanged = modifiedCount + removedCount;
  const closeLabel =
    working === "rescan"
      ? t("font_cache_close_busy_rescan")
      : working === "clear"
        ? t("font_cache_close_busy_clear")
        : t(schemaMismatch ? "btn_cancel" : "font_cache_drift_btn_use_as_is");

  return (
    <div
      className="modal-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        {/* ── Header ── */}
        <div className="modal-head">
          <div className="modal-head-text">
            <div id={titleId} className="modal-title">
              {schemaMismatch
                ? t("font_cache_rebuild_required_title")
                : t("font_cache_drift_title")}
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={requestClose}
            disabled={working !== null}
            className="modal-close"
            title={closeLabel}
            aria-label={closeLabel}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ── Body ── */}
        <div className="modal-body">
          {schemaMismatch ? (
            <p className="text-sm" style={{ color: "var(--text-primary)" }}>
              {t("font_cache_rebuild_required_body")}
            </p>
          ) : (
            <>
              <p className="text-sm" style={{ color: "var(--text-primary)" }}>
                {t("font_cache_drift_summary", totalChanged, modifiedCount, removedCount)}
              </p>

              {modifiedCount > 0 && (
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  <div style={{ marginTop: "0.5rem", marginBottom: "0.25rem" }}>
                    {t("font_cache_drift_modified_label")}
                  </div>
                  <ul style={{ paddingLeft: "1rem", listStyle: "disc" }}>
                    {/* sanitizeForDialog scrubs U+202A-E / U+2066-9 / U+200E-F
                        BiDi-override + zero-width controls before render —
                        same Trojan-Source class as FontSourceModal, parallel
                        pin for the drift modal. Folder paths come from
                        the persistent gui_font_cache
                        which stores user-picked paths verbatim, so a fan-sub
                        pack folder with a BiDi name reaches React intact.
                        React doesn't render HTML but it DOES render BiDi
                        controls and they visually reverse the path. */}
                    {/* Key by index, not the sanitized path: two paths that
                        differ only in stripped BiDi / zero-width chars sanitize
                        to the same string and would collide as a React key
                        (duplicate-key warning + one row dropped). The slice is
                        a static display list that never reorders, so the index
                        is a stable, collision-free key. */}
                    {drift!.modified.slice(0, 8).map((source, i) => {
                      const safe = sanitizeForDialog(source.sourceRoot);
                      const scope = t(
                        source.scope === "recursive"
                          ? "font_cache_source_scope_recursive"
                          : "font_cache_source_scope_shallow"
                      );
                      return (
                        <li key={i} style={{ wordBreak: "break-all" }}>
                          {safe} ({scope})
                        </li>
                      );
                    })}
                    {drift!.modified.length > 8 && <li>… +{drift!.modified.length - 8}</li>}
                  </ul>
                </div>
              )}

              {removedCount > 0 && (
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  <div style={{ marginTop: "0.5rem", marginBottom: "0.25rem" }}>
                    {t("font_cache_drift_removed_label")}
                  </div>
                  <ul style={{ paddingLeft: "1rem", listStyle: "disc" }}>
                    {/* Key by index — same sanitized-path collision reason as
                        the modified list above. */}
                    {drift!.removed.slice(0, 8).map((source, i) => {
                      const safe = sanitizeForDialog(source.sourceRoot);
                      const scope = t(
                        source.scope === "recursive"
                          ? "font_cache_source_scope_recursive"
                          : "font_cache_source_scope_shallow"
                      );
                      return (
                        <li key={i} style={{ wordBreak: "break-all" }}>
                          {safe} ({scope})
                        </li>
                      );
                    })}
                    {drift!.removed.length > 8 && <li>… +{drift!.removed.length - 8}</li>}
                  </ul>
                </div>
              )}

              <p
                className="text-xs"
                role="note"
                style={{
                  marginTop: "0.75rem",
                  color: "var(--text-secondary)",
                  fontStyle: "italic",
                }}
              >
                {t("font_cache_drift_close_hint")}
              </p>
            </>
          )}

          {working !== null && (
            <p
              className="text-xs"
              role="status"
              aria-live="polite"
              style={{ marginTop: "0.5rem", color: "var(--text-primary)" }}
            >
              {working === "rescan" ? t("font_cache_rescanning") : t("font_cache_clearing")}
            </p>
          )}

          {error !== null && (
            <p
              className="text-xs"
              role="alert"
              style={{ marginTop: "0.5rem", color: "var(--error)" }}
            >
              {error}
            </p>
          )}
        </div>

        {/* ── Actions ── */}
        <div
          className="modal-body"
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.5rem",
            paddingTop: 0,
          }}
        >
          {!schemaMismatch && (
            <button
              type="button"
              onClick={() => void run("rescan")}
              disabled={working !== null || totalChanged === 0}
              className="px-3 py-1.5 rounded text-sm"
              style={{
                background: "var(--accent)",
                color: "var(--accent-text)",
                border: "1px solid var(--accent)",
                cursor: working !== null ? "not-allowed" : "pointer",
                filter: working !== null ? "grayscale(1)" : "none",
              }}
            >
              {t("font_cache_drift_btn_rescan")}
            </button>
          )}
          <button
            type="button"
            onClick={requestClose}
            disabled={working !== null}
            className="px-3 py-1.5 rounded text-sm"
            style={{
              background: "transparent",
              color: "var(--text-primary)",
              border: "1px solid var(--border-light)",
              cursor: working !== null ? "not-allowed" : "pointer",
            }}
          >
            {t(schemaMismatch ? "btn_cancel" : "font_cache_drift_btn_use_as_is")}
          </button>
          <button
            type="button"
            onClick={() => void run("clear")}
            disabled={working !== null}
            className="px-3 py-1.5 rounded text-sm"
            style={{
              background: "var(--cancel-bg)",
              color: "var(--cancel-text)",
              border: "1px solid var(--border-light)",
              cursor: working !== null ? "not-allowed" : "pointer",
              filter: working !== null ? "grayscale(1)" : "none",
            }}
          >
            {t("font_cache_drift_btn_clear")}
          </button>
        </div>
      </div>
    </div>
  );
}
