use crate::{font_cache, font_cache_commands, fonts, fs_policy};
use tauri::{utils::config::WindowConfig, Manager, WebviewWindowBuilder};

#[derive(Debug, PartialEq, Eq)]
pub(super) enum Failure {
    Runtime,
    Logging,
    FileAccess,
    DataFolder,
    FontIndex,
    Window,
}

impl Failure {
    pub(super) fn report_and_exit(self) -> ! {
        // Startup can fail before WebView2 or logging is available. Keep paths,
        // backend diagnostics and CLI-only recovery options out of the dialog.
        let message = match self {
            Self::Runtime => "Could not start the application runtime. Restart the app.\n无法启动应用运行环境，请重新打开应用。",
            Self::Logging => "Could not open the application log. Check available disk space and write access.\n无法打开应用日志，请检查磁盘空间和写入权限。",
            Self::FileAccess => "Could not initialize file access. No files can be processed.\n无法初始化文件访问，不能处理文件。",
            Self::DataFolder => "Could not locate the Windows app data folder. Check the APPDATA setting.\n无法找到 Windows 应用数据文件夹，请检查 APPDATA 设置。",
            Self::FontIndex => "Could not open the font index. Check disk space and access to the app data folder.\n无法打开字体索引，请检查磁盘空间和应用数据文件夹的访问权限。",
            Self::Window => "Could not open the main window. Check that Microsoft Edge WebView2 Runtime is installed and up to date.\n无法打开主窗口，请检查 Microsoft Edge WebView2 运行时是否已安装并更新到最新版本。",
        };
        rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Error)
            .set_title("SSA HDRify — Startup failed / 启动失败")
            .set_description(message)
            .show();
        std::process::exit(1)
    }
}

// By default Tauri opens configured windows before our setup callback. Defer
// just those windows so WebView2 creation errors reach the same native dialog.
pub(super) fn defer_windows(config: &mut [WindowConfig]) -> Vec<WindowConfig> {
    let mut windows = Vec::new();
    for window in config.iter_mut().filter(|w| w.create) {
        windows.push(window.clone());
        window.create = false;
    }
    windows
}

pub(super) fn initialize(app: &mut tauri::App, windows: &[WindowConfig]) -> Result<(), Failure> {
    // Register the logger before helpers that may emit startup warnings.
    let level = if cfg!(debug_assertions) {
        log::LevelFilter::Info
    } else {
        log::LevelFilter::Warn
    };
    app.handle()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(level)
                .timezone_strategy(tauri_plugin_log::TimezoneStrategy::UseLocal)
                .build(),
        )
        .map_err(|_| Failure::Logging)?;

    let scope = fs_policy::init_app_fs_scope(app).map_err(|_| Failure::FileAccess)?;
    if !app.manage(scope) {
        return Err(Failure::FileAccess);
    }
    fonts::init_system_dirs();

    let app_data_dir = font_cache::unified_app_data_dir().map_err(|_| Failure::DataFolder)?;
    if let Ok(legacy) = app.path().app_data_dir() {
        font_cache_commands::migrate_legacy_gui_cache(&legacy, &app_data_dir);
    }
    fonts::init_user_font_db(&app_data_dir).map_err(|_| Failure::FontIndex)?;
    // The cache is optional. System fonts remain available if it cannot open.
    if let Err(e) = font_cache_commands::init_gui_font_cache(&app_data_dir) {
        log::warn!("GUI font cache init failed: {e}. Cache will be unavailable.");
    }

    create_windows(windows, |window| {
        WebviewWindowBuilder::from_config(app, window)
            .and_then(|builder| builder.build())
            .map(|_| ())
    })
}

fn create_windows<E>(
    windows: &[WindowConfig],
    mut create: impl FnMut(&WindowConfig) -> Result<(), E>,
) -> Result<(), Failure> {
    for window in windows {
        create(window).map_err(|_| Failure::Window)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_automatic_windows_are_deferred_and_creation_errors_reach_startup() {
        let mut config: tauri::Context<tauri::Wry> = tauri::generate_context!();
        let windows = &mut config.config_mut().app.windows;
        let mut dormant = windows[0].clone();
        dormant.create = false;
        dormant.label = "dormant".into();
        windows.push(dormant);

        let deferred = defer_windows(windows);
        assert_eq!(deferred.len(), 1);
        assert_eq!(deferred[0].label, "main");
        assert_eq!(deferred[0].title, windows[0].title);
        assert!(windows.iter().all(|window| !window.create));
        assert!(defer_windows(windows).is_empty());

        let mut calls = Vec::new();
        let result = create_windows(&deferred, |window| {
            calls.push(window.label.clone());
            Err("WebView2 is unavailable")
        });
        assert_eq!(calls, ["main"]);
        assert_eq!(result, Err(Failure::Window));
    }
}
