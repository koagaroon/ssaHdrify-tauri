//! Opt-in replacement of a previewed ASS/SSA file. Keep the original in place
//! until the edited bytes and any requested backup have been flushed successfully.

use super::{
    check_scope_allows, check_scope_allows_resolved, path_extension_lower, validate_output_path,
    StyleReplacement, MAX_TEXT_SIZE,
};
use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
use std::os::windows::fs::{MetadataExt, OpenOptionsExt};
use std::os::windows::io::{AsRawHandle, RawHandle};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

pub(super) fn is_backup_path(path: &Path) -> bool {
    path_extension_lower(path) == "bak"
        && matches!(
            path_extension_lower(&path.with_extension("")).as_str(),
            "ass" | "ssa"
        )
}

// Windows MetadataExt::number_of_links requires nightly Rust.
fn link_count(file: &File) -> io::Result<u32> {
    const FILE_STANDARD_INFO: i32 = 1;
    #[derive(Default)]
    #[repr(C)]
    struct FileStandardInfo {
        allocation_size: i64,
        end_of_file: i64,
        number_of_links: u32,
        delete_pending: u8,
        directory: u8,
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetFileInformationByHandleEx(
            file: RawHandle,
            class: i32,
            info: *mut FileStandardInfo,
            size: u32,
        ) -> i32;
    }
    let mut info = FileStandardInfo::default();
    // SAFETY: the handle is borrowed for this call and the writable buffer
    // has the C layout and size of the requested FILE_STANDARD_INFO.
    let success = unsafe {
        GetFileInformationByHandleEx(
            file.as_raw_handle(),
            FILE_STANDARD_INFO,
            &mut info,
            std::mem::size_of::<FileStandardInfo>() as u32,
        )
    };
    if success == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(info.number_of_links)
}

pub(super) fn lock_original(path: &Path) -> Result<File, String> {
    const FILE_SHARE_READ: u32 = 1;
    const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;

    // Block writers and renames from the final revision check through staging.
    let original = OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
        .open(path)
        .map_err(|e| format!("Cannot lock the source. Close other editors and try again. {e}"))?;
    let metadata = original
        .metadata()
        .map_err(|e| format!("Cannot inspect the source: {e}"))?;
    if !metadata.is_file() || metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
        return Err("Replacement requires a regular file without links or junctions".to_string());
    }
    if metadata.permissions().readonly() {
        return Err("Source is read-only. Save a new copy instead.".to_string());
    }
    if link_count(&original).map_err(|e| format!("Cannot verify the source link count: {e}"))? != 1
    {
        return Err("Cannot replace a hard-linked source. Save a new copy instead.".to_string());
    }
    Ok(original)
}

fn create_exclusive(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .share_mode(0)
        .open(path)
}

fn save_backup(
    original: &File,
    original_len: u64,
    backup_name: &str,
    is_allowed: &impl Fn(&Path) -> bool,
) -> Result<File, String> {
    let backup = Path::new(backup_name);
    validate_output_path(backup_name, "Backup")?;
    check_scope_allows(is_allowed, backup, "Backup")?;
    check_scope_allows_resolved(is_allowed, backup, "Backup")?;
    let mut saved = create_exclusive(backup).map_err(|e| {
        if e.kind() == io::ErrorKind::AlreadyExists {
            format!("Backup already exists at {backup_name}. Move it to a safe location before retrying, or save a new copy.")
        } else {
            format!("Cannot create backup {backup_name}. Source unchanged. {e}")
        }
    })?;
    let mut reader = original.take(MAX_TEXT_SIZE + 1);
    let backup_result = io::copy(&mut reader, &mut saved).and_then(|written| {
        if written != original_len {
            return Err(io::Error::other("Source size changed during backup"));
        }
        saved.sync_all()
    });
    backup_result.map_err(|e| {
        format!(
            "Source unchanged. Backup may be incomplete. Check {backup_name} before retrying. {e}"
        )
    })?;
    Ok(saved)
}

pub(super) fn replace(
    original: File,
    original_len: u64,
    mode: StyleReplacement,
    source_path: &str,
    source_parent: &Path,
    edited: &[u8],
    is_allowed: &impl Fn(&Path) -> bool,
) -> Result<(), String> {
    static NEXT_ID: AtomicU64 = AtomicU64::new(0);
    let source = Path::new(source_path);
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let temp = source.with_file_name(format!("ssahdrify-{}-{id}.tmp", std::process::id()));
    validate_output_path(&temp.to_string_lossy(), "Temporary output")?;
    check_scope_allows(is_allowed, &temp, "Temporary output")?;
    check_scope_allows_resolved(is_allowed, &temp, "Temporary output")?;

    // Hold the exclusive backup handle until after the final rename.
    let (_saved, backup_hint) = match mode {
        StyleReplacement::WithBackup => {
            let name = format!("{source_path}.bak");
            let saved = save_backup(&original, original_len, &name, is_allowed)?;
            (Some(saved), format!("Keep the original backup at {name}."))
        }
        StyleReplacement::WithoutBackup => (None, "No backup was created.".to_string()),
    };

    let mut staged = create_exclusive(&temp).map_err(|e| {
        format!("Cannot create temporary output. Source unchanged. {backup_hint} {e}")
    })?;
    let recovery = |e: io::Error| {
        format!(
            "Replacement failed. {backup_hint} Check the source and temporary file {} before retrying. {e}",
            temp.display()
        )
    };
    staged
        .write_all(edited)
        .and_then(|()| staged.sync_all())
        .map_err(recovery)?;
    if source
        .parent()
        .and_then(|p| p.canonicalize().ok())
        .as_deref()
        != Some(source_parent)
    {
        return Err(recovery(io::Error::other(
            "Source directory changed during replacement",
        )));
    }
    // Windows needs both handles closed for the same-directory rename.
    // Never remove the source or clean up a partial output by pathname.
    drop(staged);
    drop(original);
    super::move_file_windows(&temp, source, true).map_err(recovery)
}
