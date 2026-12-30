//! Symlink-safe + scope-honoring file write / copy / rename commands for
//! the GUI.
//!
//! Two reachable paths used to let a malicious or accidental symlink
//! in an attacker-influenced subtitle
//! pack could redirect Tauri's `@tauri-apps/plugin-fs` write/copy/rename
//! calls to an arbitrary destination: plain `fs::write` and the
//! plugin-fs copy/rename APIs follow reparse points, so a planted
//! shortcut named like an expected output (`video.ass`) silently
//! overwrites the target the shortcut points at.
//!
//! Initial migration moved the write/copy/rename operations onto these
//! commands, dropping the `fs:allow-write-text-file` / `-copy-file` /
//! `-rename` plugin-fs permission grants. That move also dropped the
//! `fs:scope` deny list as a side effect: the policy was tied to
//! plugin-fs callsites, not to the new commands. A compromised WebView could call
//! `safe_copy_file($HOME/.ssh/id_rsa, /tmp/leak.ass)` and then read the
//! copy through the normal subtitle reader; `safe_write_text_file`
//! could plant a file under Windows Start Menu autostart paths. The
//! current implementation closes both regressions with three layered
//! defenses, applied to BOTH source and destination on copy/rename and
//! to destination on write:
//!
//!   1. **`validate_ipc_path`** (util.rs) — Cc / BiDi / DOS-device
//!      gates. Rejects malformed paths before any fs syscall.
//!   2. **Subtitle-extension whitelist** — text writes must end with
//!      `.ass / .ssa / .srt / .vtt / .sub`, matching
//!      `read_text_detect_encoding` and the TS parser-aligned
//!      `SUBTITLE_EXTS` set. Copy/rename allows those same text
//!      extensions plus opaque file-preserving sidecars such as `.sup`, but
//!      sidecar copies/renames must preserve the sidecar extension
//!      (`.sup -> .sup`) so a binary subtitle cannot be laundered into a
//!      future text-readable `.ass`.
//!      Closes the "Start Menu autostart .desktop / .lnk" persistence
//!      class because those extensions are outside both sets.
//!   3. **App-owned `Scope::is_allowed()`** — reuses Tauri's matcher with
//!      a scope built from `capabilities/default.json`. That JSON
//!      remains the single source of truth for the deny list.
//!      Closes the "exfil credentials via copy" class because
//!      `$HOME/.ssh` and the rest of the deny list refuse on both src
//!      and dst.
//!   4. **`is_reparse_point` rejection + `create_new(true)`** —
//!      original symlink-safety defenses against TOCTOU symlink
//!      planting between the lstat and the open call.
//!
//! Tests pin the gating logic via `*_inner` helpers that take an
//! `is_allowed` closure so the Tauri command's `AppHandle` doesn't have
//! to be mocked. GUI production wraps the app-owned scope's `is_allowed`;
//! the CLI binary (`bin/cli/main.rs`) also routes its write / copy /
//! rename outputs through these helpers with a permissive `|_| true`
//! closure (CLI argv is the user's intent, so there is no
//! Tauri-side scope policy to enforce — but every other defense in the
//! chain still applies). Centralizing the defense set here means
//! future safe_io fixes auto-propagate to both binaries
//! instead of needing parallel fixes in each.

use crate::encoding::{
    read_subtitle_source_revision_inner, read_subtitle_with_encoding, ALLOWED_TEXT_EXTENSIONS,
    MAX_TEXT_SIZE,
};
use crate::util::{is_reparse_point, validate_ipc_path, validate_output_path};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

mod style_replace;

const ALLOWED_RENAME_SIDECAR_EXTENSIONS: &[&str] = &["sup"];

fn path_extension_lower(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default()
}

fn pretty_ext(ext: &str) -> String {
    if ext.is_empty() {
        "(no extension)".to_string()
    } else {
        format!(".{ext}")
    }
}

fn text_ext_allowed(ext: &str) -> bool {
    ALLOWED_TEXT_EXTENSIONS.contains(&ext)
}

fn sidecar_ext_allowed(ext: &str) -> bool {
    ALLOWED_RENAME_SIDECAR_EXTENSIONS.contains(&ext)
}

/// Include text subtitles and opaque sidecars in Rename's source protection.
pub fn is_rename_subtitle_path(path: &Path) -> bool {
    let ext = path_extension_lower(path);
    text_ext_allowed(&ext) || sidecar_ext_allowed(&ext)
}

fn check_subtitle_extension(path: &Path, label: &str) -> Result<(), String> {
    let ext = path_extension_lower(path);
    if !text_ext_allowed(&ext) {
        let allowed = ALLOWED_TEXT_EXTENSIONS.join(", ");
        return Err(format!(
            "{label} path must end with a subtitle extension; got {pretty} \
             (allowed: {allowed})",
            pretty = pretty_ext(&ext)
        ));
    }
    Ok(())
}

fn check_ass_style_extension(path: &Path, label: &str) -> Result<String, String> {
    let ext = path_extension_lower(path);
    if matches!(ext.as_str(), "ass" | "ssa") {
        return Ok(ext);
    }
    Err(format!(
        "{label} path must end with .ass or .ssa; got {}",
        pretty_ext(&ext)
    ))
}

fn check_copy_rename_extensions(src: &Path, dst: &Path) -> Result<(), String> {
    let src_ext = path_extension_lower(src);
    let dst_ext = path_extension_lower(dst);
    let src_text = text_ext_allowed(&src_ext);
    let dst_text = text_ext_allowed(&dst_ext);
    let src_sidecar = sidecar_ext_allowed(&src_ext);
    let dst_sidecar = sidecar_ext_allowed(&dst_ext);

    if src_text && dst_text {
        return Ok(());
    }

    let allowed = format!(
        "{}, {}",
        ALLOWED_TEXT_EXTENSIONS.join(", "),
        ALLOWED_RENAME_SIDECAR_EXTENSIONS.join(", ")
    );

    if !src_text && !src_sidecar {
        return Err(format!(
            "Source path must end with a subtitle extension; got {} (allowed: {allowed})",
            pretty_ext(&src_ext)
        ));
    }
    if !dst_text && !dst_sidecar {
        return Err(format!(
            "Destination path must end with a subtitle extension; got {} (allowed: {allowed})",
            pretty_ext(&dst_ext)
        ));
    }

    if src_sidecar && dst_sidecar && src_ext == dst_ext {
        return Ok(());
    }

    Err(format!(
        "Sidecar subtitle copy/rename must preserve the sidecar extension; got source {} and destination {}",
        pretty_ext(&src_ext),
        pretty_ext(&dst_ext)
    ))
}

fn check_output_probe_extension(path: &Path, label: &str) -> Result<(), String> {
    let ext = path_extension_lower(path);
    if text_ext_allowed(&ext) || sidecar_ext_allowed(&ext) {
        return Ok(());
    }

    let allowed = format!(
        "{}, {}",
        ALLOWED_TEXT_EXTENSIONS.join(", "),
        ALLOWED_RENAME_SIDECAR_EXTENSIONS.join(", ")
    );
    Err(format!(
        "{label} path must end with a subtitle extension; got {pretty} \
         (allowed: {allowed})",
        pretty = pretty_ext(&ext)
    ))
}
fn check_scope_allows(
    is_allowed: &impl Fn(&Path) -> bool,
    path: &Path,
    label: &str,
) -> Result<(), String> {
    if !is_allowed(path) {
        return Err(format!(
            "{label} path is denied by the application's filesystem scope \
             policy: {}",
            path.display()
        ));
    }
    Ok(())
}

struct ResolvedScopePath {
    path: PathBuf,
    terminal_reparse_parent: Option<PathBuf>,
}

fn scope_resolved_path(path: &Path, label: &str) -> Result<ResolvedScopePath, String> {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()
            .map_err(|e| format!("Failed to resolve current directory for {label}: {e}"))?
            .join(path)
    };

    let mut existing = absolute.as_path();
    let mut missing = Vec::new();
    loop {
        match fs::symlink_metadata(existing) {
            Ok(_) => break,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                let file_name = existing.file_name().ok_or_else(|| {
                    format!(
                        "Cannot resolve {label} path for filesystem scope policy: {}",
                        path.display()
                    )
                })?;
                missing.push(file_name.to_os_string());
                existing = existing.parent().ok_or_else(|| {
                    format!(
                        "Cannot resolve {label} path for filesystem scope policy: {}",
                        path.display()
                    )
                })?;
            }
            Err(e) => {
                return Err(format!(
                    "Failed to stat {label} path for filesystem scope policy: {e}"
                ));
            }
        }
    }

    let mut terminal_reparse_parent = None;
    let mut resolved = match existing.canonicalize() {
        Ok(resolved) => resolved,
        Err(e)
            if e.kind() == std::io::ErrorKind::NotFound
                && missing.is_empty()
                && is_reparse_point(existing) =>
        {
            // A terminal dangling symlink / reparse point occupies the output
            // slot even though its target cannot be canonicalized. Resolve the
            // parent instead so scope checks still see through any live alias
            // ancestors, then append the link's own filename without following
            // its missing target.
            let parent = existing.parent().ok_or_else(|| {
                format!(
                    "Cannot resolve {label} path for filesystem scope policy: {}",
                    path.display()
                )
            })?;
            let file_name = existing.file_name().ok_or_else(|| {
                format!(
                    "Cannot resolve {label} path for filesystem scope policy: {}",
                    path.display()
                )
            })?;
            let mut resolved_parent = parent.canonicalize().map_err(|parent_error| {
                format!(
                    "Failed to resolve {label} parent for filesystem scope policy: {parent_error}"
                )
            })?;
            terminal_reparse_parent = Some(resolved_parent.clone());
            resolved_parent.push(file_name);
            resolved_parent
        }
        Err(e) => {
            return Err(format!(
                "Failed to resolve {label} path for filesystem scope policy: {e}"
            ));
        }
    };
    for component in missing.iter().rev() {
        resolved.push(component);
    }
    Ok(ResolvedScopePath {
        path: resolved,
        terminal_reparse_parent,
    })
}

fn check_scope_allows_resolved(
    is_allowed: &impl Fn(&Path) -> bool,
    path: &Path,
    label: &str,
) -> Result<(), String> {
    let resolved = scope_resolved_path(path, label)?;
    check_resolved_scope_path(is_allowed, &resolved, label)
}

fn check_resolved_scope_path(
    is_allowed: &impl Fn(&Path) -> bool,
    resolved: &ResolvedScopePath,
    label: &str,
) -> Result<(), String> {
    // Tauri's scope helper follows a terminal symlink before matching policy.
    // For a dangling relative target that can discard the canonical parent, so
    // explicitly check the parent captured by the no-follow fallback first.
    if let Some(parent) = &resolved.terminal_reparse_parent {
        check_scope_allows(is_allowed, parent, label)?;
    }
    check_scope_allows(is_allowed, &resolved.path, label)
}

fn ensure_parent_dir(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            // include the parent path in the
            // error so the user can identify which directory failed.
            // Previously a permission / quota / read-only-fs failure
            // surfaced as "Failed to create output directory:
            // <generic os error>" with no actionable signal. Path
            // bytes flow operationally here; downstream callers
            // (CLI's `emit_file_report`, GUI's IPC error path) launder
            // BiDi / control characters at the print boundary via
            // `sanitize_for_display` / `stripUnicodeControls`, so
            // including the raw `parent.display()` here doesn't reopen
            // the sanitize-vs-operational concern.
            fs::create_dir_all(parent).map_err(|e| {
                format!(
                    "Failed to create output directory {}: {e}",
                    parent.display()
                )
            })?;
        }
    }
    Ok(())
}

/// Inspect an existing destination without mutating it. Returns true for a
/// replaceable ordinary file and false when the path is absent.
fn inspect_existing_destination(path: &Path, overwrite: bool) -> Result<bool, String> {
    // `symlink_metadata` (= lstat) returns the link's own metadata
    // without following it. Path::exists() follows symlinks on Unix
    // and would return false for a dangling shortcut, which is the
    // exact regression case: the chain CLI write path used to bypass
    // this check before the shared safe_io helper owned it.
    //
    // The back-to-back syscalls
    // (`symlink_metadata` returning `meta` here, then `is_reparse_point`
    // calling `symlink_metadata` again) look redundant
    // — `meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT` would
    // answer from the already-fetched `meta`. Kept deliberately for
    // call-shape parity with the other `is_reparse_point` usages in
    // this file and across the codebase
    // (`dropzone.rs::walk_one_level` documents the same trade-off).
    // Centralizing into a `is_reparse_point_from_meta`
    // helper would touch 6+ sites with no measurable perf win on a
    // failure-path syscall pattern.
    match fs::symlink_metadata(path) {
        Ok(meta) => {
            if is_reparse_point(path) {
                return Err(format!(
                    "Refusing to overwrite a symlink / junction at the destination: {}",
                    path.display()
                ));
            }
            // Explicit directory check before
            // `fs::remove_file`. Previously a destination that
            // happened to be a directory propagated through
            // `remove_file` as
            // an opaque "Failed to remove existing destination:
            // Access is denied" — users
            // received a permission-shaped error for a structural
            // mismatch. Surface it with a clearer message that
            // names what the caller actually expected (a file).
            if meta.is_dir() {
                return Err(format!(
                    "Destination is a directory; expected a file: {}",
                    path.display()
                ));
            }
            if !overwrite {
                return Err(format!(
                    "Destination already exists (overwrite not enabled): {}",
                    path.display()
                ));
            }
            Ok(true)
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(format!("Failed to stat destination path: {e}")),
    }
}

/// Remove a destination that already exists, after rejecting any
/// reparse-point destination. Symlinks/junctions never overwrite — even when
/// `overwrite=true`, the caller is asked to clear the shortcut manually.
fn clear_existing_destination(path: &Path, overwrite: bool) -> Result<(), String> {
    if !inspect_existing_destination(path, overwrite)? {
        return Ok(());
    }

    // Re-check immediately before deletion to narrow the window in which an
    // ordinary destination could be replaced by a reparse point.
    if is_reparse_point(path) {
        log::warn!(
            "Refusing to overwrite reparse point at remove-time: {}",
            path.display()
        );
        return Err(format!(
            "Refusing to overwrite a symlink / junction at the destination (race-time detection): {}",
            path.display()
        ));
    }
    fs::remove_file(path).map_err(|e| format!("Failed to remove existing destination: {e}"))
}

/// Reject a source that is itself a symlink / junction. Caller's
/// intent is "operate on this file"; if the file is actually a
/// shortcut, the resolved target may be a sensitive file outside the
/// user-selected workflow scope.
fn reject_reparse_source(path: &Path, label: &str) -> Result<(), String> {
    if is_reparse_point(path) {
        return Err(format!(
            "Refusing to {label} from a symlink / junction: {}",
            path.display()
        ));
    }
    Ok(())
}

/// Reject when the destination resolves to the same on-disk file as
/// the source. Canonicalize resolves filesystem aliases before comparison,
/// including case aliases such as `Episode.ass` and `episode.ass`.
/// Without this gate,
/// removing/replacing dst would therefore operate on src itself under
/// filesystem-level case-folding. Both paths must canonicalize for the check
/// to fire; a not-yet-existing dst (normal rename to a new name)
/// returns Ok here and the downstream existence checks proceed.
///
/// Hardlinks are intentionally out of scope : two
/// hardlinks to the same inode canonicalize to distinct paths because
/// canonicalize() only resolves symlinks, not hardlink aliases. A
/// rename through one hardlink to another succeeds — net data loss
/// is zero (the file remains accessible via the original hardlink)
/// but the in-place rename semantics break in a way this gate doesn't
/// catch. Detecting hardlinks would require platform-specific
/// `MetadataExt::dev()/ino()` (Unix) and `GetFileInformationByHandle`
/// (Windows). Bounded to local-user filesystem access; fan-sub subtitle
/// workflows don't use hardlinks. Revisit if the threat model shifts to multi-tool
/// pipelines that pre-link files.
///
/// Mixed canonicalize-result cases : when EITHER src
/// OR dst canonicalize-fails (e.g., dst doesn't yet exist, which is
/// the common "rename to a new name" case), this helper returns Ok
/// and the downstream destination inspection plus `fs::rename` / `fs::copy`
/// chain takes over. Mixed-Ok-Err is symmetric with
/// both-Err: the gate only fires when both sides resolve. The
/// `fs::rename` /  `fs::copy` calls will surface a focused error if
/// the side that canonicalize-failed turns out to be the problem,
/// so the predictable downstream failure is the contract.
fn reject_same_canonical_path(src: &Path, dst: &Path) -> Result<(), String> {
    if let (Ok(src_canon), Ok(dst_canon)) = (src.canonicalize(), dst.canonicalize()) {
        if src_canon == dst_canon {
            return Err(format!(
                "Refusing to operate: source and destination resolve to the same file on disk: {}",
                src.display()
            ));
        }
    }
    Ok(())
}

/// Atomically create a new file at `path` and write `content` to it.
/// `create_new(true)` is the OS-level guard against following a planted
/// symlink between the prior existence check and the open call.
///
/// **Partial-write durability trade-off (accepted).** When
/// `overwrite=true`, the upstream `clear_existing_destination` removes
/// the prior file BEFORE `create_new_and_write_bytes` is called. If
/// `write_all` then fails (disk full mid-write, drive eject, antivirus
/// quarantine, power loss), the destination is left as a partial file
/// while the user's prior data is already gone — they get the error
/// but no recovery path. A tmp-file + atomic-rename pattern would
/// close this gap, but this desktop app's current scope accepts the
/// simpler shape: generated subtitle text outputs are capped at 50 MiB by
/// `MAX_TEXT_SIZE`, local disks are reliable, and the user can rerun the
/// conversion. Don't refactor to tmp+rename without
/// re-checking the scope — the create_new gate ABOVE is load-bearing
/// against symlink races; a naive `fs::write` to a tmp path would
/// need the same gate transplanted onto the tmp file.
fn write_new_file_bytes(path: &Path, content: &[u8], sync: bool) -> Result<(), String> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| format!("Failed to create destination: {e}"))?;

    // Keep a partial create-new file if write_all fails. Deleting by pathname
    // after closing would race with another process replacing that pathname,
    // which could make error cleanup delete a file we did not create.
    file.write_all(content)
        .map_err(|error| partial_output_error("write destination", &error))?;
    if sync {
        file.sync_all()
            .map_err(|error| partial_output_error("flush destination", &error))?;
    }
    Ok(())
}

fn create_new_and_write_bytes(path: &Path, content: &[u8]) -> Result<(), String> {
    write_new_file_bytes(path, content, false)
}

fn partial_output_error(action: &str, error: &std::io::Error) -> String {
    format!("Failed to {action}; a partial output may remain: {error}")
}

fn check_plain_text_size(content_len: usize) -> Result<(), String> {
    if content_len > MAX_TEXT_SIZE as usize {
        return Err("Subtitle content exceeds the 50 MB limit".to_string());
    }
    Ok(())
}

fn create_new_and_write_bytes_exclusive(path: &Path, content: &[u8]) -> Result<(), String> {
    write_new_file_bytes(path, content, true)
}

fn decodes_exactly(
    encoding: &'static encoding_rs::Encoding,
    mut bytes: &[u8],
    mut expected: &str,
) -> bool {
    use encoding_rs::DecoderResult;
    let mut decoder = encoding.new_decoder_without_bom_handling();
    let mut buffer = [0u8; 8192];
    loop {
        let (result, read, written) =
            decoder.decode_to_utf8_without_replacement(bytes, &mut buffer, true);
        if !expected.as_bytes().starts_with(&buffer[..written])
            || !expected.is_char_boundary(written)
        {
            return false;
        }
        expected = &expected[written..];
        bytes = &bytes[read..];
        match result {
            DecoderResult::InputEmpty => return expected.is_empty() && bytes.is_empty(),
            DecoderResult::Malformed(..) => return false,
            DecoderResult::OutputFull => {}
        }
    }
}

fn encode_text_preserving_source(
    content: &str,
    encoding_id: &str,
    had_bom: bool,
) -> Result<Vec<u8>, String> {
    // Bound the IPC string before allocating another encoded buffer; the
    // final encoded byte count is checked too.
    // A single-byte legacy source can expand to three UTF-8 bytes per input
    // byte after decoding. Style edits add only bounded family/size fields,
    // so 4x is a conservative allocation ceiling while the encoded output
    // remains capped at the original 50 MiB file ceiling below.
    const MAX_STYLE_EDIT_UTF8_CONTENT: usize = (MAX_TEXT_SIZE as usize) * 4;
    if content.len() > MAX_STYLE_EDIT_UTF8_CONTENT {
        return Err("Edited subtitle content exceeds the 200 MB text limit".to_string());
    }

    let bom: &[u8] = if had_bom {
        match encoding_id {
            "UTF-8" => &[0xEF, 0xBB, 0xBF],
            "UTF-16LE" => &[0xFF, 0xFE],
            "UTF-16BE" => &[0xFE, 0xFF],
            _ => return Err("Only Unicode source encodings may carry a BOM".to_string()),
        }
    } else {
        &[]
    };

    // encoding_rs intentionally has no UTF-16 encoder: WHATWG text
    // encoding treats UTF-16 labels as decode-only and emits UTF-8 when
    // asked to encode. Preserve UTF-16 explicitly so a BOM is never paired
    // with UTF-8 payload bytes.
    let encoded = match encoding_id {
        "UTF-16LE" => content
            .encode_utf16()
            .flat_map(u16::to_le_bytes)
            .collect::<Vec<_>>(),
        "UTF-16BE" => content
            .encode_utf16()
            .flat_map(u16::to_be_bytes)
            .collect::<Vec<_>>(),
        _ => {
            let encoding =
                encoding_rs::Encoding::for_label(encoding_id.as_bytes()).ok_or_else(|| {
                    "Source encoding is not supported for lossless output".to_string()
                })?;
            if encoding.name() != encoding_id {
                return Err("Source encoding identifier is not canonical".to_string());
            }
            let (encoded, _, had_errors) = encoding.encode(content);
            // Some legacy mappings (e.g. Shift_JIS U+00A5 -> 0x5C) succeed
            // without an error but decode to different characters.
            if had_errors
                || (encoding != encoding_rs::UTF_8 && !decodes_exactly(encoding, &encoded, content))
            {
                return Err(format!(
                    "The edited text cannot be represented in the original {encoding_id} encoding without changing characters. Choose UTF-8 output."
                ));
            }
            encoded.into_owned()
        }
    };

    let output_len = bom
        .len()
        .checked_add(encoded.len())
        .ok_or_else(|| "Edited subtitle size overflow".to_string())?;
    if output_len > MAX_TEXT_SIZE as usize {
        return Err("Encoded output exceeds the 50 MB subtitle limit".to_string());
    }

    let mut output = Vec::with_capacity(output_len);
    output.extend_from_slice(bom);
    output.extend_from_slice(&encoded);
    Ok(output)
}

// ── Inner helpers (testable without an AppHandle) ────────────────

// no top-of-function `is_reparse_point` re-check
// for safe_write_text_file_inner, unlike safe_copy_file_inner and
// safe_rename_file_inner which re-check before the final fs syscall.
// The asymmetry is intentional: write's atomic guarantee comes from
// `OpenOptions::create_new(true)` in `create_new_and_write_bytes` — a
// direct Windows `CREATE_NEW` open that refuses to
// follow a planted symlink at the destination regardless of whether
// the path was a reparse point when `clear_existing_destination`
// observed it. Copy / rename have no equivalent atomic primitive for
// the source side (open is `read-only`, no exclusive-create) or for
// the rename destination (`fs::rename` is not symlink-aware on
// Windows cross-volume), so they need the late re-check; write
// doesn't. Putting one here would be redundant defense without
// closing a real window.
pub fn safe_output_path_exists_inner(
    path: &str,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<bool, String> {
    validate_output_path(path, "Output")?;
    let path_ref = Path::new(path);
    // Only the existence probe accepts a backup suffix. It grants no
    // permission to read, copy, rename or write arbitrary .bak files.
    if !style_replace::is_backup_path(path_ref) {
        check_output_probe_extension(path_ref, "Output")?;
    }
    check_scope_allows(&is_allowed, path_ref, "Output")?;
    check_scope_allows_resolved(&is_allowed, path_ref, "Output")?;

    // Use symlink_metadata instead of Path::exists so an output-slot
    // symlink or junction, including a dangling one, still counts as an
    // occupied destination during overwrite preflight.
    match fs::symlink_metadata(path_ref) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(format!("Failed to check output path existence: {e}")),
    }
}
/// Resolve a bounded batch before overwrite consent, including existing parent
/// aliases. This is a read-only snapshot, not a guard against later path swaps.
pub fn safe_find_selected_input_conflicts_inner(
    input_paths: &[String],
    output_paths: &[String],
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<Vec<String>, String> {
    find_input_conflicts(input_paths, output_paths, false, is_allowed)
}

fn find_input_conflicts(
    input_paths: &[String],
    output_paths: &[String],
    replacing_style_sources: bool,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<Vec<String>, String> {
    let limit = crate::dropzone::MAX_RESULT_FILES;
    if input_paths.len() > limit || output_paths.len() > limit {
        return Err(format!(
            "Selected-input conflict check accepts at most {limit} inputs and {limit} outputs"
        ));
    }
    if output_paths.is_empty() {
        return Ok(Vec::new());
    }

    let mut selected = HashSet::with_capacity(input_paths.len());
    let mut visited_inputs = HashSet::new();
    for input in input_paths {
        if !visited_inputs.insert(input) {
            continue;
        }
        validate_ipc_path(input, "Selected input")?;
        let path = Path::new(input);
        check_output_probe_extension(path, "Selected input")?;
        check_scope_allows(&is_allowed, path, "Selected input")?;
        // A missing or inaccessible source cannot supply a reliable identity;
        // abort preparation instead of silently dropping it from protection.
        let canonical = path.canonicalize().map_err(|error| {
            format!(
                "Failed to resolve selected input {}: {error}",
                path.display()
            )
        })?;
        check_scope_allows(&is_allowed, &canonical, "Selected input")?;
        let metadata = fs::metadata(&canonical)
            .map_err(|error| format!("Failed to inspect selected input: {error}"))?;
        if !metadata.is_file() {
            return Err(format!(
                "Selected input is not a regular file: {}",
                path.display()
            ));
        }
        selected.insert(canonical);
    }

    let mut conflicts = HashSet::new();
    let mut replacements = HashMap::new();
    let mut visited_outputs = HashSet::new();
    for output in output_paths {
        if !visited_outputs.insert(output) {
            if replacing_style_sources {
                conflicts.insert(output);
            }
            continue;
        }
        validate_output_path(output, "Output")?;
        let path = Path::new(output);
        if replacing_style_sources {
            check_ass_style_extension(path, "Source")?;
        } else {
            check_output_probe_extension(path, "Output")?;
        }
        check_scope_allows(&is_allowed, path, "Output")?;
        match path.canonicalize() {
            Ok(canonical) => {
                check_scope_allows(&is_allowed, &canonical, "Output")?;
                if selected.contains(&canonical) {
                    conflicts.insert(output);
                } else if replacing_style_sources {
                    // Each destination is itself a loaded source. Block both
                    // rows when different paths point to the same subtitle.
                    if let Some(previous) = replacements.insert(canonical, output) {
                        conflicts.insert(previous);
                        conflicts.insert(output);
                    }
                }
            }
            Err(error)
                if !replacing_style_sources && error.kind() == std::io::ErrorKind::NotFound =>
            {
                check_scope_allows_resolved(&is_allowed, path, "Output")?;
            }
            Err(error) => return Err(format!("Failed to resolve output path: {error}")),
        }
    }
    Ok(output_paths
        .iter()
        .filter(|output| conflicts.remove(*output))
        .cloned()
        .collect())
}

pub fn safe_write_text_file_inner(
    path: &str,
    content: &str,
    overwrite: bool,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    validate_output_path(path, "Output")?;
    let path_ref = Path::new(path);
    check_subtitle_extension(path_ref, "Output")?;
    check_scope_allows(&is_allowed, path_ref, "Output")?;
    check_scope_allows_resolved(&is_allowed, path_ref, "Output")?;
    check_plain_text_size(content.len())?;
    ensure_parent_dir(path_ref)?;
    clear_existing_destination(path_ref, overwrite)?;
    create_new_and_write_bytes(path_ref, content.as_bytes())
}

/// Create a new ASS/SSA style-edit output while preserving the source
/// encoding and refusing a stale preview. The expected revision is SHA-256
/// over the exact bytes returned by the earlier encoding-aware read.
pub fn safe_write_style_edit_output_inner(
    source_path: &str,
    expected_revision: &str,
    output_path: &str,
    content: &str,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    write_style_edit_with_encoding(
        source_path,
        expected_revision,
        output_path,
        content,
        &StyleEncodingOptions::default(),
        is_allowed,
    )
}

#[derive(Default, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StyleEncodingOptions {
    pub input_encoding: Option<String>,
    pub utf8_output: bool,
}

/// Absence always means a new sibling, including for all CLI writes.
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StyleReplacement {
    WithBackup,
    WithoutBackup,
}

impl StyleEncodingOptions {
    pub fn validate_output(
        &self,
        content: &str,
        source_encoding: &str,
        had_bom: bool,
    ) -> Result<(), String> {
        self.encode(content, source_encoding, had_bom).map(drop)
    }

    fn encode(
        &self,
        content: &str,
        source_encoding: &str,
        had_bom: bool,
    ) -> Result<Vec<u8>, String> {
        if self.utf8_output {
            encode_text_preserving_source(content, "UTF-8", false)
        } else {
            encode_text_preserving_source(content, source_encoding, had_bom)
        }
    }
}

pub fn write_style_edit_with_encoding(
    source_path: &str,
    expected_revision: &str,
    output_path: &str,
    content: &str,
    options: &StyleEncodingOptions,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    write_style_edit(
        source_path,
        expected_revision,
        output_path,
        content,
        options,
        None,
        is_allowed,
    )
}

fn write_style_edit(
    source_path: &str,
    expected_revision: &str,
    output_path: &str,
    content: &str,
    options: &StyleEncodingOptions,
    replacement: Option<StyleReplacement>,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    if expected_revision.len() != 64
        || !expected_revision
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("Invalid source revision".to_string());
    }

    validate_ipc_path(source_path, "Source")?;
    validate_output_path(output_path, "Output")?;
    let source_ref = Path::new(source_path);
    let output_ref = Path::new(output_path);
    let source_ext = check_ass_style_extension(source_ref, "Source")?;
    let output_ext = check_ass_style_extension(output_ref, "Output")?;
    if source_ext != output_ext {
        return Err("Style-edit output must preserve the source .ass/.ssa extension".to_string());
    }
    if replacement.is_some() {
        if source_path != output_path || !source_ref.is_absolute() {
            return Err(
                "Replacement requires the exact absolute source path as output".to_string(),
            );
        }
        reject_reparse_source(source_ref, "replace")?;
    } else {
        if source_ref == output_ref {
            return Err("Style-edit output must not be the source file".to_string());
        }
        // Catch case-only or separator/spelling aliases before exclusive creation.
        reject_same_canonical_path(source_ref, output_ref)?;
    }

    let source_parent = source_ref
        .parent()
        .ok_or_else(|| "Source subtitle has no parent directory".to_string())?
        .canonicalize()
        .map_err(|e| format!("Failed to resolve source directory: {e}"))?;
    let output_parent = output_ref
        .parent()
        .ok_or_else(|| "Output subtitle has no parent directory".to_string())?
        .canonicalize()
        .map_err(|e| format!("Failed to resolve output directory: {e}"))?;
    if source_parent != output_parent {
        return Err("Style-edit output must be a sibling of the source file".to_string());
    }

    check_scope_allows(&is_allowed, output_ref, "Output")?;
    check_scope_allows_resolved(&is_allowed, output_ref, "Output")?;

    let source =
        read_subtitle_with_encoding(source_path, options.input_encoding.as_deref(), &is_allowed)?;
    if source.lossy {
        return Err(
            "Source decoding was lossy; refusing to write an irreversible edit".to_string(),
        );
    }
    if source.source_revision != expected_revision.to_ascii_lowercase() {
        return Err(
            "Source changed after preview; review the file again before writing".to_string(),
        );
    }

    let bytes = options.encode(content, &source.encoding_id, source.had_bom)?;
    let original_len = source.source_byte_length;
    drop(source);
    let original = if let Some(mode) = replacement {
        Some((style_replace::lock_original(source_ref)?, mode))
    } else {
        None
    };
    let final_revision = read_subtitle_source_revision_inner(source_path, &is_allowed)?;
    if final_revision != expected_revision.to_ascii_lowercase() {
        return Err(
            "Source changed after preview; review the file again before writing".to_string(),
        );
    }
    // Encoding may be relatively expensive at the 200 MiB decoded-content
    // boundary. Narrow the source/ancestor swap window before the exclusive
    // destination open by repeating the authoritative path and revision
    // checks after that work.
    let final_source_parent = source_ref
        .parent()
        .ok_or_else(|| "Source subtitle has no parent directory".to_string())?
        .canonicalize()
        .map_err(|e| format!("Failed to re-resolve source directory: {e}"))?;
    let final_output_parent = output_ref
        .parent()
        .ok_or_else(|| "Output subtitle has no parent directory".to_string())?
        .canonicalize()
        .map_err(|e| format!("Failed to re-resolve output directory: {e}"))?;
    if final_source_parent != final_output_parent || final_source_parent != source_parent {
        return Err("Style-edit source or output directory changed before writing".to_string());
    }
    check_scope_allows(&is_allowed, output_ref, "Output")?;
    check_scope_allows_resolved(&is_allowed, output_ref, "Output")?;
    if let Some((original, mode)) = original {
        return style_replace::replace(
            original,
            original_len,
            mode,
            source_path,
            &source_parent,
            &bytes,
            &is_allowed,
        );
    }
    create_new_and_write_bytes_exclusive(output_ref, &bytes)
}

/// File-preserving copies intentionally have no decoded-text size cap: they
/// stream bytes and also support opaque subtitle sidecars such as `.sup`.
/// The source is opened and confirmed to be a regular file before an existing
/// destination is removed. Once copying begins, a destination write failure can
/// still leave a partial file; the source remains intact so the user can retry.
pub fn safe_copy_file_inner(
    src: &str,
    dst: &str,
    overwrite: bool,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    validate_ipc_path(src, "Source")?;
    validate_output_path(dst, "Destination")?;
    let src_ref = Path::new(src);
    let dst_ref = Path::new(dst);
    check_copy_rename_extensions(src_ref, dst_ref)?;
    check_scope_allows(&is_allowed, src_ref, "Source")?;
    check_scope_allows(&is_allowed, dst_ref, "Destination")?;
    check_scope_allows_resolved(&is_allowed, src_ref, "Source")?;
    check_scope_allows_resolved(&is_allowed, dst_ref, "Destination")?;
    reject_reparse_source(src_ref, "copy")?;
    reject_same_canonical_path(src_ref, dst_ref)?;
    ensure_parent_dir(dst_ref)?;

    // Re-check `is_reparse_point` immediately before `File::open` to narrow the
    // TOCTOU window where an
    // attacker could swap the source for a symlink between
    // `reject_reparse_source` (above) and the open below. Mirrors the
    // pattern `encoding.rs::read_text_detect_encoding` already
    // applies (stat-time re-check after canonicalize) — same race,
    // same fix shape. Bounded by the same single-user trust model;
    // re-check is cheap (one syscall) and parallels the symmetric
    // scrub already enforced on the read side.
    if is_reparse_point(src_ref) {
        log::warn!(
            "Refusing to copy possible symlink / junction at open-time: {}",
            src_ref.display()
        );
        return Err("Refusing to copy symlink / junction (race-time detection)".to_string());
    }

    let mut source = fs::File::open(src_ref).map_err(|e| format!("Failed to open source: {e}"))?;
    let source_metadata = source
        .metadata()
        .map_err(|e| format!("Failed to inspect opened source: {e}"))?;
    if !source_metadata.is_file() {
        return Err(format!(
            "Source is not a regular file: {}",
            src_ref.display()
        ));
    }

    // Only after the source is ready do we remove an existing destination.
    // Missing, locked, or directory-shaped sources must never destroy the old
    // destination before the copy has even started.
    clear_existing_destination(dst_ref, overwrite)?;
    let mut destination = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(dst_ref)
        .map_err(|e| format!("Failed to create destination: {e}"))?;
    std::io::copy(&mut source, &mut destination)
        .map(|_| ())
        .map_err(|error| partial_output_error("copy file", &error))
}

/// File-preserving renames intentionally have no decoded-text size cap: they
/// move filesystem entries and also support opaque subtitle sidecars such as
/// `.sup`.
pub fn safe_rename_file_inner(
    src: &str,
    dst: &str,
    overwrite: bool,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), String> {
    safe_rename_file_inner_with_rename(src, dst, overwrite, is_allowed, |source, destination| {
        if overwrite {
            fs::rename(source, destination)
        } else {
            rename_without_overwrite(source, destination)
        }
    })
}

fn windows_rename_path(path: &Path) -> std::io::Result<Vec<u16>> {
    use std::os::windows::ffi::OsStrExt;

    // Normalize without resolving links. Long paths require the extended
    // namespace when calling Win32 directly, independent of process opt-in.
    let absolute = std::path::absolute(path)?;
    let wide: Vec<u16> = absolute.as_os_str().encode_wide().collect();
    if wide.contains(&0) {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidInput,
            "Path contains NUL",
        ));
    }
    let mut wide = if wide.len() >= 260 && !wide.starts_with(&[92, 92, 63, 92]) {
        if wide.starts_with(&[92, 92]) {
            r"\\?\UNC\"
                .encode_utf16()
                .chain(wide[2..].iter().copied())
                .collect()
        } else {
            r"\\?\".encode_utf16().chain(wide).collect()
        }
    } else {
        wide
    };
    wide.push(0);
    Ok(wide)
}

fn rename_without_overwrite(source: &Path, destination: &Path) -> std::io::Result<()> {
    move_file_windows(source, destination, false)
}

fn move_file_windows(source: &Path, destination: &Path, replace: bool) -> std::io::Result<()> {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn MoveFileExW(existing: *const u16, new: *const u16, flags: u32) -> i32;
    }
    let source = windows_rename_path(source)?;
    let destination = windows_rename_path(destination)?;
    const MOVEFILE_REPLACE_EXISTING: u32 = 1;
    const MOVEFILE_WRITE_THROUGH: u32 = 8;
    let flags = if replace {
        MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH
    } else {
        0
    };
    // Both buffers are NUL-terminated and live through the call. Neither mode
    // permits a cross-volume copy/delete fallback. Zero forbids replacement.
    if unsafe { MoveFileExW(source.as_ptr(), destination.as_ptr(), flags) } == 0 {
        Err(std::io::Error::last_os_error())
    } else {
        Ok(())
    }
}

fn safe_rename_file_inner_with_rename(
    src: &str,
    dst: &str,
    overwrite: bool,
    is_allowed: impl Fn(&Path) -> bool,
    rename_file: impl FnOnce(&Path, &Path) -> std::io::Result<()>,
) -> Result<(), String> {
    validate_ipc_path(src, "Source")?;
    validate_output_path(dst, "Destination")?;
    let src_ref = Path::new(src);
    let dst_ref = Path::new(dst);
    check_copy_rename_extensions(src_ref, dst_ref)?;
    check_scope_allows(&is_allowed, src_ref, "Source")?;
    check_scope_allows(&is_allowed, dst_ref, "Destination")?;
    check_scope_allows_resolved(&is_allowed, src_ref, "Source")?;
    check_scope_allows_resolved(&is_allowed, dst_ref, "Destination")?;
    reject_reparse_source(src_ref, "rename")?;
    let source_metadata = fs::symlink_metadata(src_ref)
        .map_err(|error| format!("Failed to inspect rename source: {error}"))?;
    if !source_metadata.is_file() {
        return Err("Source is not a regular file; refusing to rename it".to_string());
    }
    reject_same_canonical_path(src_ref, dst_ref)?;
    ensure_parent_dir(dst_ref)?;
    // Keep an ordinary existing destination in place until the OS performs the
    // rename. A cross-volume, permission, or sharing failure must not destroy
    // the user's prior destination.
    inspect_existing_destination(dst_ref, overwrite)?;

    // Re-check `is_reparse_point` immediately before `fs::rename` for
    // parity with `safe_copy_file_inner`'s open-time re-check.
    // Regardless of platform rename semantics, this helper's contract
    // is that a reparse-point source never reaches the final move
    // operation. The extra syscall keeps the source side aligned with
    // the copy path after any late swap.
    if is_reparse_point(src_ref) {
        log::warn!(
            "Refusing to rename possible symlink / junction at rename-time: {}",
            src_ref.display()
        );
        return Err("Refusing to rename symlink / junction (race-time detection)".to_string());
    }
    // Keep explicit reparse rejection for overwrite=true too; no-overwrite
    // additionally rejects every late-created destination in the OS operation.
    if is_reparse_point(dst_ref) {
        log::warn!(
            "Refusing to rename to possible symlink / junction at rename-time: {}",
            dst_ref.display()
        );
        return Err(
            "Refusing to rename to symlink / junction destination (race-time detection)"
                .to_string(),
        );
    }

    rename_file(src_ref, dst_ref).map_err(|e| format!("Failed to rename file: {e}"))
}

// ── Blocking command implementations ───────────────────────────
// Async Tauri wrappers live in `ipc_commands`; keeping all scope resolution
// and filesystem work here lets the CLI/tests reuse the same exact behavior.

/// Check whether an output path already exists before a GUI overwrite
/// preflight. Covers subtitle outputs, rename-only sidecars and style backups.
pub fn safe_output_path_exists(app: tauri::AppHandle, path: String) -> Result<bool, String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    safe_output_path_exists_inner(&path, move |p| scope.is_allowed(p))
}
pub fn safe_find_selected_input_conflicts(
    app: tauri::AppHandle,
    input_paths: Vec<String>,
    output_paths: Vec<String>,
    replacing_style_sources: bool,
) -> Result<Vec<String>, String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    find_input_conflicts(
        &input_paths,
        &output_paths,
        replacing_style_sources,
        move |p| scope.is_allowed(p),
    )
}

/// Write a text file safely. Layered defenses: scope deny enforcement,
/// subtitle-extension whitelist, symlink rejection on destination,
/// atomic `create_new(true)` open.
pub fn safe_write_text_file(
    app: tauri::AppHandle,
    path: String,
    content: String,
    overwrite: bool,
) -> Result<(), String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    safe_write_text_file_inner(&path, &content, overwrite, move |p| scope.is_allowed(p))
}

/// The GUI can explicitly opt in to replacing the exact previewed source.
/// All other writes, including the CLI, require a new sibling file.
pub fn safe_write_style_edit_output(
    app: tauri::AppHandle,
    source_path: String,
    expected_revision: String,
    output_path: String,
    content: String,
    encoding_options: Option<StyleEncodingOptions>,
    replacement: Option<StyleReplacement>,
) -> Result<(), String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    write_style_edit(
        &source_path,
        &expected_revision,
        &output_path,
        &content,
        &encoding_options.unwrap_or_default(),
        replacement,
        move |path| scope.is_allowed(path),
    )
}

/// Copy `src` to `dst` safely. Both endpoints pass the same gates as
/// `safe_write_text_file`'s destination; source is additionally
/// reparse-point-rejected (a symlinked input would otherwise resolve
/// to e.g. `~/.ssh/id_rsa` and copy its bytes as if they were a
/// subtitle).
pub fn safe_copy_file(
    app: tauri::AppHandle,
    src: String,
    dst: String,
    overwrite: bool,
) -> Result<(), String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    safe_copy_file_inner(&src, &dst, overwrite, move |p| scope.is_allowed(p))
}

/// Rename / move `src` to `dst` safely. Same gating as `safe_copy_file`.
/// `fs::rename` is atomic when the platform supports the requested move;
/// unsupported moves fail without pre-deleting an existing destination. Both
/// endpoints are reparse-checked before the final call so planted shortcuts
/// fail shut.
pub fn safe_rename_file(
    app: tauri::AppHandle,
    src: String,
    dst: String,
    overwrite: bool,
) -> Result<(), String> {
    let scope = crate::fs_policy::app_fs_scope(&app)?;
    safe_rename_file_inner(&src, &dst, overwrite, move |p| scope.is_allowed(p))
}

// ── Tests ────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read as _;
    use StyleReplacement::{WithBackup, WithoutBackup};

    #[test]
    fn rename_source_classification_includes_sidecars_and_excludes_other_files() {
        for extension in ["ass", "ssa", "srt", "vtt", "sub", "sup", "ASS", "SUP"] {
            assert!(is_rename_subtitle_path(Path::new(&format!(
                "source.{extension}"
            ))));
        }
        for name in ["video.mkv", "font.ttf", "notes.txt", "lyrics.lrc", "source"] {
            assert!(!is_rename_subtitle_path(Path::new(name)));
        }
    }

    fn allow_all(_: &Path) -> bool {
        true
    }

    fn deny_all(_: &Path) -> bool {
        false
    }

    fn temp_dir(name: &str) -> crate::test_support::TestTempDir {
        crate::test_support::TestTempDir::new("ssahdrify_safe_io_test", name)
    }

    fn scope_alias_paths(
        name: &str,
        file_name: &str,
    ) -> (crate::test_support::TestTempDir, PathBuf, PathBuf) {
        let real_dir = temp_dir(name);
        let resolved = real_dir.canonicalize().unwrap().join(file_name);

        let raw = real_dir.join(file_name);

        assert_ne!(
            raw, resolved,
            "scope-alias fixture must change after resolution"
        );

        (real_dir, raw, resolved)
    }

    #[test]
    fn selected_input_conflicts_keep_ordinary_and_missing_outputs_eligible() {
        let dir = temp_dir("selected_conflicts_ordinary");
        let input = dir.join("source.ass");
        let existing = dir.join("previous.ass");
        let missing = dir.join("new").join("output.ass");
        fs::write(&input, "source").unwrap();
        fs::write(&existing, "previous output").unwrap();
        let conflicts = safe_find_selected_input_conflicts_inner(
            &[input.to_string_lossy().into_owned()],
            &[
                input.to_string_lossy().into_owned(),
                existing.to_string_lossy().into_owned(),
                missing.to_string_lossy().into_owned(),
            ],
            allow_all,
        )
        .unwrap();
        assert_eq!(conflicts, [input.to_string_lossy()]);
        assert_eq!(fs::read_to_string(input).unwrap(), "source");
        assert_eq!(fs::read_to_string(existing).unwrap(), "previous output");
        assert!(!missing.parent().unwrap().exists());
    }

    #[test]
    fn selected_input_conflicts_resolve_existing_aliases_in_both_directions() {
        let (dir, raw, _) = scope_alias_paths("selected_conflicts_alias", "source.ass");
        let original = dir.join("source.ass");
        fs::write(&original, "source").unwrap();
        let raw = PathBuf::from(raw.to_string_lossy().to_uppercase());
        let original = original.to_string_lossy().into_owned();
        let alias = raw.to_string_lossy().into_owned();
        assert_ne!(original, alias);
        for (input, output) in [(&original, &alias), (&alias, &original)] {
            assert_eq!(
                safe_find_selected_input_conflicts_inner(
                    std::slice::from_ref(input),
                    std::slice::from_ref(output),
                    allow_all,
                )
                .unwrap(),
                std::slice::from_ref(output)
            );
        }
    }

    #[test]
    fn selected_input_conflicts_fail_closed_for_missing_selected_source() {
        let dir = temp_dir("selected_conflicts_missing_input");
        let existing = dir.join("source.ass");
        fs::write(&existing, "source").unwrap();
        let error = safe_find_selected_input_conflicts_inner(
            &[dir.join("missing.ass").to_string_lossy().into_owned()],
            &[existing.to_string_lossy().into_owned()],
            allow_all,
        )
        .unwrap_err();
        assert!(error.contains("Failed to resolve selected input"));
        assert_eq!(fs::read_to_string(existing).unwrap(), "source");
    }

    #[test]
    fn selected_input_conflicts_resolve_a_selected_directory_junction() {
        use std::os::windows::process::CommandExt;

        struct JunctionGuard(PathBuf);
        impl Drop for JunctionGuard {
            fn drop(&mut self) {
                // RemoveDirectory removes the junction itself without following it.
                let _ = fs::remove_dir(&self.0);
            }
        }

        let dir = temp_dir("selected_conflicts_junction");
        let real = dir.join("real");
        fs::create_dir(&real).unwrap();
        let junction = dir.join("picked_alias");
        let result = std::process::Command::new("cmd.exe")
            .args(["/d", "/c", "mklink", "/J"])
            .arg(&junction)
            .arg(&real)
            .creation_flags(0x08000000)
            .output()
            .expect("run Windows junction fixture setup");
        let _cleanup = JunctionGuard(junction.clone());
        assert!(
            result.status.success(),
            "junction creation failed: {}{}",
            String::from_utf8_lossy(&result.stdout),
            String::from_utf8_lossy(&result.stderr)
        );

        let source = real.join("episode.srt");
        let output = real.join("episode.hdr.ass");
        let selected_alias = junction.join("episode.hdr.ass");
        fs::write(&source, "original subtitle").unwrap();
        fs::write(&output, "selected original output").unwrap();
        assert_ne!(output, selected_alias);
        let output = output.to_string_lossy().into_owned();
        let conflicts = safe_find_selected_input_conflicts_inner(
            &[
                source.to_string_lossy().into_owned(),
                selected_alias.to_string_lossy().into_owned(),
            ],
            std::slice::from_ref(&output),
            allow_all,
        )
        .unwrap();
        let replacements = [output, selected_alias.to_string_lossy().into_owned()];
        assert_eq!(conflicts, &replacements[..1]);
        assert_eq!(
            find_input_conflicts(&[], &replacements, true, allow_all).unwrap(),
            replacements,
        );
        assert!(
            safe_find_selected_input_conflicts_inner(&[], &replacements, allow_all)
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            fs::read_to_string(selected_alias).unwrap(),
            "selected original output"
        );
        assert_eq!(fs::read_to_string(source).unwrap(), "original subtitle");
    }

    #[test]
    fn style_edit_replacement_preflight_blocks_only_duplicates_and_other_loaded_inputs() {
        let dir = temp_dir("style_replace_conflicts");
        let paths = ["same.ass", "shared.ass", "safe.ssa"].map(|name| {
            let path = dir.join(name);
            fs::write(&path, "source").unwrap();
            path.to_string_lossy().into_owned()
        });
        let [same, shared, safe] = paths;
        let inputs = [shared.clone()];
        let outputs = [same.clone(), shared.clone(), safe, same.clone()];
        assert_eq!(
            find_input_conflicts(&inputs, &outputs, true, allow_all).unwrap(),
            [same, shared]
        );
    }

    #[test]
    fn selected_input_conflicts_validate_extensions_and_regular_sources() {
        let dir = temp_dir("selected_conflicts_kinds");
        let source = dir.join("source.sup");
        fs::write(&source, [0u8, 1, 2]).unwrap();
        let input = source.to_string_lossy().into_owned();
        let output = dir.join("out.sup").to_string_lossy().into_owned();
        assert!(safe_find_selected_input_conflicts_inner(
            std::slice::from_ref(&input),
            std::slice::from_ref(&output),
            allow_all,
        )
        .unwrap()
        .is_empty());
        for (inputs, outputs) in [
            (
                vec![dir.join("private.txt").to_string_lossy().into_owned()],
                vec![output.clone()],
            ),
            (
                vec![input.clone()],
                vec![dir.join("out.exe").to_string_lossy().into_owned()],
            ),
        ] {
            assert!(
                safe_find_selected_input_conflicts_inner(&inputs, &outputs, allow_all)
                    .unwrap_err()
                    .contains("subtitle extension")
            );
        }
        let directory = dir.join("folder.ass");
        fs::create_dir(&directory).unwrap();
        assert!(safe_find_selected_input_conflicts_inner(
            &[directory.to_string_lossy().into_owned()],
            &[output],
            allow_all,
        )
        .unwrap_err()
        .contains("not a regular file"));
    }

    #[test]
    fn selected_input_conflicts_enforce_raw_and_resolved_scopes() {
        let (dir, input, resolved_input) =
            scope_alias_paths("selected_conflicts_scope", "source.ass");
        fs::write(&input, "source").unwrap();
        let output = dir.join("out.ass");
        fs::write(&output, "output").unwrap();
        let resolved_output = output.canonicalize().unwrap();
        let inputs = vec![input.to_string_lossy().into_owned()];
        let outputs = vec![output.to_string_lossy().into_owned()];
        for denied in [&input, &resolved_input, &output, &resolved_output] {
            assert!(
                safe_find_selected_input_conflicts_inner(&inputs, &outputs, |path| path != denied)
                    .unwrap_err()
                    .contains("scope")
            );
        }
        let missing = dir.join("missing.ass");
        let resolved_missing = dir.canonicalize().unwrap().join("missing.ass");
        assert!(safe_find_selected_input_conflicts_inner(
            &inputs,
            &[missing.to_string_lossy().into_owned()],
            |path| path != resolved_missing,
        )
        .unwrap_err()
        .contains("scope"));
    }

    #[test]
    fn selected_input_conflicts_accept_the_batch_limit_and_reject_one_more() {
        let dir = temp_dir("selected_conflicts_limit");
        let path = dir.join("source.ass");
        fs::write(&path, "source").unwrap();
        let value = path.to_string_lossy().into_owned();
        let at_limit = vec![value.clone(); crate::dropzone::MAX_RESULT_FILES];
        assert_eq!(
            safe_find_selected_input_conflicts_inner(&at_limit, &at_limit, allow_all).unwrap(),
            std::slice::from_ref(&value)
        );
        let over_limit = vec![value; crate::dropzone::MAX_RESULT_FILES + 1];
        for (inputs, outputs) in [(&over_limit, &at_limit), (&at_limit, &over_limit)] {
            assert!(
                safe_find_selected_input_conflicts_inner(inputs, outputs, allow_all)
                    .unwrap_err()
                    .contains("at most 5000")
            );
        }
    }

    #[test]
    fn partial_output_errors_are_explicit_without_claiming_residue_exists() {
        let error = std::io::Error::other("injected write failure");
        assert_eq!(
            partial_output_error("write destination", &error),
            "Failed to write destination; a partial output may remain: injected write failure"
        );
        assert_eq!(
            partial_output_error("copy file", &error),
            "Failed to copy file; a partial output may remain: injected write failure"
        );
    }

    #[test]
    fn output_exists_probe_reports_existing_and_missing_outputs() {
        let dir = temp_dir("exists_probe_basic");
        let existing = dir.join("existing.ass");
        let missing = dir.join("missing.ass");
        fs::write(&existing, b"old").unwrap();

        assert!(safe_output_path_exists_inner(&existing.to_string_lossy(), allow_all).unwrap());
        assert!(!safe_output_path_exists_inner(&missing.to_string_lossy(), allow_all).unwrap());
    }

    #[test]
    fn output_exists_probe_allows_sup_sidecar_preflight() {
        let dir = temp_dir("exists_probe_sup");
        let path = dir.join("episode.sup");
        fs::write(&path, b"pgs sidecar").unwrap();

        assert!(safe_output_path_exists_inner(&path.to_string_lossy(), allow_all).unwrap());
    }

    #[test]
    fn output_exists_probe_refuses_non_subtitle_extension() {
        let dir = temp_dir("exists_probe_txt");
        let path = dir.join("note.txt");
        let err = safe_output_path_exists_inner(&path.to_string_lossy(), allow_all).unwrap_err();
        assert!(err.contains("subtitle extension"));
    }

    #[test]
    fn output_exists_probe_refuses_when_scope_denies() {
        let dir = temp_dir("exists_probe_scope");
        let path = dir.join("out.ass");
        let err = safe_output_path_exists_inner(&path.to_string_lossy(), deny_all).unwrap_err();
        assert!(err.contains("filesystem scope"));
    }

    #[test]
    fn resolved_scope_check_rejects_denied_terminal_reparse_parent_before_slot() {
        let denied_parent = PathBuf::from("denied-parent");
        let resolved = ResolvedScopePath {
            path: denied_parent.join("out.ass"),
            terminal_reparse_parent: Some(denied_parent.clone()),
        };

        let err =
            check_resolved_scope_path(&|path| path != denied_parent.as_path(), &resolved, "Output")
                .unwrap_err();

        assert!(err.contains("denied by"), "got: {err}");
    }

    #[test]
    fn write_creates_file_when_dest_missing() {
        let dir = temp_dir("write_missing");
        let path = dir.join("out.ass");
        safe_write_text_file_inner(&path.to_string_lossy(), "hello", false, allow_all).unwrap();
        let content = fs::read_to_string(&path).unwrap();
        assert_eq!(content, "hello");
    }

    #[test]
    fn write_overwrites_when_flag_set() {
        let dir = temp_dir("write_overwrite");
        let path = dir.join("out.ass");
        fs::write(&path, b"old").unwrap();
        safe_write_text_file_inner(&path.to_string_lossy(), "new", true, allow_all).unwrap();
        let content = fs::read_to_string(&path).unwrap();
        assert_eq!(content, "new");
    }

    #[test]
    fn write_refuses_overwrite_when_flag_unset() {
        let dir = temp_dir("write_no_overwrite");
        let path = dir.join("out.ass");
        fs::write(&path, b"old").unwrap();
        let err = safe_write_text_file_inner(&path.to_string_lossy(), "new", false, allow_all)
            .unwrap_err();
        assert!(err.contains("already exists"));
        let content = fs::read_to_string(&path).unwrap();
        assert_eq!(content, "old");
    }

    #[test]
    fn plain_text_size_accepts_content_at_50_mib_limit() {
        assert!(check_plain_text_size(MAX_TEXT_SIZE as usize).is_ok());
    }

    #[test]
    fn write_refuses_content_one_byte_over_limit_before_overwrite() {
        let dir = temp_dir("write_over_limit");
        let path = dir.join("out.ass");
        fs::write(&path, b"keep me").unwrap();
        let oversized = "x".repeat(MAX_TEXT_SIZE as usize + 1);

        let err = safe_write_text_file_inner(&path.to_string_lossy(), &oversized, true, allow_all)
            .unwrap_err();

        assert_eq!(err, "Subtitle content exceeds the 50 MB limit");
        assert_eq!(fs::read(&path).unwrap(), b"keep me");
    }

    #[test]
    fn write_refuses_non_subtitle_extension() {
        let dir = temp_dir("write_bad_ext");
        let path = dir.join("malicious.desktop");
        let err = safe_write_text_file_inner(
            &path.to_string_lossy(),
            "[Desktop Entry]\nExec=/tmp/payload",
            true,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("subtitle extension"));
        assert!(!path.exists());
    }

    #[test]
    fn write_rejects_windows_trailing_ascii_dot_space_aliases_before_overwrite() {
        let dir = temp_dir("write_windows_trailing_alias");
        let canonical_dir = dir.canonicalize().expect("canonicalize test temp root");
        let original = dir.join("episode.ass");
        const ORIGINAL_BYTES: &[u8] = b"known original subtitle bytes";
        fs::write(&original, ORIGINAL_BYTES).unwrap();

        for alias_name in ["episode.ass.", "episode.ass "] {
            let alias = dir.join(alias_name);
            let raw_root = dir.to_path_buf();
            let resolved_root = canonical_dir.clone();
            let err = safe_write_text_file_inner(
                &alias.to_string_lossy(),
                "replacement",
                true,
                move |path| path.starts_with(&raw_root) || path.starts_with(&resolved_root),
            )
            .unwrap_err();

            assert!(err.contains("subtitle extension"), "got: {err}");
            assert_eq!(
                fs::read(&original).unwrap(),
                ORIGINAL_BYTES,
                "rejected alias {alias_name:?} must not change the original"
            );
        }
    }

    #[test]
    fn write_rejects_windows_intermediate_trailing_dot_alias_before_overwrite() {
        let dir = temp_dir("write_windows_intermediate_trailing_dot");
        let canonical_dir = dir.canonicalize().expect("canonicalize test temp root");
        let real_output_dir = dir.join("real-output");
        fs::create_dir_all(&real_output_dir).unwrap();
        let sentinel = real_output_dir.join("episode.ass");
        const ORIGINAL_BYTES: &[u8] = b"known destination bytes";
        fs::write(&sentinel, ORIGINAL_BYTES).unwrap();

        let alias_output = dir.join("real-output.").join("episode.ass");
        let raw_root = dir.to_path_buf();
        let resolved_root = canonical_dir;
        let err = safe_write_text_file_inner(
            &alias_output.to_string_lossy(),
            "replacement",
            true,
            move |path| path.starts_with(&raw_root) || path.starts_with(&resolved_root),
        )
        .unwrap_err();

        assert!(err.contains("unsupported ASCII dot"), "got: {err}");
        assert_eq!(fs::read(&sentinel).unwrap(), ORIGINAL_BYTES);
    }

    #[test]
    fn write_refuses_sup_sidecar_extension() {
        let dir = temp_dir("write_sup_ext");
        let path = dir.join("out.sup");
        let err = safe_write_text_file_inner(&path.to_string_lossy(), "binary?", true, allow_all)
            .unwrap_err();
        assert!(err.contains("subtitle extension"));
        assert!(!path.exists());
    }

    #[test]
    fn write_refuses_when_scope_denies() {
        let dir = temp_dir("write_scope_deny");
        let path = dir.join("out.ass");
        let err =
            safe_write_text_file_inner(&path.to_string_lossy(), "x", false, deny_all).unwrap_err();
        assert!(err.contains("denied by"));
        assert!(!path.exists());
    }

    #[test]
    fn write_rechecks_scope_after_canonicalizing_existing_parent() {
        let (dir, raw_path, resolved_path) =
            scope_alias_paths("write_scope_canonical_parent", "out.ass");

        let err = safe_write_text_file_inner(&raw_path.to_string_lossy(), "x", false, move |p| {
            p != resolved_path
        })
        .unwrap_err();
        assert!(err.contains("denied by"), "got: {err}");
        assert!(!dir.join("out.ass").exists());
    }

    fn read_revision(path: &Path) -> String {
        crate::encoding::read_text_detect_encoding_inner(&path.to_string_lossy(), allow_all)
            .unwrap()
            .source_revision
    }

    fn replace_style(
        source: &Path,
        revision: &str,
        mode: StyleReplacement,
        is_allowed: impl Fn(&Path) -> bool,
    ) -> Result<(), String> {
        let path = source.to_string_lossy();
        write_style_edit(
            &path,
            revision,
            &path,
            "new\r\n",
            &StyleEncodingOptions::default(),
            Some(mode),
            is_allowed,
        )
    }

    #[test]
    fn style_edit_replaces_only_after_backing_up_exact_bytes() {
        let dir = temp_dir("style_replace");
        let source = dir.join("episode.ass");
        let backup = dir.join("episode.ass.bak");
        let original = b"\xff\xfeo\0l\0d\0\r\0\n\0";
        fs::write(&source, original).unwrap();
        let revision = read_revision(&source);
        replace_style(&source, &revision, WithBackup, allow_all).unwrap();
        assert_eq!(fs::read(&backup).unwrap(), original);
        assert_eq!(fs::read(&source).unwrap(), b"\xff\xfen\0e\0w\0\r\0\n\0");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
    }

    #[test]
    fn style_edit_without_backup_never_needs_or_changes_a_backup_path() {
        let dir = temp_dir("style_no_backup");
        let source = dir.join("episode.ass");
        let backup = dir.join("episode.ass.bak");
        for existing in [false, true] {
            fs::write(&source, b"\xff\xfeo\0l\0d\0\r\0\n\0").unwrap();
            if existing {
                fs::write(&backup, b"older backup").unwrap();
            }
            replace_style(&source, &read_revision(&source), WithoutBackup, |path| {
                path_extension_lower(path) != "bak"
            })
            .unwrap();
            assert_eq!(fs::read(&source).unwrap(), b"\xff\xfen\0e\0w\0\r\0\n\0");
            if existing {
                assert_eq!(fs::read(&backup).unwrap(), b"older backup");
            }
            assert_eq!(
                fs::read_dir(&dir).unwrap().count(),
                1 + usize::from(existing)
            );
        }
    }

    #[test]
    fn style_edit_replacement_requires_an_explicit_backup_choice() {
        assert!(matches!(
            serde_json::from_str(r#""withBackup""#),
            Ok(WithBackup)
        ));
        assert!(matches!(
            serde_json::from_str(r#""withoutBackup""#),
            Ok(WithoutBackup)
        ));
        for invalid in ["true", "false", r#""replace""#] {
            assert!(serde_json::from_str::<StyleReplacement>(invalid).is_err());
        }
    }

    #[test]
    fn style_edit_replacement_can_explicitly_choose_utf8_without_changing_backup() {
        let dir = temp_dir("style_replace_utf8");
        let source = dir.join("episode.ssa");
        let original = b"caf\xe9\r\n";
        fs::write(&source, original).unwrap();
        let path = source.to_string_lossy();
        write_style_edit(
            &path,
            &read_revision(&source),
            &path,
            "中文字幕\r\n",
            &StyleEncodingOptions {
                input_encoding: Some("windows-1252".to_string()),
                utf8_output: true,
            },
            Some(StyleReplacement::WithBackup),
            allow_all,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&source).unwrap(), "中文字幕\r\n");
        assert_eq!(fs::read(dir.join("episode.ssa.bak")).unwrap(), original);
    }

    #[test]
    fn style_edit_backup_probe_is_limited_and_late_backup_is_never_overwritten() {
        let dir = temp_dir("style_backup_collision");
        let source = dir.join("episode.ASS");
        let backup = dir.join("episode.ASS.bak");
        fs::write(&source, "source").unwrap();
        for name in ["episode.ASS.bak", "episode.ssa.bak"] {
            assert!(
                !safe_output_path_exists_inner(&dir.join(name).to_string_lossy(), allow_all)
                    .unwrap()
            );
        }
        for name in ["notes.txt.bak", "episode.srt.bak", "episode.bak"] {
            assert!(
                safe_output_path_exists_inner(&dir.join(name).to_string_lossy(), allow_all)
                    .is_err()
            );
        }
        let revision = read_revision(&source);
        fs::write(&backup, "older backup").unwrap();
        assert!(safe_output_path_exists_inner(&backup.to_string_lossy(), allow_all).unwrap());
        let err = replace_style(&source, &revision, WithBackup, allow_all).unwrap_err();
        assert!(err.contains("already exists"), "{err}");
        assert_eq!(fs::read_to_string(&backup).unwrap(), "older backup");
        assert_eq!(fs::read_to_string(&source).unwrap(), "source");
    }

    #[test]
    fn style_edit_replacement_requires_exact_source_and_rejects_hard_links() {
        let dir = temp_dir("style_replace_links");
        let source = dir.join("episode.ass");
        fs::write(&source, "source").unwrap();
        let revision = read_revision(&source);
        for name in ["EPISODE.ASS", "other.ass"] {
            let err = write_style_edit(
                &source.to_string_lossy(),
                &revision,
                &dir.join(name).to_string_lossy(),
                "new",
                &StyleEncodingOptions::default(),
                Some(StyleReplacement::WithoutBackup),
                allow_all,
            )
            .unwrap_err();
            assert!(err.contains("exact absolute source"), "{err}");
        }
        let alias = dir.join("alias.ass");
        fs::hard_link(&source, &alias).unwrap();
        for mode in [WithBackup, WithoutBackup] {
            let err = replace_style(&source, &revision, mode, allow_all).unwrap_err();
            assert!(err.contains("hard-linked"), "{err}");
        }
        assert_eq!(fs::read_to_string(&alias).unwrap(), "source");
        assert_eq!(fs::read_to_string(&source).unwrap(), "source");
        assert!(!dir.join("episode.ass.bak").exists());
    }

    #[test]
    fn style_edit_replacement_refuses_stale_and_lossy_inputs_before_backup() {
        let dir = temp_dir("style_replace_stale");
        let source = dir.join("episode.ass");
        fs::write(&source, "first").unwrap();
        let revision = read_revision(&source);
        fs::write(&source, "later").unwrap();
        for mode in [WithBackup, WithoutBackup] {
            let err = replace_style(&source, &revision, mode, allow_all).unwrap_err();
            assert!(err.contains("changed after preview"), "{err}");
        }
        assert_eq!(fs::read_to_string(&source).unwrap(), "later");

        let invalid = b"\xef\xbb\xbf\xff";
        fs::write(&source, invalid).unwrap();
        for mode in [WithBackup, WithoutBackup] {
            let err = replace_style(&source, &read_revision(&source), mode, allow_all).unwrap_err();
            assert!(err.contains("lossy"), "{err}");
        }
        assert_eq!(fs::read(&source).unwrap(), invalid);
        assert!(!dir.join("episode.ass.bak").exists());
    }

    #[test]
    fn style_edit_replacement_checks_scope_for_backup_and_staging_before_writes() {
        let (dir, backup, resolved) = scope_alias_paths("style_replace_scope", "episode.ass.bak");
        let source = dir.join("episode.ass");
        fs::write(&source, "source").unwrap();
        let revision = read_revision(&source);
        for denied in [&backup, &resolved] {
            let err =
                replace_style(&source, &revision, WithBackup, |path| path != denied).unwrap_err();
            assert!(err.contains("scope"), "{err}");
        }
        for mode in [WithBackup, WithoutBackup] {
            let err = replace_style(&source, &revision, mode, |path| {
                path_extension_lower(path) != "tmp"
            })
            .unwrap_err();
            assert!(err.contains("scope"), "{err}");
        }
        assert_eq!(fs::read_to_string(&source).unwrap(), "source");
        assert!(!backup.exists());
    }

    #[test]
    fn style_edit_replacement_preserves_source_and_backup_when_rename_is_blocked() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = temp_dir("style_replace_locked");
        let source = dir.join("episode.ass");
        fs::write(&source, "source").unwrap();
        let revision = read_revision(&source);
        // Another reader permits the backup but denies replacement.
        let _reader = fs::OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&source)
            .unwrap();
        let err = replace_style(&source, &revision, WithoutBackup, allow_all).unwrap_err();
        assert!(err.contains("Replacement failed"), "{err}");
        assert!(err.contains("No backup was created"), "{err}");
        assert!(!err.contains(".bak"), "{err}");
        assert_eq!(fs::read_to_string(&source).unwrap(), "source");
        assert!(!dir.join("episode.ass.bak").exists());
        let err = replace_style(&source, &revision, WithBackup, allow_all).unwrap_err();
        assert!(err.contains("Replacement failed"), "{err}");
        assert!(err.contains("episode.ass.bak"), "{err}");
        assert_eq!(fs::read_to_string(&source).unwrap(), "source");
        assert_eq!(
            fs::read_to_string(dir.join("episode.ass.bak")).unwrap(),
            "source"
        );
    }

    #[test]
    fn style_edit_writer_creates_new_output_and_preserves_source() {
        let dir = temp_dir("style_edit_basic");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, b"[V4+ Styles]\r\nStyle: Default,Arial,48\r\n").unwrap();
        let revision = read_revision(&source);

        safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "[V4+ Styles]\r\nStyle: Default,Microsoft YaHei,48\r\n",
            allow_all,
        )
        .unwrap();

        assert_eq!(
            fs::read(&source).unwrap(),
            b"[V4+ Styles]\r\nStyle: Default,Arial,48\r\n"
        );
        assert_eq!(
            fs::read(&output).unwrap(),
            b"[V4+ Styles]\r\nStyle: Default,Microsoft YaHei,48\r\n"
        );
    }

    #[test]
    fn style_edit_writer_refuses_existing_output_without_changing_it() {
        let dir = temp_dir("style_edit_collision");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, b"source").unwrap();
        fs::write(&output, b"keep me").unwrap();
        let revision = read_revision(&source);

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "replacement",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("create destination"), "got: {err}");
        assert_eq!(fs::read(&output).unwrap(), b"keep me");
    }

    #[test]
    fn style_edit_writer_refuses_stale_source_revision() {
        let dir = temp_dir("style_edit_stale");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, b"first").unwrap();
        let revision = read_revision(&source);
        fs::write(&source, b"second").unwrap();

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "planned from first",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("changed after preview"), "got: {err}");
        assert!(!output.exists());
    }

    #[test]
    fn style_edit_writer_preserves_utf8_bom() {
        let dir = temp_dir("style_edit_utf8_bom");
        let source = dir.join("episode.ssa");
        let output = dir.join("episode.styled.ssa");
        fs::write(&source, [0xEF, 0xBB, 0xBF, b'o', b'l', b'd']).unwrap();
        let revision = read_revision(&source);

        safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "new",
            allow_all,
        )
        .unwrap();

        assert_eq!(
            fs::read(&output).unwrap(),
            [0xEF, 0xBB, 0xBF, b'n', b'e', b'w']
        );
    }

    #[test]
    fn style_edit_writer_preserves_utf16le_bom() {
        let dir = temp_dir("style_edit_utf16le");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, [0xFF, 0xFE, b'A', 0x00]).unwrap();
        let revision = read_revision(&source);

        safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "AB",
            allow_all,
        )
        .unwrap();

        assert_eq!(
            fs::read(&output).unwrap(),
            [0xFF, 0xFE, b'A', 0x00, b'B', 0x00]
        );
    }

    #[test]
    fn style_edit_writer_preserves_utf16be_bom() {
        let dir = temp_dir("style_edit_utf16be");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, [0xFE, 0xFF, 0x00, b'A']).unwrap();
        let revision = read_revision(&source);

        safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "AB",
            allow_all,
        )
        .unwrap();

        assert_eq!(
            fs::read(&output).unwrap(),
            [0xFE, 0xFF, 0x00, b'A', 0x00, b'B']
        );
    }

    #[test]
    fn style_edit_verifies_round_trip_across_decoder_buffers() {
        let text = "a".repeat(8191) + &"字幕".repeat(5000);
        let bytes = encode_text_preserving_source(&text, "Shift_JIS", false).unwrap();
        assert_eq!(encoding_rs::SHIFT_JIS.decode(&bytes).0, text);
        let changed = text + "¥";
        assert!(encode_text_preserving_source(&changed, "Shift_JIS", false).is_err());
        assert_eq!(
            encode_text_preserving_source(&changed, "UTF-8", false).unwrap(),
            changed.as_bytes()
        );
    }

    #[test]
    fn explicit_utf8_output_still_rejects_changed_or_lossy_input() {
        let dir = temp_dir("style_edit_explicit_utf8");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, b"first").unwrap();
        let revision = read_revision(&source);
        let options = StyleEncodingOptions {
            input_encoding: Some("UTF-8".into()),
            utf8_output: true,
        };
        for bytes in [b"second".as_slice(), b"bad\xff".as_slice()] {
            fs::write(&source, bytes).unwrap();
            let expected = if bytes == b"second" {
                "Source changed"
            } else {
                "lossy"
            };
            let err = write_style_edit_with_encoding(
                &source.to_string_lossy(),
                &revision,
                &output.to_string_lossy(),
                "content",
                &options,
                allow_all,
            )
            .unwrap_err();
            assert!(err.contains(expected), "{err}");
            assert!(!output.exists());
            assert_eq!(fs::read(&source).unwrap(), bytes);
        }
    }

    #[test]
    fn style_edit_encoding_round_trips_common_legacy_encodings() {
        for (encoding_id, text) in [
            ("GBK", "简体字幕"),
            ("Big5", "繁體字幕"),
            ("Shift_JIS", "日本語字幕"),
        ] {
            let bytes = encode_text_preserving_source(text, encoding_id, false).unwrap();
            let encoding = encoding_rs::Encoding::for_label(encoding_id.as_bytes()).unwrap();
            let (decoded, _, had_errors) = encoding.decode(&bytes);
            assert!(!had_errors, "{encoding_id} output should decode cleanly");
            assert_eq!(decoded, text, "{encoding_id} round trip");
        }
    }

    #[test]
    fn style_edit_writer_refuses_lossy_source() {
        let dir = temp_dir("style_edit_lossy");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ass");
        fs::write(&source, [0xEF, 0xBB, 0xBF, 0xFF]).unwrap();
        let revision = read_revision(&source);

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "replacement",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("lossy"), "got: {err}");
        assert!(!output.exists());
    }

    #[test]
    fn style_edit_encoding_rejects_unrepresentable_text() {
        let err = encode_text_preserving_source("微软雅黑", "windows-1252", false).unwrap_err();
        assert!(err.contains("cannot be represented"), "got: {err}");
    }

    #[test]
    fn style_edit_writer_requires_matching_ass_or_ssa_extension() {
        let dir = temp_dir("style_edit_extension");
        let source = dir.join("episode.ass");
        let output = dir.join("episode.styled.ssa");
        fs::write(&source, b"source").unwrap();
        let revision = read_revision(&source);

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "replacement",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("preserve the source"), "got: {err}");
        assert!(!output.exists());
    }

    #[test]
    fn style_edit_writer_refuses_the_source_path_as_output() {
        let dir = temp_dir("style_edit_self_output");
        let source = dir.join("episode.ass");
        fs::write(&source, b"source").unwrap();
        let revision = read_revision(&source);

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &source.to_string_lossy(),
            "replacement",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("must not be the source"), "got: {err}");
        assert_eq!(fs::read(&source).unwrap(), b"source");
    }

    #[test]
    fn style_edit_writer_requires_a_sibling_output() {
        let dir = temp_dir("style_edit_sibling");
        let other = dir.join("other");
        fs::create_dir_all(&other).unwrap();
        let source = dir.join("episode.ass");
        let output = other.join("episode.styled.ass");
        fs::write(&source, b"source").unwrap();
        let revision = read_revision(&source);

        let err = safe_write_style_edit_output_inner(
            &source.to_string_lossy(),
            &revision,
            &output.to_string_lossy(),
            "replacement",
            allow_all,
        )
        .unwrap_err();

        assert!(err.contains("sibling"), "got: {err}");
        assert!(!output.exists());
    }

    #[test]
    fn copy_preserves_source_and_creates_destination() {
        let dir = temp_dir("copy_basic");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"payload").unwrap();
        safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap();
        let mut buf = Vec::new();
        fs::File::open(&dst).unwrap().read_to_end(&mut buf).unwrap();
        assert_eq!(buf, b"payload");
        assert!(src.exists());
    }

    #[test]
    fn copy_missing_source_preserves_existing_destination() {
        let dir = temp_dir("copy_missing_source");
        let src = dir.join("missing.ass");
        let dst = dir.join("dst.ass");
        fs::write(&dst, b"old destination").unwrap();

        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
        )
        .unwrap_err();

        assert!(err.to_ascii_lowercase().contains("source"), "got: {err}");
        assert_eq!(fs::read(&dst).unwrap(), b"old destination");
    }

    #[test]
    fn copy_directory_source_preserves_existing_destination() {
        let dir = temp_dir("copy_directory_source");
        let src = dir.join("folder.ass");
        let dst = dir.join("dst.ass");
        fs::create_dir(&src).unwrap();
        fs::write(&dst, b"old destination").unwrap();

        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
        )
        .unwrap_err();

        assert!(err.to_ascii_lowercase().contains("source"), "got: {err}");
        assert_eq!(fs::read(&dst).unwrap(), b"old destination");
    }

    #[test]
    fn copy_allows_sup_sidecar_when_extension_is_preserved() {
        let dir = temp_dir("copy_sup_sidecar");
        let src = dir.join("src.sup");
        let dst = dir.join("dst.sup");
        fs::write(&src, b"pgs-binary").unwrap();
        safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap();
        assert_eq!(fs::read(&dst).unwrap(), b"pgs-binary");
        assert!(src.exists());
    }

    #[test]
    fn copy_refuses_sup_to_text_extension_laundering() {
        let dir = temp_dir("copy_sup_to_text");
        let src = dir.join("src.sup");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"pgs-binary").unwrap();
        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("preserve the sidecar extension"), "got: {err}");
        assert!(!dst.exists());
    }

    #[test]
    fn copy_refuses_text_to_sup_extension_laundering() {
        let dir = temp_dir("copy_text_to_sup");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.sup");
        fs::write(&src, b"text").unwrap();
        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("preserve the sidecar extension"), "got: {err}");
        assert!(!dst.exists());
    }

    #[test]
    fn copy_refuses_when_scope_denies_destination() {
        let dir = temp_dir("copy_scope_deny");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"payload").unwrap();
        // Allow source, deny destination — simulates a scope policy that
        // permits reading the input but rejects the proposed output
        // location.
        let dst_str = dst.to_string_lossy().to_string();
        let dst_str_for_closure = dst_str.clone();
        let err = safe_copy_file_inner(&src.to_string_lossy(), &dst_str, false, move |p| {
            p.to_string_lossy() != dst_str_for_closure
        })
        .unwrap_err();
        assert!(err.contains("denied by"));
        assert!(!dst.exists());
    }

    #[test]
    fn copy_rechecks_destination_scope_after_canonicalizing_existing_parent() {
        let (dir, raw_dst, resolved_dst) =
            scope_alias_paths("copy_scope_canonical_parent", "dst.ass");
        let src = dir.join("src.ass");
        fs::write(&src, b"payload").unwrap();

        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &raw_dst.to_string_lossy(),
            false,
            move |p| p != resolved_dst,
        )
        .unwrap_err();
        assert!(err.contains("denied by"), "got: {err}");
        assert!(!dir.join("dst.ass").exists());
    }

    #[test]
    fn rename_moves_source_to_destination() {
        let dir = temp_dir("rename_basic");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"payload").unwrap();
        safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap();
        assert!(!src.exists());
        assert_eq!(fs::read(&dst).unwrap(), b"payload");
    }

    #[test]
    fn rename_no_overwrite_preserves_a_destination_created_after_inspection() {
        let dir = temp_dir("rename_late_destination");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"source payload").unwrap();
        let error = safe_rename_file_inner_with_rename(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
            |source, destination| {
                fs::write(destination, b"late destination").unwrap();
                rename_without_overwrite(source, destination)
            },
        )
        .unwrap_err();
        assert!(error.contains("Failed to rename file"), "got: {error}");
        assert_eq!(fs::read(&src).unwrap(), b"source payload");
        assert_eq!(fs::read(&dst).unwrap(), b"late destination");
    }

    #[test]
    fn rename_rejects_directory_sources_before_creating_or_overwriting_outputs() {
        let dir = temp_dir("rename_directory_source");
        let src = dir.join("folder.ass");
        fs::create_dir(&src).unwrap();
        fs::write(src.join("child.txt"), b"keep child").unwrap();
        for overwrite in [false, true] {
            let dst = if overwrite {
                dir.join("existing.ass")
            } else {
                dir.join("new_parent/output.ass")
            };
            if overwrite {
                fs::write(&dst, b"existing output").unwrap();
            }
            let error = safe_rename_file_inner_with_rename(
                &src.to_string_lossy(),
                &dst.to_string_lossy(),
                overwrite,
                allow_all,
                |_, _| panic!("directory source reached the rename operation"),
            )
            .unwrap_err();
            assert!(error.contains("not a regular file"), "got: {error}");
            assert_eq!(fs::read(src.join("child.txt")).unwrap(), b"keep child");
            if overwrite {
                assert_eq!(fs::read(&dst).unwrap(), b"existing output");
            } else {
                assert!(!dst.parent().unwrap().exists());
            }
        }
    }

    #[test]
    fn rename_no_overwrite_supports_windows_paths_beyond_max_path() {
        let root = temp_dir("rename_long_path");
        let mut dir = root.to_path_buf();
        while dir.to_string_lossy().encode_utf16().count() < 280 {
            dir = dir.join("nested_directory_component");
        }
        fs::create_dir_all(&dir).unwrap();
        let src = dir.join("source.ass");
        let dst = dir.join("destination.ass");
        fs::write(&src, b"long path payload").unwrap();
        safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap();
        assert!(!src.exists());
        assert_eq!(fs::read(&dst).unwrap(), b"long path payload");
    }

    #[test]
    fn rename_wide_paths_keep_short_paths_and_extend_drive_and_unc_paths() {
        use std::ffi::OsString;
        use std::os::windows::ffi::OsStringExt;
        let decode = |path: &Path| {
            let wide = windows_rename_path(path).unwrap();
            assert_eq!(wide.last(), Some(&0));
            OsString::from_wide(&wide[..wide.len() - 1])
                .to_string_lossy()
                .into_owned()
        };
        assert_eq!(decode(Path::new(r"C:\base\file.ass")), r"C:\base\file.ass");
        let drive = format!("C:\\{}\\file.ass", "directory\\".repeat(30));
        assert!(decode(Path::new(&drive)).starts_with(r"\\?\C:\"));
        let unc = format!("\\\\server\\share\\{}file.ass", "directory\\".repeat(30));
        assert!(decode(Path::new(&unc)).starts_with(r"\\?\UNC\server\share\"));
        assert!(windows_rename_path(Path::new("C:\\bad\0.ass")).is_err());
    }

    #[test]
    fn rename_overwrite_failure_preserves_source_and_existing_destination() {
        let dir = temp_dir("rename_overwrite_failure");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"new payload").unwrap();
        fs::write(&dst, b"old destination").unwrap();

        let err = safe_rename_file_inner_with_rename(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
            |source, destination| {
                assert_eq!(fs::read(source).unwrap(), b"new payload");
                assert_eq!(fs::read(destination).unwrap(), b"old destination");
                Err(std::io::Error::other("simulated cross-volume failure"))
            },
        )
        .unwrap_err();

        assert!(err.contains("simulated cross-volume failure"), "got: {err}");
        assert_eq!(fs::read(&src).unwrap(), b"new payload");
        assert_eq!(fs::read(&dst).unwrap(), b"old destination");
    }

    #[test]
    fn rename_overwrites_existing_destination_when_flag_set() {
        let dir = temp_dir("rename_overwrite_success");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"new payload").unwrap();
        fs::write(&dst, b"old destination").unwrap();

        safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
        )
        .unwrap();

        assert!(!src.exists());
        assert_eq!(fs::read(&dst).unwrap(), b"new payload");
    }

    #[test]
    fn rename_refuses_existing_destination_before_rename_when_overwrite_is_unset() {
        let dir = temp_dir("rename_no_overwrite");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"new payload").unwrap();
        fs::write(&dst, b"old destination").unwrap();

        let err = safe_rename_file_inner_with_rename(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
            |_, _| -> std::io::Result<()> {
                panic!("rename callback must not run when overwrite is disabled")
            },
        )
        .unwrap_err();

        assert!(err.contains("overwrite not enabled"), "got: {err}");
        assert_eq!(fs::read(&src).unwrap(), b"new payload");
        assert_eq!(fs::read(&dst).unwrap(), b"old destination");
    }

    #[test]
    fn rename_allows_sup_sidecar_when_extension_is_preserved() {
        let dir = temp_dir("rename_sup_sidecar");
        let src = dir.join("src.sup");
        let dst = dir.join("dst.sup");
        fs::write(&src, b"pgs-binary").unwrap();
        safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap();
        assert!(!src.exists());
        assert_eq!(fs::read(&dst).unwrap(), b"pgs-binary");
    }

    #[test]
    fn rename_refuses_text_to_sup_extension_laundering() {
        let dir = temp_dir("rename_text_to_sup");
        let src = dir.join("src.ass");
        let dst = dir.join("dst.sup");
        fs::write(&src, b"text").unwrap();
        let err = safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("preserve the sidecar extension"), "got: {err}");
        assert!(src.exists());
        assert!(!dst.exists());
    }

    #[test]
    fn rename_refuses_sup_to_text_extension_laundering() {
        let dir = temp_dir("rename_sup_to_text");
        let src = dir.join("src.sup");
        let dst = dir.join("dst.ass");
        fs::write(&src, b"pgs-binary").unwrap();
        let err = safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            false,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("preserve the sidecar extension"), "got: {err}");
        assert!(src.exists());
        assert!(!dst.exists());
    }

    #[test]
    fn rename_rechecks_destination_scope_after_canonicalizing_existing_parent() {
        let (dir, raw_dst, resolved_dst) =
            scope_alias_paths("rename_scope_canonical_parent", "dst.ass");
        let src = dir.join("src.ass");
        fs::write(&src, b"payload").unwrap();

        let err = safe_rename_file_inner(
            &src.to_string_lossy(),
            &raw_dst.to_string_lossy(),
            false,
            move |p| p != resolved_dst,
        )
        .unwrap_err();
        assert!(err.contains("denied by"), "got: {err}");
        assert!(src.exists());
        assert!(!dir.join("dst.ass").exists());
    }

    // NTFS case aliases must not overwrite the selected source.
    #[test]
    fn rename_refuses_case_only_self_overwrite() {
        let dir = temp_dir("rename_case_self");
        let src = dir.join("Episode.ass");
        let dst = dir.join("episode.ass");
        fs::write(&src, b"payload").unwrap();
        let err = safe_rename_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("same file"));
        assert_eq!(fs::read(&src).unwrap(), b"payload");
    }

    #[test]
    fn copy_refuses_case_only_self_overwrite() {
        let dir = temp_dir("copy_case_self");
        let src = dir.join("Episode.ass");
        let dst = dir.join("episode.ass");
        fs::write(&src, b"payload").unwrap();
        let err = safe_copy_file_inner(
            &src.to_string_lossy(),
            &dst.to_string_lossy(),
            true,
            allow_all,
        )
        .unwrap_err();
        assert!(err.contains("same file"));
        assert_eq!(fs::read(&src).unwrap(), b"payload");
    }
}
