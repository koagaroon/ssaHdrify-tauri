use std::borrow::Cow;
use tauri::{
    http::{header, HeaderValue, Response},
    webview::NewWindowResponse,
    Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

const LABEL: &str = "licenses";
const DOCUMENT: &str = "/third-party-notices.txt";
const INTRO: &str = include_str!("../../src/assets/licenses/document-intro.txt");
const TEMPLATE: &str = include_str!("../../src/assets/licenses/document.html");
const MARKER: &str = "<!--notices-->";

fn render_document(notices: &str) -> String {
    let (header, footer) = TEMPLATE
        .split_once(MARKER)
        .expect("license document placeholder");
    let mut document = String::with_capacity(TEMPLATE.len() + INTRO.len() + notices.len());
    document.push_str(header);
    document.push_str("<div>");
    // A single multi-megabyte text node stalls WebView2's Find on page.
    // Keep one continuous document with smaller layout blocks, breaking only at line ends.
    for (index, line) in INTRO
        .split_inclusive('\n')
        .chain(["\n"])
        .chain(notices.split_inclusive('\n'))
        .enumerate()
    {
        if index != 0 && index % 64 == 0 {
            document.push_str("</div><div>");
        }
        for ch in line.chars() {
            match ch {
                '&' => document.push_str("&amp;"),
                '<' => document.push_str("&lt;"),
                '>' => document.push_str("&gt;"),
                _ => document.push(ch),
            }
        }
    }
    document.push_str("</div>");
    document.push_str(footer);
    document
}

fn serve_document(response: &mut Response<Cow<'static, [u8]>>) {
    if !response.status().is_success() {
        return;
    }
    let Ok(notices) = std::str::from_utf8(response.body()) else {
        return;
    };
    let html = render_document(notices);
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/html; charset=utf-8"),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    *response.body_mut() = Cow::Owned(html.into_bytes());
}

fn show_document(main: WebviewWindow, chinese: bool) -> tauri::Result<()> {
    let title = if chinese {
        "SSA HDRify — 许可证 · Ctrl+F 查找"
    } else {
        "SSA HDRify — Licenses · Ctrl+F to find"
    };
    if let Some(reader) = main.get_webview_window(LABEL) {
        reader.set_title(title)?;
        reader.unminimize()?;
        return reader.set_focus();
    }

    let origin = main.url()?.origin();
    WebviewWindowBuilder::new(
        &main,
        LABEL,
        WebviewUrl::App(DOCUMENT.trim_start_matches('/').into()),
    )
    .parent(&main)?
    .title(title)
    .inner_size(860.0, 680.0)
    .min_inner_size(420.0, 300.0)
    .center()
    .disable_javascript()
    .browser_accelerator_keys(true)
    .on_navigation(move |url| url.origin() == origin && url.path() == DOCUMENT)
    .on_new_window(|_, _| NewWindowResponse::Deny)
    .on_web_resource_request(|request, response| {
        if request.uri().path() == DOCUMENT {
            serve_document(response);
        }
    })
    .build()?;
    Ok(())
}

// WebView2 window creation must run outside the synchronous IPC handler.
#[tauri::command]
pub async fn open_license_document(
    window: WebviewWindow,
    chinese: bool,
) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("Only the main window can open licenses");
    }
    show_document(window, chinese).map_err(|error| {
        log::warn!("Could not open the license document: {error}");
        "Could not open the license document"
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_original_utf8_as_inert_text_across_blocks() {
        let original = format!(
            "得意黑\n<script>untrusted()</script>\n& <Smiley> &lt;\n{}",
            include_str!(concat!(env!("OUT_DIR"), "/cli-third-party-notices.txt"))
        );
        let mut response = Response::builder()
            .header(header::CONTENT_TYPE, "text/plain")
            .body(Cow::Owned(original.clone().into_bytes()))
            .unwrap();
        serve_document(&mut response);
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            "text/html; charset=utf-8"
        );
        assert_eq!(
            response.headers()[header::X_CONTENT_TYPE_OPTIONS],
            "nosniff"
        );
        let html = std::str::from_utf8(response.body()).unwrap();
        assert!(!html.contains("<script>"));
        assert!(html.contains("script-src 'none'"));
        let (header, footer) = TEMPLATE.split_once(MARKER).unwrap();
        let body = html
            .strip_prefix(header)
            .unwrap()
            .strip_prefix("<div>")
            .unwrap()
            .strip_suffix(footer)
            .unwrap()
            .strip_suffix("</div>")
            .unwrap();
        assert!(body.contains("</div><div>"));
        assert!(body
            .split("</div><div>")
            .all(|part| part.lines().count() <= 64));
        let recovered = body
            .replace("</div><div>", "")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&amp;", "&");
        assert_eq!(recovered, format!("{INTRO}\n{original}"));
    }
}
