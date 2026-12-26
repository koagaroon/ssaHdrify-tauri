pub mod dropzone;
pub mod encoding;
pub mod font_cache;
pub mod font_cache_commands;
pub mod fonts;
pub mod fs_policy;
mod ipc_commands;
mod license_document;
pub mod safe_io;
mod startup;
#[cfg(test)]
pub(crate) mod test_support;
pub mod util;

use tauri::Manager;

pub fn run() {
    let mut context = tauri::generate_context!();
    let windows = startup::defer_windows(&mut context.config_mut().app.windows);
    let builder = tauri::Builder::default();
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(move |app| {
            // Tauri panics on a returned setup error, before run() can report it.
            if let Err(failure) = startup::initialize(app, &windows) {
                failure.report_and_exit();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            license_document::open_license_document,
            ipc_commands::expand_dropped_paths,
            ipc_commands::read_text_detect_encoding,
            ipc_commands::read_timing_map_file,
            ipc_commands::find_system_font,
            ipc_commands::subset_font_bytes,
            ipc_commands::preflight_font_directory,
            ipc_commands::preflight_font_files,
            ipc_commands::scan_font_directory,
            ipc_commands::scan_font_files,
            // Atomic-only control path: keep cancellation immediately available
            // even when Tauri's blocking pool is busy with font or file work.
            fonts::cancel_font_scan,
            ipc_commands::resolve_user_font,
            ipc_commands::remove_font_source,
            ipc_commands::clear_font_sources,
            ipc_commands::open_font_cache,
            ipc_commands::detect_font_cache_drift,
            ipc_commands::rescan_font_cache_drift,
            ipc_commands::clear_font_cache,
            ipc_commands::lookup_font_family,
            ipc_commands::safe_output_path_exists,
            ipc_commands::safe_find_selected_input_conflicts,
            ipc_commands::safe_write_text_file,
            ipc_commands::safe_write_style_edit_output,
            ipc_commands::safe_copy_file,
            ipc_commands::safe_rename_file,
        ])
        .run(context)
        .unwrap_or_else(|_| startup::Failure::Runtime.report_and_exit());
}
