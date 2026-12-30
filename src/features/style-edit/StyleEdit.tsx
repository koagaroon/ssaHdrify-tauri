import { useCallback, useMemo } from "react";
import "./style-workflow.css";

import { SubtitleEncodingControls } from "../../lib/SubtitleEncodingControls";
import { DropErrorBanner } from "../../lib/DropErrorBanner";
import { LogPanel } from "../../lib/LogPanel";
import NumberInput from "../../lib/NumberInput";
import { PreviewTable, type PreviewTableColumn } from "../../lib/PreviewTable";
import { renderSubtitleFileStrip } from "../../lib/subtitle-file-strip";
import { STYLE_EDIT_MAX_FONT_SIZE, STYLE_EDIT_MIN_FONT_SIZE } from "./style-ui-state";
import { AdvancedStyle, PropertyPreview } from "./AdvancedStyle";
import { ExistingStyleDialog } from "./ExistingStyleDialog";
import {
  familyErrorKey,
  safeFileName,
  useStyleEditController,
  type StylePreviewRow,
} from "./useStyleEditController";

function valueChange(before: string | null, after: string | null, changes: boolean) {
  const visibleBefore = before || "—";
  const visibleAfter = after || "—";
  if (!changes) return <span title={visibleBefore}>{visibleBefore}</span>;
  return (
    <span className="style-preview-value" title={`${visibleBefore} → ${visibleAfter}`}>
      <span className="style-preview-before">{visibleBefore}</span>
      <span className="style-preview-arrow" aria-hidden="true">
        →
      </span>
      <span className="style-preview-after">{visibleAfter}</span>
    </span>
  );
}

export default function StyleEdit() {
  const {
    t,
    inputEncoding,
    handleInputEncodingChange,
    utf8Output,
    handleUtf8OutputChange,
    filePaths,
    fileNames,
    fileCount,
    fontFamilyEnabled,
    setFontFamilyEnabled,
    targetFontFamily,
    setTargetFontFamily,
    sourceFilterEnabled,
    setSourceFilterEnabled,
    sourceFontFamily,
    setSourceFontFamily,
    fontSizeEnabled,
    setFontSizeEnabled,
    targetFontSize,
    setTargetFontSize,
    advanced,
    setAdvanced,
    appearance,
    setAppearance,
    parsedStyle,
    validation,
    preview,
    groups,
    selectGroup,
    editing,
    editStyle,
    closeEditor,
    applyExisting,
    excludedRows,
    staged,
    stagedCount,
    stagedFiles,
    locked,
    replaceSource,
    setReplaceSource,
    backupEnabled,
    changeBackupPreference,
    handleApply,
    applyDisabled,
    handleUndo,
    undoDisabled,
    handleDiscard,
    selectedRows,
    toggleRowSelection,
    selectAllRows,
    clearRowSelection,
    effectiveSelectedCount,
    previewEmptyMessage,
    analyzing,
    writing,
    writeDisabled,
    unapplied,
    dropActive,
    dropError,
    setDropError,
    showFileList,
    setShowFileList,
    dropZoneRef,
    fileContainerRef,
    handlePickFiles,
    handleClearFiles,
    handleWrite,
    requestCancel,
    logs,
    clearLogs,
    logScrollRef,
  } = useStyleEditController();

  const styleCell = useCallback(
    (row: StylePreviewRow) =>
      row.section === "ass-v4-plus" ? (
        <button
          type="button"
          className="style-edit-name"
          title={row.styleName}
          aria-label={t("style_edit_row", row.styleName, row.fileName, row.lineNumber)}
          onClick={() => editStyle(row.styleName, row.key)}
          disabled={analyzing || writing}
        >
          <bdi>{row.styleName}</bdi>
        </button>
      ) : (
        <bdi title={row.styleName}>{row.styleName}</bdi>
      ),
    [analyzing, writing, editStyle, t]
  );

  const previewColumns = useMemo<PreviewTableColumn<StylePreviewRow>[]>(
    () => [
      {
        key: "select",
        header: "",
        width: "28px",
        render: (row) => (
          <input
            type="checkbox"
            checked={selectedRows.has(row.key)}
            disabled={!row.willChange || analyzing || writing}
            aria-label={t("style_row_select_aria", row.styleName, row.fileName)}
            onChange={() => toggleRowSelection(row.key)}
          />
        ),
      },
      {
        key: "file",
        header: t("style_col_file"),
        width: "minmax(100px, 0.9fr)",
        render: (row) => <span title={row.fileName}>{row.fileName}</span>,
      },
      {
        key: "style",
        header: t("style_col_style"),
        width: "minmax(80px, 0.7fr)",
        render: styleCell,
      },
      ...(advanced
        ? [
            {
              key: "properties",
              header: t("style_field_changes"),
              width: "minmax(170px, 1.9fr)",
              render: (row: StylePreviewRow) => <PropertyPreview changes={row.fieldChanges} />,
            },
          ]
        : [
            {
              key: "font",
              header: t("style_col_font_family"),
              width: "minmax(130px, 1.2fr)",
              render: (row: StylePreviewRow) =>
                valueChange(
                  row.fontFamilyBefore,
                  row.fontFamilyAfter,
                  row.changes.includes("fontFamily")
                ),
            },
            {
              key: "size",
              header: t("style_col_font_size"),
              width: "minmax(70px, 0.6fr)",
              render: (row: StylePreviewRow) =>
                valueChange(
                  row.fontSizeBefore,
                  row.fontSizeAfter,
                  row.changes.includes("fontSize")
                ),
            },
          ]),
      {
        key: "result",
        header: t("style_col_result"),
        width: "90px",
        render: (row) => (
          <span
            className={
              selectedRows.has(row.key)
                ? "style-preview-result-change"
                : "style-preview-result-noop"
            }
          >
            {t(
              !row.willChange
                ? "style_row_no_change"
                : selectedRows.has(row.key)
                  ? "style_row_will_change"
                  : "style_row_skipped"
            )}
          </span>
        ),
      },
    ],
    [advanced, selectedRows, analyzing, writing, toggleRowSelection, styleCell, t]
  );

  const stagedColumns: PreviewTableColumn<StylePreviewRow>[] = [
    {
      key: "file",
      header: t("style_col_file"),
      width: "minmax(64px, 1fr)",
      render: (row) => <bdi title={row.filePath}>{row.fileName}</bdi>,
    },
    {
      key: "style",
      header: t("style_col_style"),
      width: "minmax(56px, 0.8fr)",
      render: styleCell,
    },
    {
      key: "changes",
      header: t("style_field_changes"),
      width: "minmax(116px, 2fr)",
      render: (row) => <PropertyPreview changes={row.fieldChanges} />,
    },
  ];

  return (
    <div className="style-workflow space-y-4">
      {editing && (
        <ExistingStyleDialog style={editing} onApply={applyExisting} onCancel={closeEditor} />
      )}
      {renderSubtitleFileStrip({
        dropZoneRef,
        fileContainerRef,
        dropActive,
        filePaths,
        fileNames,
        showFileList,
        onToggleFileList: () => setShowFileList((open) => !open),
        emptyLabel: t("file_empty"),
        selectedTitle: t("files_selected_title", fileCount),
        clearTitle: t("btn_clear_file"),
        selectLabel: analyzing ? t("btn_analyzing") : t("btn_select_files"),
        clearDisabled: analyzing || writing || locked,
        selectDisabled: analyzing || writing || locked,
        onClearFiles: handleClearFiles,
        onSelectFiles: handlePickFiles,
      })}

      <DropErrorBanner message={dropError} onDismiss={() => setDropError(null)} />

      <SubtitleEncodingControls
        filePaths={filePaths}
        value={inputEncoding}
        onChange={handleInputEncodingChange}
        disabled={analyzing || writing}
        inputLocked={locked}
        utf8Output={utf8Output}
        onUtf8OutputChange={handleUtf8OutputChange}
      />
      {fileCount === 0 && !dropError && (
        <p className="text-xs ml-1" style={{ color: "var(--text-muted)" }}>
          {t("style_drop_hint")}
        </p>
      )}

      <section className="style-operations-panel" aria-labelledby="style-operations-heading">
        <div className="style-operations-heading">
          <strong id="style-operations-heading">{t("style_operations_title")}</strong>
          <div role="group" aria-labelledby="style-operations-heading" className="style-mode">
            <button
              type="button"
              className="style-preview-action"
              aria-pressed={!advanced}
              disabled={analyzing || writing}
              onClick={() => setAdvanced(false)}
            >
              {t("style_quick")}
            </button>
            <button
              type="button"
              className="style-preview-action"
              aria-pressed={advanced}
              disabled={analyzing || writing}
              onClick={() => setAdvanced(true)}
            >
              {t("style_advanced")}
            </button>
          </div>
          <span>{t(advanced ? "style_advanced_hint" : "style_operations_hint")}</span>
        </div>
        {advanced ? (
          <AdvancedStyle
            appearance={appearance}
            parsed={parsedStyle}
            onChange={setAppearance}
            disabled={analyzing || writing}
          />
        ) : (
          <div className="style-operation-grid">
            <div className="style-operation" data-enabled={fontFamilyEnabled}>
              <label className="style-operation-toggle">
                <input
                  type="checkbox"
                  checked={fontFamilyEnabled}
                  disabled={analyzing || writing}
                  onChange={(event) => setFontFamilyEnabled(event.target.checked)}
                />
                {t("style_change_font_family")}
              </label>
              <div className="style-operation-fields">
                <label className="style-field-label" htmlFor="style-target-family">
                  {t("style_target_font_family")}
                </label>
                <input
                  id="style-target-family"
                  className="style-text-input"
                  type="text"
                  value={targetFontFamily}
                  maxLength={128}
                  disabled={!fontFamilyEnabled || analyzing || writing}
                  aria-invalid={!!validation.targetFontError || undefined}
                  aria-describedby={
                    validation.targetFontError ? "style-target-family-error" : undefined
                  }
                  placeholder={t("style_target_font_placeholder")}
                  onChange={(event) => setTargetFontFamily(event.target.value)}
                />
                {validation.targetFontError && (
                  <span id="style-target-family-error" className="style-field-error" role="alert">
                    {t(familyErrorKey(validation.targetFontError))}
                  </span>
                )}
                <label className="style-source-filter-toggle">
                  <input
                    type="checkbox"
                    checked={sourceFilterEnabled}
                    disabled={!fontFamilyEnabled || analyzing || writing}
                    onChange={(event) => setSourceFilterEnabled(event.target.checked)}
                  />
                  {t("style_filter_source_family")}
                </label>
                {sourceFilterEnabled && (
                  <>
                    <label className="style-field-label" htmlFor="style-source-family">
                      {t("style_source_font_family")}
                    </label>
                    <input
                      id="style-source-family"
                      className="style-text-input"
                      type="text"
                      value={sourceFontFamily}
                      maxLength={128}
                      disabled={!fontFamilyEnabled || analyzing || writing}
                      aria-invalid={!!validation.sourceFontError || undefined}
                      aria-describedby={
                        validation.sourceFontError ? "style-source-family-error" : undefined
                      }
                      placeholder={t("style_source_font_placeholder")}
                      onChange={(event) => setSourceFontFamily(event.target.value)}
                    />
                    {validation.sourceFontError && (
                      <span
                        id="style-source-family-error"
                        className="style-field-error"
                        role="alert"
                      >
                        {t(familyErrorKey(validation.sourceFontError))}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="style-operation" data-enabled={fontSizeEnabled}>
              <label className="style-operation-toggle">
                <input
                  type="checkbox"
                  checked={fontSizeEnabled}
                  disabled={analyzing || writing}
                  onChange={(event) => setFontSizeEnabled(event.target.checked)}
                />
                {t("style_change_font_size")}
              </label>
              <div className="style-operation-fields">
                <label className="style-field-label" htmlFor="style-target-size">
                  {t("style_target_font_size")} · {t("style_font_size_range")}
                </label>
                <NumberInput
                  id="style-target-size"
                  value={targetFontSize}
                  onChange={setTargetFontSize}
                  min={STYLE_EDIT_MIN_FONT_SIZE}
                  max={STYLE_EDIT_MAX_FONT_SIZE}
                  step="0.5"
                  disabled={!fontSizeEnabled || analyzing || writing}
                  invalid={validation.fontSizeInvalid}
                  ariaDescribedBy={
                    validation.fontSizeInvalid ? "style-target-size-error" : undefined
                  }
                />
                {validation.fontSizeInvalid && (
                  <span id="style-target-size-error" className="style-field-error" role="alert">
                    {t("style_font_size_error")}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="style-edit-note mt-3">{t("style_inline_untouched")}</div>
        <div id="style-output-note" className="style-edit-note">
          {t(
            !replaceSource
              ? "style_output_note"
              : backupEnabled
                ? "style_backup_note"
                : "style_no_backup_note"
          )}
        </div>
      </section>

      {groups.length > 0 && (
        <section className="style-operations-panel" aria-labelledby="style-groups">
          <div className="style-operations-heading">
            <strong id="style-groups">{t("style_by_name")}</strong>
            <span>{t("style_by_name_hint")}</span>
          </div>
          <div className="style-name-groups">
            {groups.map(({ name, keys, files, editable }) => {
              const checked = keys.filter((key) => !excludedRows.has(key)).length;
              return (
                <div className="style-name-group" key={name}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={analyzing || writing}
                      ref={(input) => {
                        if (input) input.indeterminate = checked > 0 && checked < keys.length;
                      }}
                      checked={checked === keys.length}
                      aria-label={t("style_group_check", name, files.size, keys.length)}
                      onChange={(event) =>
                        selectGroup(keys, event.target.checked ? "check" : "uncheck")
                      }
                    />
                    <bdi title={name}>{name}</bdi>
                    <span>{t("style_group_count", files.size, keys.length)}</span>
                  </label>
                  <button
                    type="button"
                    className="style-preview-action"
                    disabled={analyzing || writing}
                    aria-label={t("style_only_name", name)}
                    onClick={() => selectGroup(keys, "only")}
                  >
                    {t("style_only")}
                  </button>
                  {editable && (
                    <button
                      type="button"
                      className="style-preview-action"
                      disabled={analyzing || writing}
                      aria-label={t("style_edit_name", name)}
                      onClick={() => editStyle(name)}
                    >
                      {t("style_edit_existing")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <PreviewTable
        rows={preview.rows}
        columns={
          validation.hasEnabledOperation
            ? previewColumns
            : previewColumns.filter(({ key }) => key !== "select" && key !== "result")
        }
        rowKey={(row) => row.key}
        maxHeight="300px"
        className="style-preview-table"
        rowClassName={(row) => (row.willChange ? undefined : "style-preview-noop")}
        title={
          <div className="style-preview-title">
            <span className="style-preview-title-summary">
              {t("style_preview_title", preview.rows.length, fileCount)}
              {validation.hasEnabledOperation
                ? " · " + t("style_preview_change_summary", effectiveSelectedCount)
                : groups.some((group) => group.editable) && " · " + t("style_click_name")}
            </span>
            <span className="style-preview-title-actions">
              <button
                type="button"
                className="style-preview-action"
                disabled={excludedRows.size === 0 || analyzing || writing}
                onClick={selectAllRows}
              >
                {t("style_select_all")}
              </button>
              <button
                type="button"
                className="style-preview-action"
                disabled={groups.length === 0 || analyzing || writing}
                onClick={clearRowSelection}
              >
                {t("style_clear_selection")}
              </button>
            </span>
          </div>
        }
        emptyMessage={previewEmptyMessage}
      />

      {preview.errors.size > 0 && (
        <div role="alert" className="space-y-1">
          {Array.from(preview.errors, ([path, error]) => (
            <p key={path} className="text-xs" style={{ color: "var(--error)" }}>
              {t(
                error.kind === "output" ? "msg_style_output_path_error" : "msg_style_parse_error",
                safeFileName(path),
                error.reason
              )}
            </p>
          ))}
        </div>
      )}

      {stagedCount > 0 && (
        <>
          <PreviewTable
            rows={staged}
            columns={stagedColumns}
            rowKey={(row) => row.key}
            className="style-preview-table"
            maxHeight="280px"
            title={
              <div className="style-preview-title">
                <span className="style-preview-title-summary">
                  {t("style_staged", stagedCount, stagedFiles)}
                </span>
                <button
                  type="button"
                  disabled={writing || analyzing}
                  className="style-preview-action"
                  onClick={handleDiscard}
                >
                  {t("style_discard")}
                </button>
              </div>
            }
          />
          <p className="style-edit-note">{t("style_staged_note")}</p>
        </>
      )}

      <LogPanel logs={logs} onClear={clearLogs} scrollRef={logScrollRef} />

      <div className="style-action-bar">
        <div className="style-action-hint" role="status">
          {stagedCount > 0 ? t("style_staged", stagedCount, stagedFiles) : t("style_stage_hint")}
          {stagedCount > 0 && unapplied && <strong> · {t("style_unapplied")}</strong>}
        </div>
        <div className="style-action-buttons">
          <button
            type="button"
            className="style-preview-action"
            aria-keyshortcuts="Control+Enter"
            disabled={applyDisabled}
            onClick={handleApply}
          >
            {t("style_apply", effectiveSelectedCount)}
            <kbd>Ctrl+Enter</kbd>
          </button>
          <button
            type="button"
            className="style-preview-action"
            aria-keyshortcuts="Control+Z"
            disabled={undoDisabled}
            onClick={handleUndo}
          >
            {t("style_undo")}
            <kbd>Ctrl+Z</kbd>
          </button>
          <label>
            <input
              id="style-replace"
              type="checkbox"
              aria-describedby="style-output-note"
              disabled={analyzing || writing || !fileCount}
              checked={replaceSource}
              onChange={(event) => {
                setReplaceSource(event.target.checked);
                setDropError(null);
              }}
            />
            {t("style_replace")}
          </label>
          {replaceSource && (
            <label title={t("style_backup_note")}>
              <input
                id="style-backup"
                type="checkbox"
                aria-describedby="style-output-note"
                disabled={analyzing || writing || !fileCount}
                checked={backupEnabled}
                onChange={(event) => changeBackupPreference(event.target.checked)}
              />
              {t("style_backup")}
            </label>
          )}
          {writing && (
            <button type="button" onClick={requestCancel} className="style-preview-action">
              {t("btn_cancel")}
            </button>
          )}
          <button
            type="button"
            className="style-preview-action style-write"
            onClick={handleWrite}
            disabled={writeDisabled}
          >
            {writing ? t("btn_writing_style_edits") : t("btn_write_style_edits", stagedFiles)}
          </button>
        </div>
      </div>
    </div>
  );
}
