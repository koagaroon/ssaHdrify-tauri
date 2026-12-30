import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "../../i18n/useI18n";
import {
  buildConflictMessage,
  normalizeOutputKey,
  sanitizeError,
  sanitizeForDialog,
} from "../../lib/dedup-helpers";
import { confirmFileChange } from "../../lib/confirm-file-change";
import { useFileContext } from "../../lib/FileContext";
import type { Status } from "../../lib/StatusContext";
import {
  fileNameFromPath,
  textDecodingWarnings,
  textDecodingInfo,
  type TextDecodingInfo,
  outputPathExists,
  pickAssFiles,
  readTextDetectEncoding,
  writeStyleEditOutput,
} from "../../lib/tauri-api";
import { useClickOutside } from "../../lib/useClickOutside";
import { useFolderDrop } from "../../lib/useFolderDrop";
import { useLogPanel } from "../../lib/useLogPanel";
import { useTabStatus } from "../../lib/useTabStatus";
import {
  createStyleDocumentPlanner,
  StyleEditError,
  type StyleEditOperations,
  type StyleEditRow,
} from "./style-editor";
import { deriveStyledPath } from "./style-output";
import {
  ASS_PROPERTIES,
  parseAssStyle,
  validSelection,
  type Appearance,
  type StyleValues,
} from "./ass-style";
import type { ExistingStyle } from "./ExistingStyleDialog";
import {
  filterAndDedupeStyleEditPaths,
  isStyleEditWriteDisabled,
  reconcileStyleSelection,
  STYLE_EDIT_MAX_DECODED_BYTES,
  STYLE_EDIT_MAX_FILES,
  STYLE_EDIT_MAX_ROWS,
  STYLE_EDIT_MAX_SOURCE_BYTES,
  validateStyleEditOperations,
  type FontFamilyValidationError,
} from "./style-ui-state";

const ASS_EXTENSIONS = new Set(["ass", "ssa"]);
const MAX_CONCURRENT_STYLE_PROBES = 16;
const MAX_UNDO = 20;
const BACKUP_PREFERENCE = "ssahdrify-style-backup";

function loadBackupPreference(): boolean {
  try {
    return localStorage.getItem(BACKUP_PREFERENCE) === "true";
  } catch {
    return false;
  }
}

function rowKey(path: string, id: string) {
  return `${path}\u001f${id}`;
}

interface LoadedStyleFile {
  path: string;
  name: string;
  sourceRevision: string;
  decoding: TextDecodingInfo;
  planner: ReturnType<typeof createStyleDocumentPlanner>;
}

export interface StylePreviewRow extends StyleEditRow {
  key: string;
  filePath: string;
  fileName: string;
}

export interface StylePreviewError {
  kind: "document" | "output";
  reason: string;
}

type LastActionResult = "success" | "partial" | "error" | "cancelled" | "noop" | null;

function hasAssExtension(path: string): boolean {
  const name = fileNameFromPath(path);
  const dot = name.lastIndexOf(".");
  return dot >= 0 && ASS_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

export function familyErrorKey(error: FontFamilyValidationError): string {
  return `style_font_error_${error}`;
}

export function safeFileName(path: string): string {
  try {
    return sanitizeForDialog(fileNameFromPath(path));
  } catch {
    return sanitizeForDialog(path.split(/[\\/]/).pop() ?? path);
  }
}

export function useStyleEditController() {
  const { t } = useI18n();
  const [inputEncoding, setInputEncoding] = useState("auto");
  const [utf8Output, setUtf8Output] = useState(false);
  const { styleFiles, setStyleFiles, clearFile, isFileInUse, findLoadedInputConflictKeys } =
    useFileContext();
  const { logs, addLog, clearLogs, logScrollRef } = useLogPanel();

  const [loadedFiles, setLoadedFiles] = useState<LoadedStyleFile[]>([]);
  const [history, setHistory] = useState<LoadedStyleFile[][]>([]);
  const [replaceSource, setReplaceSource] = useState(false);
  const [backupEnabled, setBackupEnabled] = useState(loadBackupPreference);
  const [discarding, setDiscarding] = useState(false);
  const [editing, setEditing] = useState<ExistingStyle | null>(null);
  const [fontFamilyEnabled, setFontFamilyEnabled] = useState(false);
  const [targetFontFamily, setTargetFontFamily] = useState("");
  const [sourceFilterEnabled, setSourceFilterEnabled] = useState(false);
  const [sourceFontFamily, setSourceFontFamily] = useState("");
  const [fontSizeEnabled, setFontSizeEnabled] = useState(false);
  const [targetFontSize, setTargetFontSize] = useState("48");
  const [advanced, setAdvanced] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>({ line: "", fields: ASS_PROPERTIES });
  const parsedStyle = useMemo(() => parseAssStyle(appearance.line), [appearance.line]);
  // A row may temporarily match a preset. Keep its manual exclusion when it changes again.
  const [excludedRows, setExcludedRows] = useState<Set<string>>(new Set());
  const [analyzing, setAnalyzing] = useState(false);
  const [writing, setWriting] = useState(false);
  const [progress, setProgress] = useState<{ processed: number; total: number } | null>(null);
  const [lastActionResult, setLastActionResult] = useState<LastActionResult>(null);
  const [dropActive, setDropActive] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const [showFileList, setShowFileList] = useState(false);

  const pickGenerationRef = useRef(0);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileContainerRef = useRef<HTMLDivElement>(null);

  const filePaths = useMemo(() => styleFiles?.filePaths ?? [], [styleFiles]);
  const fileNames = useMemo(() => styleFiles?.fileNames ?? [], [styleFiles]);
  const fileCount = filePaths.length;

  const quickValidation = useMemo(
    () =>
      validateStyleEditOperations({
        fontFamilyEnabled,
        targetFontFamily,
        sourceFilterEnabled,
        sourceFontFamily,
        fontSizeEnabled,
        targetFontSize,
      }),
    [
      fontFamilyEnabled,
      targetFontFamily,
      sourceFilterEnabled,
      sourceFontFamily,
      fontSizeEnabled,
      targetFontSize,
    ]
  );

  const validation = useMemo(
    () =>
      advanced
        ? {
            ...quickValidation,
            hasEnabledOperation: true,
            valid: parsedStyle.error === null && validSelection(appearance.fields),
          }
        : quickValidation,
    [advanced, quickValidation, parsedStyle, appearance.fields]
  );

  const operations = useMemo<StyleEditOperations>(() => {
    if (!validation.valid) return {};
    if (advanced) return { appearance };
    return {
      ...(fontFamilyEnabled
        ? {
            fontFamily: {
              enabled: true,
              targetFamily: validation.targetFontFamily!,
              ...(sourceFilterEnabled ? { sourceFamily: validation.sourceFontFamily! } : {}),
            },
          }
        : {}),
      ...(fontSizeEnabled
        ? { fontSize: { enabled: true, targetSize: validation.targetFontSize! } }
        : {}),
    };
  }, [validation, advanced, appearance, fontFamilyEnabled, sourceFilterEnabled, fontSizeEnabled]);

  const groups = useMemo(() => {
    const byName = new Map<
      string,
      { name: string; keys: string[]; files: Set<string>; editable: boolean }
    >();
    for (const file of loadedFiles) {
      for (const { id, styleName, section } of file.planner.styles) {
        let group = byName.get(styleName);
        if (!group) {
          group = { name: styleName, keys: [], files: new Set(), editable: false };
          byName.set(styleName, group);
        }
        group.keys.push(rowKey(file.path, id));
        if (section === "ass-v4-plus") group.editable = true;
        group.files.add(file.path);
      }
    }
    return [...byName.values()];
  }, [loadedFiles]);
  const allKeys = useMemo(() => groups.flatMap((group) => group.keys), [groups]);
  const staged = useMemo(
    () =>
      loadedFiles.flatMap((file) =>
        file.planner.stagedRows.map((row) => ({
          ...row,
          key: rowKey(file.path, row.id),
          filePath: file.path,
          fileName: file.name,
        }))
      ),
    [loadedFiles]
  );
  const stagedCount = staged.length;
  const stagedFiles = useMemo(() => new Set(staged.map((row) => row.filePath)).size, [staged]);
  const locked = stagedCount > 0 || discarding || editing !== null;
  const preview = useMemo(() => {
    const rows: StylePreviewRow[] = [];
    const errors = new Map<string, StylePreviewError>();
    const outputPaths = new Map<string, string>();
    for (const file of loadedFiles) {
      let outputPath: string;
      try {
        outputPath = replaceSource ? file.path : deriveStyledPath(file.path);
      } catch (error) {
        errors.set(file.path, { kind: "output", reason: sanitizeError(error) });
        continue;
      }
      try {
        outputPaths.set(file.path, outputPath);
        if (validation.hasEnabledOperation && !validation.valid) continue;
        const previewRows = validation.hasEnabledOperation
          ? file.planner.plan(operations).rows
          : file.planner.currentRows();
        for (const row of previewRows) {
          rows.push({
            ...row,
            key: rowKey(file.path, row.id),
            filePath: file.path,
            fileName: file.name,
          });
        }
      } catch (error) {
        const reason =
          error instanceof StyleEditError && error.code === "legacy-style"
            ? t("style_legacy")
            : error instanceof StyleEditError && error.code === "missing-property" && error.property
              ? t("style_missing_property", t("style_field_" + error.property), error.property)
              : sanitizeError(error);
        errors.set(file.path, { kind: "document", reason });
      }
    }
    return { rows, errors, outputPaths };
  }, [loadedFiles, operations, validation.hasEnabledOperation, validation.valid, replaceSource, t]);

  const changeableKeys = useMemo(
    () => new Set(preview.rows.filter((row) => row.willChange).map((row) => row.key)),
    [preview.rows]
  );

  useEffect(() => {
    setLastActionResult(null);
  }, [operations]);

  const selectedRows = useMemo(
    () => reconcileStyleSelection(excludedRows, changeableKeys),
    [excludedRows, changeableKeys]
  );
  const effectiveSelectedCount = selectedRows.size;

  const previewEmptyMessage = useMemo(() => {
    if (fileCount === 0) return t("style_no_preview");
    if (!validation.hasEnabledOperation) return t("status_style_needs_operation");
    if (!validation.valid) return t("status_style_invalid_operation");
    if (preview.errors.size > 0) return t("style_row_parse_error");
    return t("style_no_editable_styles");
  }, [fileCount, preview.errors.size, validation.hasEnabledOperation, validation.valid, t]);

  const busy = analyzing || writing || discarding || editing !== null;
  const applyDisabled = isStyleEditWriteDisabled({
    fileCount,
    busy,
    operationsValid: validation.valid && preview.errors.size === 0,
    effectiveSelectedRowCount: effectiveSelectedCount,
  });

  // Invalid drafts can have no projected rows. A selected group still needs
  // to be applied or cleared before writing earlier edits.
  const unapplied =
    effectiveSelectedCount > 0 ||
    ((!validation.valid || preview.errors.size > 0) &&
      allKeys.some((key) => !excludedRows.has(key)));
  const writeDisabled =
    busy ||
    stagedCount === 0 ||
    unapplied ||
    staged.some((row) => !preview.outputPaths.has(row.filePath));

  const clearRowSelection = useCallback(() => {
    setExcludedRows(new Set(allKeys));
    setLastActionResult(null);
  }, [allKeys]);

  const selectGroup = useCallback(
    (keys: readonly string[], mode: "only" | "check" | "uncheck") => {
      setExcludedRows((previous) => {
        const excluded = new Set(mode === "only" ? allKeys : previous);
        for (const key of keys) {
          if (mode === "uncheck") excluded.add(key);
          else excluded.delete(key);
        }
        return excluded;
      });
      setLastActionResult(null);
    },
    [allKeys]
  );

  const stageBatch = useCallback(
    (next: LoadedStyleFile[]) => {
      setHistory((previous) => [...previous.slice(1 - MAX_UNDO), loadedFiles]);
      setLoadedFiles(next);
      clearRowSelection();
      setDropError(null);
    },
    [loadedFiles, clearRowSelection]
  );

  const editStyle = useCallback(
    (name: string, preferredKey?: string) => {
      if (busy || busyRef.current) return;
      const sources = loadedFiles.flatMap((file) =>
        file.planner.styles
          .filter((row) => row.styleName === name && row.section === "ass-v4-plus")
          .map((row) => ({
            key: rowKey(file.path, row.id),
            fileName: file.name,
            path: sanitizeForDialog(file.path),
            line: row.lineNumber,
            read: () => file.planner.readProperties(row.id),
          }))
      );
      const first = sources[0];
      if (!first) return;
      pickGenerationRef.current += 1;
      setEditing({ name, sources, initialKey: preferredKey ?? first.key });
    },
    [busy, loadedFiles]
  );

  function applyExisting(changes: StyleValues, sourceKey: string, allMatching: boolean) {
    if (!editing || busyRef.current || !editing.sources.some((row) => row.key === sourceKey))
      return t("style_row_parse_error");
    const keys = new Set(allMatching ? editing.sources.map((row) => row.key) : [sourceKey]);
    // Prepare every file before committing any part of this edit to the undo history.
    const next: LoadedStyleFile[] = [];
    for (const file of loadedFiles) {
      const ids = new Set(
        file.planner.styles.filter(({ id }) => keys.has(rowKey(file.path, id))).map(({ id }) => id)
      );
      try {
        next.push(
          ids.size ? { ...file, planner: file.planner.stageProperties(changes, ids) } : file
        );
      } catch (error) {
        const reason =
          error instanceof StyleEditError && error.property
            ? t("style_existing_missing", t("style_field_" + error.property))
            : sanitizeError(error);
        return t("msg_style_parse_error", file.name, reason);
      }
    }
    stageBatch(next);
    setEditing(null);
    return null;
  }

  const handleApply = useCallback(() => {
    if (applyDisabled || busyRef.current) return;
    pickGenerationRef.current += 1;
    const next = loadedFiles.map((file) => {
      const ids = new Set(
        file.planner.styles
          .filter((row) => selectedRows.has(rowKey(file.path, row.id)))
          .map((row) => row.id)
      );
      return ids.size ? { ...file, planner: file.planner.stage(operations, ids) } : file;
    });
    stageBatch(next);
  }, [applyDisabled, loadedFiles, operations, selectedRows, stageBatch]);

  const handleUndo = useCallback(() => {
    const previous = history.at(-1);
    if (!previous || busy || busyRef.current) return;
    pickGenerationRef.current += 1;
    setLoadedFiles(previous);
    setHistory(history.slice(0, -1));
    clearRowSelection();
    setDropError(null);
  }, [history, busy, clearRowSelection]);

  const handleDiscard = async () => {
    if (!stagedCount || busy || busyRef.current) return;
    const abort = new AbortController();
    abortRef.current = abort;
    busyRef.current = true;
    setDiscarding(true);
    try {
      if (
        !(await confirmFileChange(t("style_confirm_discard", stagedCount, stagedFiles), {
          action: "discard",
          t,
          signal: abort.signal,
        }))
      )
        return;
      setLoadedFiles(loadedFiles.map((file) => ({ ...file, planner: file.planner.reset() })));
      setHistory([]);
      clearRowSelection();
      setDropError(null);
      setReplaceSource(false);
    } catch (error) {
      setDropError(sanitizeError(error));
    } finally {
      abortRef.current = null;
      busyRef.current = false;
      setDiscarding(false);
    }
  };

  useEffect(() => {
    if (typeof document === "undefined") return;
    function shortcut(event: KeyboardEvent) {
      if (
        !event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey ||
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        document.getElementById("panel-style")?.getAttribute("aria-hidden") !== "false" ||
        document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')
      )
        return;
      if (event.key === "Enter" && !applyDisabled) {
        event.preventDefault();
        handleApply();
      } else if (
        event.key.toLowerCase() === "z" &&
        history.length > 0 &&
        !busy &&
        !(
          event.target instanceof Element &&
          event.target.closest(
            'input:not([type="checkbox"]),textarea,[contenteditable]:not([contenteditable="false"])'
          )
        )
      ) {
        event.preventDefault();
        handleUndo();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [applyDisabled, busy, handleApply, handleUndo, history.length]);

  useClickOutside(showFileList, fileContainerRef, () => setShowFileList(false));

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const ingestPaths = useCallback(
    async (paths: string[], generation: number, encoding = inputEncoding) => {
      setLastActionResult(null);
      const uniquePaths = filterAndDedupeStyleEditPaths(paths);
      if (uniquePaths.length === 0) {
        setDropError(t("msg_no_ass_in_drop"));
        return;
      }
      const conflictMessage = buildConflictMessage(uniquePaths, "style", isFileInUse, t);
      if (conflictMessage) {
        setDropError(conflictMessage);
        return;
      }
      if (uniquePaths.length > STYLE_EDIT_MAX_FILES) {
        setDropError(t("err_batch_too_many_files", uniquePaths.length, STYLE_EDIT_MAX_FILES));
        return;
      }

      setDropError(null);
      setAnalyzing(true);
      const nextFiles: LoadedStyleFile[] = [];
      let aggregateSourceBytes = 0;
      let aggregateDecodedBytes = 0;
      let aggregateRows = 0;
      try {
        for (const path of uniquePaths) {
          if (generation !== pickGenerationRef.current) return;
          const name = safeFileName(path);
          const read = await readTextDetectEncoding(path, encoding);
          if (generation !== pickGenerationRef.current) return;
          if (read.lossy) {
            throw new Error(t("msg_style_lossy_encoding", name));
          }
          const decoding = textDecodingInfo(read);
          for (const warning of textDecodingWarnings(decoding, name, t)) addLog(warning, "warn");
          aggregateSourceBytes += read.sourceByteLength;
          if (aggregateSourceBytes > STYLE_EDIT_MAX_SOURCE_BYTES) {
            const reachedMb = Math.ceil(aggregateSourceBytes / (1024 * 1024));
            const capMb = Math.round(STYLE_EDIT_MAX_SOURCE_BYTES / (1024 * 1024));
            throw new Error(t("msg_style_source_bytes_too_large", reachedMb, capMb));
          }
          aggregateDecodedBytes += read.text.length * 2;
          if (aggregateDecodedBytes > STYLE_EDIT_MAX_DECODED_BYTES) {
            const reachedMb = Math.ceil(aggregateDecodedBytes / (1024 * 1024));
            const capMb = Math.round(STYLE_EDIT_MAX_DECODED_BYTES / (1024 * 1024));
            throw new Error(t("msg_style_decoded_bytes_too_large", reachedMb, capMb));
          }
          const planner = createStyleDocumentPlanner(read.text);
          aggregateRows += planner.inspect.styleCount;
          if (aggregateRows > STYLE_EDIT_MAX_ROWS) {
            throw new Error(t("msg_style_too_many_rows", STYLE_EDIT_MAX_ROWS));
          }
          nextFiles.push({
            path,
            name,
            sourceRevision: read.sourceRevision,
            decoding,
            planner,
          });
        }

        if (generation !== pickGenerationRef.current) return;
        setExcludedRows(new Set());
        setHistory([]);
        setReplaceSource(false);
        setLoadedFiles(nextFiles);
        setStyleFiles({
          filePaths: nextFiles.map((file) => file.path),
          fileNames: nextFiles.map((file) => file.name),
        });
      } catch (error) {
        if (generation !== pickGenerationRef.current) return;
        const message = sanitizeError(error);
        setDropError(message);
        addLog(t("error_prefix", message), "error");
      } finally {
        if (generation === pickGenerationRef.current) setAnalyzing(false);
      }
    },
    [isFileInUse, setStyleFiles, inputEncoding, addLog, t]
  );

  const handleInputEncodingChange = async (encoding: string) => {
    if (busyRef.current || analyzing || writing || locked || encoding === inputEncoding) return;
    setHistory([]);
    setReplaceSource(false);
    const generation = ++pickGenerationRef.current;
    setInputEncoding(encoding);
    // Invalidate the old edit plan even if the new decoder rejects a file.
    setLoadedFiles([]);
    setExcludedRows(new Set());
    if (!filePaths.length) return;
    busyRef.current = true;
    try {
      await ingestPaths(filePaths, generation, encoding);
    } finally {
      busyRef.current = false;
    }
  };

  const handleUtf8OutputChange = (enabled: boolean) => {
    if (busyRef.current || analyzing || writing) return;
    setUtf8Output(enabled);
    setLastActionResult(null);
  };

  const handlePickFiles = useCallback(async () => {
    if (busyRef.current || analyzing || writing || locked) return;
    const generation = (pickGenerationRef.current += 1);
    setLastActionResult(null);
    try {
      const paths = await pickAssFiles(t);
      if (generation !== pickGenerationRef.current || !paths?.length) return;
      await ingestPaths(paths, generation);
    } catch (error) {
      if (generation !== pickGenerationRef.current) return;
      addLog(t("error_prefix", sanitizeError(error)), "error");
    }
  }, [analyzing, writing, locked, ingestPaths, addLog, t]);

  const handleDroppedPaths = useCallback(
    async (paths: string[]) => {
      if (busyRef.current || analyzing || writing || locked) return;
      const generation = (pickGenerationRef.current += 1);
      setLastActionResult(null);
      const assPaths = paths.filter(hasAssExtension);
      if (assPaths.length === 0) {
        const message = t("msg_no_ass_in_drop");
        setDropError(message);
        addLog(message, "error");
        return;
      }
      await ingestPaths(assPaths, generation);
    },
    [analyzing, writing, locked, ingestPaths, addLog, t]
  );

  useFolderDrop({
    ref: dropZoneRef,
    onPaths: handleDroppedPaths,
    onActiveChange: setDropActive,
    onError: (error) => {
      const message = sanitizeError(error);
      setDropError(message);
      addLog(t("error_prefix", message), "error");
    },
    disabled: analyzing || writing || locked,
    t,
  });

  const handleClearFiles = useCallback(() => {
    if (busyRef.current || analyzing || writing || locked) return;
    pickGenerationRef.current += 1;
    abortRef.current?.abort();
    clearFile("style");
    setHistory([]);
    setReplaceSource(false);
    setLoadedFiles([]);
    setExcludedRows(new Set());
    setAnalyzing(false);
    setWriting(false);
    setProgress(null);
    setDropError(null);
    setLastActionResult(null);
  }, [analyzing, writing, locked, clearFile]);

  function changeBackupPreference(enabled: boolean) {
    if (busyRef.current) return;
    setBackupEnabled(enabled);
    setDropError(null);
    try {
      localStorage.setItem(BACKUP_PREFERENCE, String(enabled));
    } catch {
      addLog(t("style_backup_session_only"), "warn");
    }
  }

  const handleWrite = useCallback(async () => {
    if (writeDisabled || busyRef.current) return;
    busyRef.current = true;
    pickGenerationRef.current += 1;
    const abort = new AbortController();
    abortRef.current = abort;
    setWriting(true);
    setProgress(null);
    setDropError(null);
    setLastActionResult(null);

    try {
      const replacement = replaceSource
        ? backupEnabled
          ? "withBackup"
          : "withoutBackup"
        : undefined;
      const writableTargets = loadedFiles.flatMap((file) => {
        const outputPath = preview.outputPaths.get(file.path);
        if (!file.planner.stagedRows.length || !outputPath) return [];
        const probePath = replacement === "withBackup" ? outputPath + ".bak" : outputPath;
        return [{ file, outputPath, probePath }];
      });

      if (writableTargets.length === 0) {
        addLog(t("msg_style_all_noop"), "info");
        setLastActionResult("noop");
        return;
      }

      const outputKeys = writableTargets.map((target) => normalizeOutputKey(target.outputPath));
      if (new Set(outputKeys).size !== outputKeys.length) {
        const message = t("msg_style_duplicate_outputs");
        setDropError(message);
        addLog(message, "error");
        setLastActionResult("error");
        return;
      }

      const inputConflicts = await findLoadedInputConflictKeys(
        writableTargets.map((target) => target.outputPath),
        abort.signal,
        replaceSource ? "replace-style" : undefined
      );
      if (abort.signal.aborted) {
        addLog(t("msg_style_cancelled"), "warn");
        setLastActionResult("cancelled");
        return;
      }
      if (inputConflicts.size > 0) {
        const conflicting = writableTargets.find((target) =>
          inputConflicts.has(normalizeOutputKey(target.outputPath))
        );
        const message = t("msg_style_input_conflict", conflicting?.file.name ?? "");
        setDropError(message);
        addLog(message, "error");
        setLastActionResult("error");
        return;
      }

      let existingCount = 0;
      let probeFailure: string | null = null;
      let cursor = 0;
      const workerCount =
        replacement === "withoutBackup"
          ? 0
          : Math.min(MAX_CONCURRENT_STYLE_PROBES, writableTargets.length);
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (true) {
            if (abort.signal.aborted || probeFailure !== null) return;
            const idx = cursor++;
            if (idx >= writableTargets.length) return;
            const target = writableTargets[idx]!;
            try {
              if (await outputPathExists(target.probePath)) existingCount += 1;
            } catch (error) {
              if (probeFailure === null) {
                probeFailure = t(
                  "msg_style_output_probe_error",
                  safeFileName(target.probePath),
                  sanitizeError(error)
                );
              }
              return;
            }
          }
        })
      );
      if (abort.signal.aborted) {
        addLog(t("msg_style_cancelled"), "warn");
        setLastActionResult("cancelled");
        return;
      }
      if (probeFailure !== null) {
        setDropError(probeFailure);
        addLog(probeFailure, "error");
        setLastActionResult("error");
        return;
      }
      if (existingCount > 0) {
        const message = t(
          replaceSource ? "style_backups_exist" : "msg_style_outputs_exist",
          existingCount
        );
        setDropError(message);
        addLog(message, "error");
        setLastActionResult("error");
        return;
      }

      if (replacement) {
        const paths = writableTargets.map(({ file }) => sanitizeForDialog(file.path)).join("\n");
        const prompt =
          replacement === "withBackup"
            ? "style_confirm_replace"
            : "style_confirm_replace_without_backup";
        const confirmed = await confirmFileChange(
          t(prompt, writableTargets.length) + "\n\n" + paths,
          { action: "overwrite", t, signal: abort.signal }
        );
        if (!confirmed || abort.signal.aborted) {
          setLastActionResult("cancelled");
          return;
        }
      }
      const completed = new Set<string>();
      setProgress({ processed: 0, total: writableTargets.length });
      addLog(t("msg_style_start", writableTargets.length, stagedCount), "info");
      let written = 0;
      let failed = 0;
      for (let index = 0; index < writableTargets.length; index += 1) {
        if (abort.signal.aborted) break;
        const target = writableTargets[index]!;
        try {
          const result = target.file.planner.render();
          for (const warning of textDecodingWarnings(target.file.decoding, target.file.name, t)) {
            addLog(warning, "warn");
          }
          await writeStyleEditOutput({
            sourcePath: target.file.path,
            ...(replacement && { replacement }),
            expectedRevision: target.file.sourceRevision,
            encodingOptions: { inputEncoding, utf8Output },
            outputPath: target.outputPath,
            content: result.content,
          });
          completed.add(target.file.path);
          written += 1;
          if (replacement === "withBackup")
            addLog(t("style_backup_created", safeFileName(target.probePath)), "info");
          addLog(
            t("msg_style_written", safeFileName(target.outputPath), result.changedStyleCount),
            "success"
          );
        } catch (error) {
          failed += 1;
          addLog(t("msg_style_write_error", target.file.name, sanitizeError(error)), "error");
        }
        setProgress({ processed: index + 1, total: writableTargets.length });
      }

      if (completed.size) {
        // A replaced source has a new revision. Remove it, and keep unfinished edits for retry.
        const remaining = loadedFiles
          .filter((file) => !replaceSource || !completed.has(file.path))
          .map((file) =>
            completed.has(file.path) ? { ...file, planner: file.planner.reset() } : file
          );
        setLoadedFiles(remaining);
        if (replaceSource) {
          setStyleFiles(
            remaining.length
              ? {
                  filePaths: remaining.map((file) => file.path),
                  fileNames: remaining.map((file) => file.name),
                }
              : null
          );
          if (completed.size === writableTargets.length) setReplaceSource(false);
        }
        setHistory([]);
        clearRowSelection();
      }
      const processed = written + failed;
      if (abort.signal.aborted && processed < writableTargets.length) {
        addLog(
          t("msg_style_cancelled_summary", written, failed, writableTargets.length - processed),
          "warn"
        );
        setLastActionResult("cancelled");
      } else {
        const unchanged = loadedFiles.length - writableTargets.length;
        addLog(t("msg_style_complete", written, unchanged, failed), failed ? "warn" : "success");
        if (written === 0 && failed > 0) setLastActionResult("error");
        else if (failed > 0) setLastActionResult("partial");
        else {
          setDropError(null);
          setLastActionResult("success");
        }
      }
    } catch (error) {
      addLog(t("error_prefix", sanitizeError(error)), "error");
      setLastActionResult("error");
    } finally {
      abortRef.current = null;
      setWriting(false);
      setProgress(null);
      busyRef.current = false;
    }
  }, [
    writeDisabled,
    inputEncoding,
    utf8Output,
    preview,
    loadedFiles,
    replaceSource,
    backupEnabled,
    stagedCount,
    clearRowSelection,
    setStyleFiles,
    findLoadedInputConflictKeys,
    addLog,
    t,
  ]);

  const toggleRowSelection = useCallback((rowKey: string) => {
    setExcludedRows((current) => {
      const next = new Set(current);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
    setLastActionResult(null);
  }, []);

  const selectAllRows = useCallback(() => {
    setExcludedRows(new Set());
    setLastActionResult(null);
  }, []);

  const requestCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const tabStatus = useMemo<Status>(() => {
    if (fileCount === 0 && lastActionResult !== "success")
      return { kind: "idle", message: t("status_style_idle") };
    if (analyzing) return { kind: "busy", message: t("status_style_analyzing") };
    if (writing) {
      return { kind: "busy", message: t("status_style_busy"), progress: progress ?? undefined };
    }
    if (lastActionResult === "success") return { kind: "done", message: t("status_style_done") };
    if (lastActionResult === "partial")
      return { kind: "pending", message: t("status_style_partial") };
    if (lastActionResult === "error") return { kind: "error", message: t("status_style_error") };
    if (lastActionResult === "cancelled") {
      return { kind: "pending", message: t("status_style_cancelled") };
    }
    if (lastActionResult === "noop") return { kind: "pending", message: t("status_style_noop") };
    if (stagedCount > 0 && !writeDisabled) {
      return { kind: "pending", message: t("style_staged", stagedCount, stagedFiles) };
    }
    if (!validation.hasEnabledOperation) {
      return {
        kind: "pending",
        message: t(
          groups.some((group) => group.editable)
            ? "style_click_name"
            : "status_style_needs_operation"
        ),
      };
    }
    if (!validation.valid) {
      return { kind: "error", message: t("status_style_invalid_operation") };
    }
    if (preview.errors.size > 0) {
      return { kind: "error", message: t("status_style_preview_error") };
    }
    if (effectiveSelectedCount === 0) {
      return { kind: "pending", message: t("status_style_noop") };
    }
    return {
      kind: "pending",
      message: t("status_style_pending", effectiveSelectedCount, fileCount),
    };
  }, [
    fileCount,
    analyzing,
    writing,
    progress,
    lastActionResult,
    groups,
    validation.hasEnabledOperation,
    validation.valid,
    preview.errors.size,
    stagedCount,
    stagedFiles,
    writeDisabled,
    effectiveSelectedCount,
    t,
  ]);
  useTabStatus("style", tabStatus);

  return {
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
    closeEditor: () => setEditing(null),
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
    undoDisabled: busy || !history.length,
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
  };
}
