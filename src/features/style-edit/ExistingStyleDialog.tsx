import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/useI18n";
import { sanitizeError } from "../../lib/dedup-helpers";
import { ASS_PROPERTIES, validateProperty, type AssProperty, type StyleValues } from "./ass-style";

export interface ExistingStyle {
  name: string;
  initialKey: string;
  sources: readonly {
    key: string;
    fileName: string;
    path: string;
    line: number;
    read: () => StyleValues;
  }[];
}

interface Props {
  style: ExistingStyle;
  onApply: (changes: StyleValues, sourceKey: string, allMatching: boolean) => string | null;
  onCancel: () => void;
}

export function ExistingStyleDialog({ style, onApply, onCancel }: Props) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      style.sources.findIndex(({ key }) => key === style.initialKey)
    )
  );
  const [draft, setDraft] = useState<StyleValues>({});
  const [allMatching, setAllMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const source = style.sources[index]!;
  const original = useMemo(() => {
    try {
      return { values: source.read(), error: null };
    } catch (reason) {
      return { values: {} as StyleValues, error: sanitizeError(reason) };
    }
  }, [source]);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const fields = ASS_PROPERTIES.filter((field) => original.values[field] !== undefined);
  const changes: StyleValues = {};
  const problems = new Map<AssProperty, string>();
  for (const field of fields) {
    const value = draft[field];
    if (value === undefined || value === original.values[field]) continue;
    const problem = validateProperty(field, value);
    if (problem) problems.set(field, t("style_invalid_" + problem, t("style_field_" + field)));
    if (problem || value.trim() !== original.values[field]) changes[field] = value;
  }
  const changed = Object.keys(changes).length;
  const count = allMatching ? style.sources.length : 1;
  const issue =
    original.error ??
    (fields.length ? (problems.values().next().value ?? error) : t("style_no_editable_styles"));
  function update(field: AssProperty, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setError(null);
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal style-existing-dialog"
      aria-labelledby="existing-title"
      aria-describedby="existing-help"
      onCancel={onCancel}
    >
      <div className="modal-head">
        <div className="modal-head-text">
          <h2 className="modal-title" id="existing-title">
            {t("style_edit_existing")} · <bdi>{style.name}</bdi>
          </h2>
          <p id="existing-help" className="modal-sub">
            {t("style_existing_help")}
          </p>
        </div>
      </div>
      <div className="modal-body">
        <div className="style-existing-source">
          <label htmlFor="existing-source">{t("style_existing_source")}</label>
          <select
            id="existing-source"
            className="style-text-input"
            value={index}
            title={source.path}
            disabled={style.sources.length === 1 || changed > 0}
            onChange={(event) => {
              setIndex(event.target.selectedIndex);
              setDraft({});
              setError(null);
            }}
          >
            {style.sources.map((row, i) => (
              <option key={row.key} value={i} title={row.path}>
                {t("style_existing_line", row.fileName, row.line, i + 1)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="style-preview-action"
            disabled={!changed}
            onClick={() => {
              setDraft({});
              setError(null);
            }}
          >
            {t("style_existing_reset")}
          </button>
        </div>
        <div className="style-property-grid">
          {fields.map((field) => {
            const label = t("style_field_" + field);
            const before = original.values[field]!;
            const value = draft[field] ?? before;
            const active = changes[field] !== undefined;
            const color = field.endsWith("Colour") && /^&H[0-9a-f]{8}$/i.test(value);
            return (
              <div key={field} className="style-property" data-active={active}>
                <label htmlFor={"existing-" + field} title={field}>
                  {label}
                  {active && <strong>{t("style_existing_changed")}</strong>}
                </label>
                <div className="style-existing-input">
                  {color && (
                    <input
                      type="color"
                      aria-label={t("style_existing_pick", label)}
                      value={value.replace(/^&H..(..)(..)(..)$/i, "#$3$2$1")}
                      onChange={(event) => {
                        // The picker edits RGB. Keep the ASS alpha byte and store blue first.
                        const bgr = event.target.value
                          .replace(/^#(..)(..)(..)$/, "$3$2$1")
                          .toUpperCase();
                        update(field, value.slice(0, 4) + bgr);
                      }}
                    />
                  )}
                  <input
                    id={"existing-" + field}
                    className="style-text-input"
                    value={value}
                    spellCheck={false}
                    maxLength={257}
                    aria-invalid={problems.has(field)}
                    title={before}
                    onChange={(event) => update(field, event.target.value)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="style-existing-footer">
        {issue && (
          <p className="style-field-error" role="alert">
            {issue}
          </p>
        )}
        {style.sources.length > 1 && (
          <label>
            <input
              type="checkbox"
              checked={allMatching}
              onChange={(event) => {
                setAllMatching(event.target.checked);
                setError(null);
              }}
            />
            {t("style_existing_all", style.sources.length)}
          </label>
        )}
        <div className="style-existing-actions">
          <span role="status">{t("style_existing_count", changed, count)}</span>
          <button type="button" className="style-preview-action" onClick={onCancel}>
            {t("btn_cancel")}
          </button>
          <button
            type="button"
            className="style-preview-action"
            disabled={!changed || problems.size > 0}
            onClick={() => setError(onApply(changes, source.key, allMatching))}
          >
            {t("style_apply", count)}
          </button>
        </div>
      </div>
    </dialog>
  );
}
