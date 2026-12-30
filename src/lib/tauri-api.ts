/**
 * Thin wrappers around Tauri IPC for file I/O and dialogs.
 * Centralizes all native interactions so feature code stays pure JS.
 */
import { open } from "@tauri-apps/plugin-dialog";
import { invoke, Channel, isTauri } from "@tauri-apps/api/core";
import { strings, type StringKey } from "../i18n/strings";
import { fileNameFromPath } from "./path-validation";
import { VIDEO_EXTS, SUBTITLE_EXTS, RENAME_SUBTITLE_EXTS } from "./rename-extensions";
import { normalizeOutputKey } from "./dedup-helpers";

export async function openLicenseDocument(chinese: boolean): Promise<void> {
  if (!isTauri()) {
    window.open("/third-party-notices.txt", "_blank", "noopener,noreferrer");
    return;
  }
  await invoke("open_license_document", { chinese });
}

// ── File Dialogs ──────────────────────────────────────────

export interface FileFilter {
  name: string;
  extensions: string[];
}

export type DialogTranslator = (key: string, ...args: (string | number)[]) => string;

// `dt` returns the active translator's value when present, else derives
// the English fallback from `strings[key].en` so the two never drift
// . Previously a hardcoded shadow copy of strings.ts
// entries lived here; any strings.ts edit silently left stale fallbacks.
function dt(t: DialogTranslator | undefined, key: string): string {
  if (t) return t(key);
  return Object.hasOwn(strings, key) ? strings[key as StringKey].en : key;
}

function subtitleFilters(t?: DialogTranslator): FileFilter[] {
  return [
    { name: dt(t, "dialog_filter_ass_ssa_subtitles"), extensions: ["ass", "ssa"] },
    { name: dt(t, "dialog_filter_srt_subtitles"), extensions: ["srt"] },
    { name: dt(t, "dialog_filter_sub_subtitles"), extensions: ["sub"] },
    { name: dt(t, "dialog_filter_webvtt"), extensions: ["vtt"] },
    {
      name: dt(t, "dialog_filter_all_subtitle_formats"),
      extensions: Array.from(SUBTITLE_EXTS),
    },
    { name: dt(t, "dialog_filter_all_files"), extensions: ["*"] },
  ];
}

function assFilters(t?: DialogTranslator): FileFilter[] {
  return [
    { name: dt(t, "dialog_filter_ass_ssa_subtitles"), extensions: ["ass", "ssa"] },
    { name: dt(t, "dialog_filter_all_files"), extensions: ["*"] },
  ];
}

function fontFilters(t?: DialogTranslator): FileFilter[] {
  return [
    { name: dt(t, "dialog_filter_font_files"), extensions: ["ttf", "otf", "ttc", "otc"] },
    { name: dt(t, "dialog_filter_all_files"), extensions: ["*"] },
  ];
}

function timingMapFilters(t?: DialogTranslator): FileFilter[] {
  return [{ name: dt(t, "dialog_filter_timing_map_files"), extensions: ["json", "csv"] }];
}

// open() returns string | string[] | null. These helpers normalize each shape.
function toSinglePath(result: string | string[] | null): string | null {
  if (!result) return null;
  return typeof result === "string" ? result : (result[0] ?? null);
}

function toMultiplePaths(result: string | string[] | null): string[] | null {
  if (!result) return null;
  return Array.isArray(result) ? result : [result];
}

/** Open a multi-file picker for subtitle files. Returns file paths or null if cancelled. */
export async function pickSubtitleFiles(t?: DialogTranslator): Promise<string[] | null> {
  return toMultiplePaths(
    await open({
      multiple: true,
      filters: subtitleFilters(t),
      title: dt(t, "dialog_pick_subtitle_files_title"),
    })
  );
}

/** Open a multi-file picker for ASS files. Used by Font Embed batch flow,
 *  which only applies to ASS/SSA inputs (other subtitle formats don't
 *  carry font references). */
export async function pickAssFiles(t?: DialogTranslator): Promise<string[] | null> {
  return toMultiplePaths(
    await open({
      multiple: true,
      filters: assFilters(t),
      title: dt(t, "dialog_pick_ass_files_title"),
    })
  );
}

// Picker filters derive from the same Sets that drive post-pick
// categorization (`rename-extensions.ts`). Single source of truth so
// adding `.av1` / `.heic` / rename-only `.sup` doesn't drift between
// the dialog's allowed extensions and the post-drop classification.
function videoAndSubtitleFilters(t?: DialogTranslator): FileFilter[] {
  const videoExtList = Array.from(VIDEO_EXTS);
  const subtitleExtList = Array.from(RENAME_SUBTITLE_EXTS);
  return [
    {
      name: dt(t, "dialog_filter_video_subtitle_files"),
      extensions: [...videoExtList, ...subtitleExtList],
    },
    {
      name: dt(t, "dialog_filter_video_files"),
      extensions: videoExtList,
    },
    {
      name: dt(t, "dialog_filter_subtitle_files"),
      extensions: subtitleExtList,
    },
    { name: dt(t, "dialog_filter_all_files"), extensions: ["*"] },
  ];
}

/** Open a multi-file picker accepting both videos and subtitles. Used by
 *  the Batch Rename tab, which auto-categorizes by extension after pick. */
export async function pickRenameInputs(t?: DialogTranslator): Promise<string[] | null> {
  return toMultiplePaths(
    await open({
      multiple: true,
      filters: videoAndSubtitleFilters(t),
      title: dt(t, "dialog_pick_rename_inputs_title"),
    })
  );
}

/** Open a directory picker for the Batch Rename "copy to chosen
 *  directory" output mode. Returns absolute path or null on cancel. */
export async function pickOutputDirectory(t?: DialogTranslator): Promise<string | null> {
  return toSinglePath(
    await open({
      directory: true,
      multiple: false,
      title: dt(t, "dialog_pick_output_directory_title"),
    })
  );
}

/** Open a directory picker for a local font folder. Returns path or null. */
export async function pickFontDirectory(t?: DialogTranslator): Promise<string | null> {
  return toSinglePath(
    await open({
      directory: true,
      multiple: false,
      title: dt(t, "dialog_pick_font_directory_title"),
    })
  );
}

/** Open a multi-file picker for individual font files. Returns paths or null. */
export async function pickFontFiles(t?: DialogTranslator): Promise<string[] | null> {
  return toMultiplePaths(
    await open({
      multiple: true,
      filters: fontFilters(t),
      title: dt(t, "dialog_pick_font_files_title"),
    })
  );
}

/** Open a single-file picker for a `.json` or `.csv` timing-map file. */
export async function pickTimingMapFile(t?: DialogTranslator): Promise<string | null> {
  return toSinglePath(
    await open({
      multiple: false,
      filters: timingMapFilters(t),
      title: dt(t, "dialog_pick_timing_map_title"),
    })
  );
}

// ── File I/O ──────────────────────────────────────────────

/** Result from encoding-aware file reading. */
export interface ReadTextResult {
  /** File content decoded to UTF-8 */
  text: string;
  /** Detected encoding (e.g. "UTF-8", "GBK", "Big5", "Shift_JIS", "UTF-16LE") */
  encoding: string;
  /** Stable backend encoding identifier used for lossless writes. */
  encodingId: string;
  /** Whether the original file carried a supported byte-order mark. */
  hadBom: boolean;
  /** True when malformed source bytes had to be replaced during decoding. */
  lossy: boolean;
  /** Auto-detection relied on a short non-ASCII sample. */
  ambiguousGuess: boolean;
  /** True only when UTF-16LE/BE was inferred conservatively without a BOM. */
  inferredWithoutBom: boolean;
  /** SHA-256 of the exact source bytes used for this read. */
  sourceRevision: string;
  /** Exact source byte length for bounded batch planning. */
  sourceByteLength: number;
}

export type TextDecodingInfo = Pick<
  ReadTextResult,
  "encodingId" | "inferredWithoutBom" | "lossy" | "ambiguousGuess"
>;

// Keep cached warnings independent of the full decoded subtitle text.
export function textDecodingInfo({
  encodingId,
  inferredWithoutBom,
  lossy,
  ambiguousGuess,
}: ReadTextResult): TextDecodingInfo {
  return { encodingId, inferredWithoutBom, lossy, ambiguousGuess };
}

export function textDecodingWarnings(
  info: TextDecodingInfo,
  fileName: string,
  t: DialogTranslator
): string[] {
  const warnings: string[] = [];
  if (info.ambiguousGuess) warnings.push(t("msg_encoding_guess", fileName, info.encodingId));
  if (info.inferredWithoutBom) warnings.push(t("msg_inferred_utf16", fileName, info.encodingId));
  if (info.lossy) warnings.push(t("msg_lossy_decoding", fileName, info.encodingId));
  return warnings;
}

export async function readText(
  path: string,
  onRead?: (result: ReadTextResult) => void,
  inputEncoding = "auto"
): Promise<string> {
  const result = await readTextDetectEncoding(path, inputEncoding);
  onRead?.(result);
  return result.text;
}

/**
 * Read a text file with encoding detection, returning both text and encoding name.
 * Useful when the UI needs to display the detected encoding.
 */
export async function readTextDetectEncoding(
  path: string,
  inputEncoding = "auto"
): Promise<ReadTextResult> {
  return invoke<ReadTextResult>("read_text_detect_encoding", {
    path,
    ...(inputEncoding !== "auto" && { inputEncoding }),
  });
}

/** Read a `.json` or `.csv` timing-map file as UTF-8 text via the scoped Rust reader. */
export async function readTimingMapFile(path: string): Promise<string> {
  return invoke<string>("read_timing_map_file", { path });
}

/** Check whether a subtitle output path already exists before overwrite preflight.
 *  Routes through Rust so the frontend does not need direct plugin-fs permissions. */
export async function outputPathExists(path: string): Promise<boolean> {
  return invoke<boolean>("safe_output_path_exists", { path });
}

export const SELECTED_INPUT_CONFLICT_BATCH_LIMIT = 5_000;

/** Resolve existing path aliases once before overwrite consent for a batch. */
export async function findSelectedInputConflictKeys(
  inputPaths: readonly string[],
  outputPaths: readonly string[],
  replacingStyleSources = false
): Promise<ReadonlySet<string>> {
  const conflicts = await invoke<string[]>("safe_find_selected_input_conflicts", {
    inputPaths,
    outputPaths,
    ...(replacingStyleSources && { replacingStyleSources }),
  });
  return new Set(conflicts.map(normalizeOutputKey));
}
/** Write a text file with explicit UTF-8.
 *
 *  Routes through the Rust-side `safe_write_text_file` command (not
 *  `@tauri-apps/plugin-fs` writeTextFile, which follows reparse points
 *  and would happily write through a planted symlink at the output
 *  path — see the safe_io module doc). The command refuses if the
 *  destination already exists
 *  as a symlink / junction, regardless of the overwrite flag; for
 *  regular-file destinations it removes the file first and re-creates
 *  via `OpenOptions::create_new(true)` for an atomic guard.
 *
 *  Overwrite applies only to a destination covered by accepted preflight. */
export async function writeText(path: string, content: string, overwrite = false): Promise<void> {
  await invoke("safe_write_text_file", { path, content, overwrite });
}

export interface StyleEditWriteRequest {
  replacement?: "withBackup" | "withoutBackup";
  sourcePath: string;
  encodingOptions?: { inputEncoding: string; utf8Output: boolean };
  expectedRevision: string;
  outputPath: string;
  content: string;
}

/**
 * Rust checks the source revision and preserves the original encoding by default.
 * Omitting replacement always requests a new, exclusive sibling.
 */
export async function writeStyleEditOutput(request: StyleEditWriteRequest): Promise<void> {
  await invoke("safe_write_style_edit_output", {
    sourcePath: request.sourcePath,
    ...(request.replacement && { replacement: request.replacement }),
    expectedRevision: request.expectedRevision,
    outputPath: request.outputPath,
    content: request.content,
    ...(request.encodingOptions && { encodingOptions: request.encodingOptions }),
  });
}

/** Rename / move a file. Atomic when the platform supports the requested
 *  move; unsupported cross-volume moves fail and should use Batch
 *  Rename's copy modes instead. Used by Batch Rename's "rename in
 *  place" mode where the source file disappears.
 *
 *  Routes through `safe_rename_file` rather than `@tauri-apps/plugin-fs`
 *  rename, which would let a symlinked source rename a sensitive target
 *  or let a symlinked destination redirect the move outside the user-
 *  selected output dir. The command refuses if either endpoint is a
 *  reparse point. */
export async function renamePath(from: string, to: string, overwrite = false): Promise<void> {
  await invoke("safe_rename_file", { src: from, dst: to, overwrite });
}

/** Copy a file. Source is preserved. Used by Batch Rename's two copy
 *  modes (copy-to-video-directory / copy-to-chosen). Overwrites the
 *  target if it exists — pre-flight overwrite confirmation lives at
 *  the caller.
 *
 *  Routes through `safe_copy_file` for the same reason as renamePath:
 *  the plugin-fs copyFile follows symlinks on both endpoints, which a
 *  malicious or accidental shortcut in a downloaded fan-sub pack can
 *  abuse to read a sensitive source (e.g. `~/.ssh/id_rsa`) and copy
 *  it into the user's video directory under a subtitle-looking name. */
export async function copyPath(from: string, to: string, overwrite = false): Promise<void> {
  await invoke("safe_copy_file", { src: from, dst: to, overwrite });
}

// ── Path Utilities ───────────────────────────────────────

// `fileNameFromPath` lives in `path-validation.ts` and is re-exported
// here for backward-compat callers (BatchRename / TimingShift / etc.
// that import it from `tauri-api`). The GUI + CLI siblings are now
// consolidated: before the merge, the CLI copy lacked the `|| path`
// empty-string fallback and silently dropped trailing-separator
// video paths from the rename plan.
export { fileNameFromPath };

// ── Rust Commands ─────────────────────────────────────────

/** Result of font lookup — path + face index for TTC files. */
export interface FontLookupResult {
  /** Absolute path to the font file */
  path: string;
  /** Face index within the file (0 for single fonts, >0 for TTC faces) */
  index: number;
}

/** Find a system font file by family name and style. Returns path + face index. */
export async function findSystemFont(
  family: string,
  weight: number,
  italic: boolean
): Promise<FontLookupResult> {
  return invoke<FontLookupResult>("find_system_font", { family, weight, italic });
}

/** Subset a font file to only include the specified codepoints.
 *
 *  Wire format: `subset_font_bytes` returns raw bytes through Tauri IPC. */
export async function subsetFont(
  fontPath: string,
  fontIndex: number,
  codepoints: number[]
): Promise<Uint8Array> {
  const payload = await invoke<ArrayBuffer>("subset_font_bytes", {
    fontPath,
    fontIndex,
    codepoints,
  });
  return new Uint8Array(payload);
}

/** One font face discovered in a user-picked directory or file list.
 *
 *  A single face can expose multiple localized family-name variants (common
 *  for CJK fonts that carry both an English and a Chinese name in their
 *  OpenType name table). `families[0]` is the preferred display name; the
 *  rest are kept for matching so an ASS script referring to any variant will
 *  still resolve to the same file.
 */
export interface LocalFontEntry {
  /** Canonical path to the font file */
  path: string;
  /** Face index within the file (0 for TTF/OTF, 0..n for TTC/OTC) */
  index: number;
  /** All localized family names for this face (display name first). */
  families: string[];
  /** Full-face / PostScript aliases that identify this exact face. */
  faceNames?: string[];
  /** Rust serde field name; kept for legacy direct IPC/test callers. */
  face_names?: string[];
  /** OpenType numeric weight */
  weight: number;
  /** True for Italic/Oblique styles */
  italic: boolean;
  /** File size in bytes (same value repeated across faces of one TTC) */
  sizeBytes: number;
}

/** Streaming progress payload from the Rust scan commands. `Batch` carries
 *  newly-parsed faces; `Done` is the end-of-stream sentinel that signals
 *  every batch has drained. The sentinel exists because Tauri's Channel
 *  splits delivery between sync `webview.eval()` (payloads < 8 KB) and
 *  async fetch (payloads ≥ 8 KB). The invoke promise resolves before the
 *  async batches arrive — without `Done` the UI could report completion
 *  before every progress callback drained. The Channel layer guarantees
 *  in-order delivery, so `Done` only fires after every preceding batch
 *  has been processed. */
// Wire-format mirror of Rust's `ScanProgress` enum in
// `src-tauri/src/fonts.rs`, serialized via
// `#[serde(tag = "kind", rename_all = "camelCase")]`. The two type
// definitions are NOT generated from each other; renaming a Rust enum
// variant or adding a field on one side without the other will
// silently break the channel callback (the `if msg.kind === "batch"`
// branch wouldn't match and the frontend hangs awaiting Done). When
// editing one side, edit the other in the same commit.
/** Wire-format mirror of `fonts::ScanStopReason`. Bare lowercased
 *  camelCase strings — unit enums in serde serialize this way. See the
 *  Rust enum for full semantics.
 *
 *  - `natural`: scan finished walking the entire input.
 *  - `userCancel`: user pressed Cancel mid-scan.
 *  - `ceilingHit`: MAX_FONTS_PER_SCAN defense-in-depth fired (frontend
 *    surfaces "source too large" rather than "cancelled").
 *  - `incompleteIo`: traversal changed or became unreadable after preflight;
 *    reached faces remain session-only and the source is not cached. */
export type FontScanReason = "natural" | "userCancel" | "ceilingHit" | "incompleteIo";

/** Explicit directory-walk scope. Existing folder scans remain shallow;
 *  recursive traversal is only enabled by the dedicated font-library flow. */
export type FontDirectoryScope = "shallow" | "recursive";

/** Whether a completed directory scan was published to the persistent cache.
 *  A session-only source remains usable until SSA HDRify exits. */
export type FontCacheDisposition = "cached" | "sessionOnly";

type RawScanProgress =
  | { kind: "batch"; total: number }
  | {
      kind: "done";
      reason: FontScanReason;
      added: number;
      duplicated: number;
    };

/** Optional callback for streaming font scan results. Called once per
 *  Rust-side batch (cadence determined by `SCAN_BATCH_SIZE` and
 *  `SCAN_BATCH_INTERVAL` in `src-tauri/src/fonts.rs` — currently 40 faces
 *  or 100 ms, whichever fires first). The heavy font-source index stays in
 *  Rust; this callback only exposes the displayed cumulative count. */
export type ScanProgressCallback = (total: number) => void;

export interface FontScanResult {
  added: number;
  duplicated: number;
  /** Why the scan stopped — see `FontScanReason`. Replaces the prior
   *  `(cancelled, ceilingHit)` boolean pair which encoded only three
   *  legitimate states across four flag combinations. */
  reason: FontScanReason;
  /** Present for directory scans on backends that report cache publication.
   *  Optional so the GUI remains compatible with an older backend response. */
  cacheDisposition?: FontCacheDisposition;
}

export interface FontScanPreflight {
  fontFiles: number;
  totalBytes: number;
}

export interface FontDirectoryScanPreflight extends FontScanPreflight {
  /** Directory discovery is cancellable before font parsing begins. */
  reason: "natural" | "userCancel";
}

export async function preflightFontDirectory(
  dir: string,
  scope: FontDirectoryScope,
  scanId: number
): Promise<FontDirectoryScanPreflight> {
  return invoke<FontDirectoryScanPreflight>("preflight_font_directory", { dir, scope, scanId });
}

export async function preflightFontFiles(paths: string[]): Promise<FontScanPreflight> {
  return invoke<FontScanPreflight>("preflight_font_files", { paths });
}

/**
 * Scan a user-picked directory for font files using the explicit shallow or
 * recursive scope. Rust keeps
 * the heavy source index; the frontend receives progress counts plus how
 * many faces were registered after dedup. TTC files may contribute multiple
 * faces sharing the same path.
 *
 * Cancellation: call {@link cancelFontScan} from a button handler. The
 * Rust scan returns early; the resolved result reports the partial set
 * registered up to that point (no rejection — partial preservation is the
 * contract).
 */
export async function scanFontDirectory(
  dir: string,
  scope: FontDirectoryScope,
  sourceId: string,
  scanId: number,
  onBatch?: ScanProgressCallback
): Promise<FontScanResult> {
  return runStreamingScan("scan_font_directory", { dir, scope, sourceId, scanId }, onBatch);
}

/** Scan a user-supplied list of individual font file paths. Same streaming
 *  contract as {@link scanFontDirectory}. */
export async function scanFontFiles(
  paths: string[],
  sourceId: string,
  scanId: number,
  onBatch?: ScanProgressCallback
): Promise<FontScanResult> {
  return runStreamingScan("scan_font_files", { paths, sourceId, scanId }, onBatch);
}

/** Request the current font scan be cancelled. Idempotent — safe to call
 *  even when no scan is active. The running scan returns its partial list
 *  via the same Promise the caller is awaiting. */
export async function cancelFontScan(scanId: number): Promise<void> {
  await invoke("cancel_font_scan", { scanId });
}

export async function resolveUserFont(
  family: string,
  weight: number,
  italic: boolean
): Promise<FontLookupResult | null> {
  return invoke<FontLookupResult | null>("resolve_user_font", { family, weight, italic });
}

/** Remove a font source. Rust owns the source kind, root, and scope, so the
 *  frontend cannot accidentally request cache eviction for the wrong source. */
export async function removeFontSource(sourceId: string): Promise<void> {
  await invoke("remove_font_source", { sourceId });
}

export async function clearFontSources(): Promise<void> {
  await invoke("clear_font_sources");
}

// ---- Persistent font cache (#5) ----------------------------------------
// Wraps src-tauri/src/font_cache_commands.rs. Field names are camelCase
// because Rust serializes with #[serde(rename_all = "camelCase")] on the
// status / rescan-result types; DriftReport uses snake_case fields
// (added/modified/removed) which happen to be camelCase-equivalent.

/** Status of the GUI persistent font cache. Returned by openFontCache. */
export interface FontCacheStatus {
  /** True when the cache file is loaded and lookups will work. */
  available: boolean;
  /** True when the file on disk has a schema version different from this build.
   *  Mutually exclusive with `available`. Font Embed offers an optional
   *  cache reset in this state. */
  schemaMismatch: boolean;
  /** Absolute path to the cache file. Always populated post-init. */
  path: string;
}

/** Drift between cache and live filesystem. `added` is always empty in the
 *  current GUI flow (we don't walk source roots from this command). */
export interface FontCacheDriftSource {
  sourceRoot: string;
  scope: FontDirectoryScope;
}

export interface FontCacheDriftReport {
  added: FontCacheDriftSource[];
  modified: FontCacheDriftSource[];
  removed: FontCacheDriftSource[];
}

/** One font source that didn't make it through a clean rescan. `kind`
 *  distinguishes Phase-2 scan failure (couldn't read the source) from
 *  Phase-3 apply failure (couldn't write the cache row). The modal
 *  renders both kinds in the same partial-success block. */
export type FontCacheSkipKind = "scanFailed" | "applyFailed";

export interface FontCacheSkippedFolder {
  folder: string;
  scope: FontDirectoryScope;
  reason: string;
  kind: FontCacheSkipKind;
}

/** Outcome of rescanFontCacheDrift. `skipped` is non-empty when a scan or
 *  cache write fails for some sources. Rust attempts fail-closed eviction of
 *  their stale rows; an eviction failure is included in the source reason. */
export interface FontCacheRescanResult {
  modifiedRescanned: number;
  removedEvicted: number;
  skipped: FontCacheSkippedFolder[];
}

/** Probe the cache state. Idempotent; safe to call multiple times. */
export async function openFontCache(): Promise<FontCacheStatus> {
  return invoke<FontCacheStatus>("open_font_cache");
}

/** Detect drift between cached font sources and the live filesystem. */
export async function detectFontCacheDrift(): Promise<FontCacheDriftReport> {
  return invoke<FontCacheDriftReport>("detect_font_cache_drift");
}

/** Bring the cache back into sync: re-scan modified sources, evict removed
 *  ones. May take a while on large libraries — show a spinner. */
export async function rescanFontCacheDrift(): Promise<FontCacheRescanResult> {
  return invoke<FontCacheRescanResult>("rescan_font_cache_drift");
}

/** Wipe the cache file and re-create an empty one with current schema.
 *  Used as the modal's "Clear cache" button and as the recovery path
 *  for `schemaMismatch`. */
export async function clearFontCache(): Promise<void> {
  await invoke("clear_font_cache");
}

/** Look up a (family, weight, italic) tuple in the cache. Returns null when
 *  not found OR when the cache is unavailable — the embed pipeline treats
 *  both the same (fall through to the next resolution tier). */
export async function lookupFontFamily(
  family: string,
  weight: number,
  italic: boolean
): Promise<FontLookupResult | null> {
  return invoke<FontLookupResult | null>("lookup_font_family", { family, weight, italic });
}

/** Shared streaming-invoke wrapper for both scan commands. Constructs a
 *  Channel<ScanProgress>, waits for Done, and resolves with the Rust-side
 *  registration counts and cancellation outcome.
 *
 *  `onBatch` callbacks are PROVISIONAL — they reflect what the Rust scan
 *  worker has emitted so far, NOT what has been committed to the SQLite
 *  user-font index. If the import transaction rolls back (SQLite BUSY,
 *  schema constraint violation), zero fonts are registered and the
 *  invoke() call rejects. Callers that surface batch counts in the UI
 *  must clear them on rejection so the display doesn't claim partial
 *  registration when none happened — this wrapper does that via the
 *  catch path below.
 *
 *  No JS-side timeout by design. The Rust scan worker is bounded by
 *  MAX_FONTS_PER_SCAN (defense-in-depth ceiling) and the user always
 *  has the inline Cancel button (cancelFontScan) to abort. Adding a
 *  timeout here would race legitimate slow scans (XL font collection
 *  on a slow disk can take 30+ seconds) and produce false-cancel
 *  signals the Rust side never sent. Tauri, not React, owns the Channel
 *  callback registration until Rust drops the sender; hiding/remounting
 *  this modal does not unregister it, and a full reload destroys the old
 *  promise realm. If a future stuck-IPC failure mode emerges, a watchdog
 *  should live in the Tauri command layer (Rust-side timeout on
 *  spawn_blocking), not here. */
async function runStreamingScan(
  command: "scan_font_directory" | "scan_font_files",
  args: Record<string, unknown>,
  onBatch?: ScanProgressCallback
): Promise<FontScanResult> {
  const channel = new Channel<RawScanProgress>();
  // Resolved by the `Done` handler. Awaited after invoke so the function
  // returns only once every preceding `Batch` (sync OR async) has fired.
  // Definite-assignment assertion: the Promise constructor calls its
  // executor synchronously, so `resolveDone` is set before any consumer
  // (channel.onmessage / await donePromise) could possibly read it.
  // No `?.` needed at the call site.
  let resolveDone!: () => void;
  const donePromise = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const result: FontScanResult = {
    added: 0,
    duplicated: 0,
    reason: "natural",
  };
  // Guard against a duplicate `Done` event silently overwriting the
  // first one's counts. The Rust contract emits exactly one Done on the
  // Ok path; a future encoder bug or refactor that violates that would
  // otherwise corrupt `result` last-wins style with no signal.
  let doneReceived = false;
  channel.onmessage = (msg) => {
    if (msg.kind === "batch") {
      onBatch?.(msg.total);
    } else if (msg.kind === "done") {
      if (doneReceived) {
        console.warn("Duplicate scan Done event received; ignoring");
        return;
      }
      doneReceived = true;
      result.reason = msg.reason;
      result.added = msg.added;
      result.duplicated = msg.duplicated;
      resolveDone();
      // detach onmessage after Done, parity with the
      // error branch below. Tauri drops the channel sender on Rust-side
      // completion today, but a late-arriving Batch from a lifecycle
      // refactor would otherwise call `onBatch` on a settled UI
      // (count regression after the final `result.added` displays).
      channel.onmessage = () => {};
    } else {
      // Defense-in-depth: TypeScript narrows the union exhaustively at
      // compile time, but a Rust enum variant rename without updating
      // RawScanProgress would silently fall through here. Surface in
      // dev so future drift is visible. Log the FULL payload, not just
      // the kind tag : an object payload without a
      // `.kind` field used to log as "[object Object]" which leaked
      // no diagnostic info — the full payload reveals the actual
      // serde-emitted shape.
      console.warn("unknown ScanProgress payload:", msg);
      // forward-compat hang vector. If Rust adds a
      // new ScanProgress variant (e.g., Skipped, Paused) without
      // ALSO emitting Done at end-of-stream, the await donePromise
      // below would hang forever and freeze the modal. Defensive
      // resolveDone matches the error branch's pattern; on the
      // current wire format only Batch + Done ever arrive, so the
      // resolve is a no-op for well-formed traffic.
      //
      // (forward-compat correctness): also set
      // doneReceived = true and detach onmessage. Without these, if
      // Rust later adds a new variant emitted BEFORE Done and then
      // emits real Done, the wrapper races: unknown payload resolved
      // donePromise → await returns with stale-default result → real
      // Done arrives and mutates `result` after caller received the
      // copy. Mirrors the real-Done branch's settle-and-detach
      // posture so once we treat a payload as terminal, we commit to
      // that decision.
      doneReceived = true;
      channel.onmessage = () => {};
      resolveDone();
    }
  };
  try {
    const commandResult = await invoke<unknown>(command, { ...args, progress: channel });
    const rawDisposition =
      typeof commandResult === "string"
        ? commandResult
        : commandResult !== null && typeof commandResult === "object"
          ? (commandResult as { cacheDisposition?: unknown }).cacheDisposition
          : undefined;
    if (rawDisposition === "cached" || rawDisposition === "sessionOnly") {
      result.cacheDisposition = rawDisposition;
    }
  } catch (err) {
    // Rust returned Err — no Done was emitted, so `donePromise` is still
    // unresolved. Reset the provisional batch count UNCONDITIONALLY so
    // any caller showing "Scanned N fonts" doesn't sit alongside the
    // error message implying partial registration; the import
    // transaction has rolled back and zero fonts were committed. Callers
    // must treat onBatch(0) as a "reset signal" not just a count update.
    // Then detach the listener — Tauri drops the channel sender on Err
    // return today, but a late event slipping through (lifecycle bug,
    // async-fetch path quirk) would otherwise call onBatch after the
    // catch already resolved the UI to the error state, producing a
    // confusing 5, 7, 0, 12 sequence.
    //
    // resolve `donePromise` defensively before the
    // throw. The thrown `err` propagates out of this function before
    // the `await donePromise` line below, so today the promise's
    // unresolved state is harmless — but a future refactor that wraps
    // this invoke in retry logic (catch → log → re-invoke) or moves
    // the await earlier would otherwise hang forever. Resolving here
    // is a no-op on the current control flow and closes the latent
    // hang vector documented previously as a punchlist comment.
    onBatch?.(0);
    channel.onmessage = () => {};
    resolveDone();
    throw err;
  }
  // Rust always emits Done on the Ok path. Channel guarantees in-order
  // delivery of Batch+Done, so awaiting Done forces every async-fetched
  // progress event to drain before we report the final counts.
  await donePromise;
  return result;
}

/** Result of `expand_dropped_paths`. `truncated` surfaces when the
 *  expansion stopped at the Rust-side `MAX_RESULT_FILES` cap (5000
 *  today) so the consumer can render a banner instead of silently
 *  presenting an incomplete list. `maxFiles` carries the cap value
 *  alongside so the consumer's truncation message stays in sync with
 *  the Rust source of truth without a TS-side mirrored constant. */
export interface ExpandedPaths {
  files: string[];
  truncated: boolean;
  maxFiles: number;
}

/**
 * Expand a list of paths from a drag-drop event into a flat list of file
 * paths. Folders are walked one level deep; files pass through unchanged.
 * Filesystem-scope-denied paths, hidden entries, symlinks, and reparse
 * points are skipped on the Rust side. Returns
 * `{ files: [], truncated: false }` when nothing usable was dropped.
 */
export async function expandDroppedPaths(paths: string[]): Promise<ExpandedPaths> {
  return invoke<ExpandedPaths>("expand_dropped_paths", { paths });
}
