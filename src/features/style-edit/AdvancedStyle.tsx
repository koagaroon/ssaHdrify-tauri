import { useState } from "react";
import { useI18n } from "../../i18n/useI18n";
import {
  ASS_PROPERTIES,
  EXAMPLE_STYLE,
  MAX_STYLE_LINE,
  type Appearance,
  type parseAssStyle,
} from "./ass-style";
import {
  changeStylePreset,
  loadStylePresets,
  PRESET_LIMIT,
  type PresetAction,
} from "./style-presets";
import type { StyleFieldChange } from "./style-editor";

interface AdvancedStyleProps {
  appearance: Appearance;
  parsed: ReturnType<typeof parseAssStyle>;
  onChange: (appearance: Appearance) => void;
  disabled: boolean;
}

function StylePresets({ appearance, parsed, onChange, disabled }: AdvancedStyleProps) {
  const { t } = useI18n();
  const [library, setLibrary] = useState(loadStylePresets);
  const [selected, setSelected] = useState("");
  const [action, setAction] = useState<PresetAction | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const valid = parsed.error === null && appearance.fields.length > 0;
  const preset = library.presets.find((p) => p.name === selected);
  const changed =
    preset &&
    (preset.line !== appearance.line ||
      preset.fields.length !== appearance.fields.length ||
      preset.fields.some((field) => !appearance.fields.includes(field)));

  function choose(value: string) {
    const next = library.presets.find((p) => p.name === value);
    if (next) onChange({ line: next.line, fields: next.fields });
    setSelected(value);
    setNotice("");
    setError(null);
  }

  function begin(next: PresetAction) {
    setAction(next);
    setNotice("");
    setError(null);
    setName(
      next === "save" && parsed.error === null
        ? parsed.name
        : next === "duplicate"
          ? t("style_preset_copy", selected)
          : selected
    );
  }

  function confirm() {
    if (!action || disabled) return;
    const result = changeStylePreset(library, action, selected, name, appearance);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setLibrary(result.library);
    setSelected(result.selected);
    setAction(null);
    setError(null);
    setNotice(action === "delete" ? "style_preset_deleted" : "style_preset_saved");
  }

  const problem = library.error ?? error;
  const saving = action === "save" || action === "update";
  return (
    <div className="style-presets">
      <div className="style-tools">
        <label htmlFor="style-library">{t("style_presets")}</label>
        <select
          className="style-text-input"
          id="style-library"
          disabled={disabled || !!action || !library.presets.length}
          value={selected}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{t("style_preset_choose")}</option>
          {library.presets.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        {!action && (
          <>
            <button
              type="button"
              className="style-preview-action"
              disabled={disabled || !valid || !!library.error}
              onClick={() => begin("save")}
            >
              {t("style_preset_save")}
            </button>
            {preset && (
              <>
                <button
                  type="button"
                  className="style-preview-action"
                  disabled={disabled || !valid || !changed}
                  onClick={() => begin("update")}
                >
                  {t("style_preset_update")}
                </button>
                {(["rename", "duplicate", "delete"] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    className="style-preview-action"
                    disabled={disabled}
                    onClick={() => begin(op)}
                  >
                    {t("style_preset_" + op)}
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </div>
      {action && (
        <div
          className="style-tools style-preset-confirm"
          role="group"
          aria-label={t("style_preset_" + action)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setAction(null);
              setError(null);
            }
          }}
        >
          {action === "delete" || action === "update" ? (
            <span>{t("style_preset_confirm_" + action, selected)}</span>
          ) : (
            <>
              <label htmlFor="style-preset-name">{t("style_preset_name")}</label>
              <input
                className="style-text-input"
                id="style-preset-name"
                value={name}
                disabled={disabled}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                maxLength={513}
              />
            </>
          )}
          <button
            type="button"
            className="style-preview-action"
            onClick={() => {
              setAction(null);
              setError(null);
            }}
          >
            {t("btn_cancel")}
          </button>
          <button
            type="button"
            className="style-preview-action"
            disabled={disabled || (saving && !valid)}
            onClick={confirm}
          >
            {t("style_preset_" + action)}
          </button>
        </div>
      )}
      {problem && (
        <div className="style-tools">
          <span role="alert" className="style-field-error">
            {t("style_library_" + problem, PRESET_LIMIT)}
          </span>
          {["storage", "stale", "corrupt"].includes(problem) && (
            <button
              type="button"
              className="style-preview-action"
              disabled={disabled}
              onClick={() => {
                setLibrary(loadStylePresets());
                setSelected("");
                setAction(null);
                setError(null);
              }}
            >
              {t("style_preset_reload")}
            </button>
          )}
        </div>
      )}
      {(changed || notice) && (
        <span className="style-edit-note" role="status">
          {t(changed ? "style_preset_unsaved" : notice, selected)}
        </span>
      )}
    </div>
  );
}

export function AdvancedStyle(props: AdvancedStyleProps) {
  const { t } = useI18n();
  const { appearance, parsed, onChange, disabled } = props;
  const { line, fields } = appearance;
  const parts = "values" in parsed ? line.replace(/\r?\n$/, "").split(",") : null;
  const errorField = "column" in parsed ? parsed.column : null;
  const problem =
    parsed.error === null
      ? fields.length === 0
        ? t("style_choose_fields")
        : null
      : line === ""
        ? null
        : t(
            "style_invalid_" + parsed.error,
            errorField
              ? t("style_field_" + errorField)
              : parsed.error === "count"
                ? parsed.count
                : MAX_STYLE_LINE
          );
  return (
    <div className="advanced-style">
      <StylePresets {...props} />
      <div className="style-tools">
        <label htmlFor="style-line">{t("style_line")}</label>
        {line === "" && (
          <button
            className="style-preview-action"
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...appearance, line: EXAMPLE_STYLE })}
          >
            {t("style_example")}
          </button>
        )}
      </div>
      <textarea
        className="style-text-input"
        id="style-line"
        rows={3}
        spellCheck={false}
        value={line}
        maxLength={MAX_STYLE_LINE + 1}
        disabled={disabled}
        placeholder="Style: Default,Arial,48,&H00FFFFFF,…"
        aria-invalid={!!line && parsed.error !== null}
        aria-describedby={problem ? "style-line-problem" : "style-line-help"}
        onChange={(e) => onChange({ ...appearance, line: e.target.value })}
      />
      <div className="style-edit-note" id="style-line-help">
        {t("style_line_help")}
      </div>
      {problem && (
        <div id="style-line-problem" role="alert" className="style-field-error">
          {problem}
        </div>
      )}
      {parts && (
        <>
          <div className="style-tools">
            <strong>{t("style_property_count", fields.length, ASS_PROPERTIES.length)}</strong>
            <button
              type="button"
              className="style-preview-action"
              disabled={disabled || fields.length === ASS_PROPERTIES.length}
              onClick={() => onChange({ ...appearance, fields: ASS_PROPERTIES })}
            >
              {t("style_apply_all")}
            </button>
            <button
              type="button"
              className="style-preview-action"
              disabled={disabled || fields.length === 0}
              onClick={() => onChange({ ...appearance, fields: [] })}
            >
              {t("style_clear_fields")}
            </button>
          </div>
          <div className="style-property-grid">
            {ASS_PROPERTIES.map((field, index) => {
              const active = fields.includes(field);
              const label = t("style_field_" + field);
              return (
                <div className="style-property" key={field} data-active={active}>
                  <label title={field}>
                    <input
                      type="checkbox"
                      checked={active}
                      disabled={disabled}
                      onChange={() =>
                        onChange({
                          ...appearance,
                          fields: active ? fields.filter((f) => f !== field) : [...fields, field],
                        })
                      }
                    />
                    {label}
                  </label>
                  <input
                    type="text"
                    spellCheck={false}
                    className="style-text-input"
                    aria-label={t("style_property_value", label)}
                    aria-invalid={errorField === field}
                    maxLength={MAX_STYLE_LINE + 1}
                    disabled={disabled}
                    value={parts[index + 1]!}
                    onChange={(event) => {
                      const edited = parts.with(index + 1, event.target.value);
                      onChange({ ...appearance, line: edited.join(",") });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function PropertyPreview({ changes }: { changes: StyleFieldChange[] }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  if (!changes.length) return <span>—</span>;
  return (
    <span className="style-differences">
      {(expanded ? changes : changes.slice(0, 1)).map(({ field, before, after }) => (
        <span key={field}>
          <strong>{t("style_field_" + field)}</strong> <bdi>{before || t("style_blank")}</bdi>
          {" → "}
          <bdi>{after}</bdi>
        </span>
      ))}
      {changes.length > 1 && (
        <button
          type="button"
          aria-expanded={expanded}
          className="style-preview-action"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t("style_show_less") : t("style_more_changes", changes.length - 1)}
        </button>
      )}
    </span>
  );
}
