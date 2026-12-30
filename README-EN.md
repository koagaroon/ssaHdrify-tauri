# SSA HDRify

[简体中文](README.md) · **English**

[![License: GPL v3](https://img.shields.io/badge/License-GPL%20v3-blue.svg)](LICENSE) [![GitHub release](https://img.shields.io/github/v/release/koagaroon/ssaHdrify-tauri)](https://github.com/koagaroon/ssaHdrify-tauri/releases) ![Platform](https://img.shields.io/badge/release%20platform-Windows-blue)

**SSA HDRify prepares subtitles for high dynamic range (HDR) playback.** Convert SSA/ASS subtitle colors, adjust timing, embed fonts, rename files in batches and edit styles. Your video stays unchanged.

Built with **Tauri, React, TypeScript and Rust**, SSA HDRify provides a desktop app and a command-line tool that share the same subtitle engine. Both run as portable executables on Windows. The desktop interface supports English and Chinese. Choose a Cool gray or Warm gray palette and use light, dark or system mode.

This is a Tauri rewrite of the original Python [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify). See [Origin and Derivative Work](#origin-and-derivative-work) for its lineage and licensing.

[Download](https://github.com/koagaroon/ssaHdrify-tauri/releases/latest) · [Desktop usage](#usage) · [Style Edit](#style-edit) · [CLI examples](#quick-examples) · [Architecture](#architecture)

<a name="界面预览--screenshots"></a>

### Screenshots

These **v1.11.1** screenshots show HDR Convert and Style Edit. Select an image to view it at full size.

|                                                                                                      English · Dark theme                                                                                                       |                                                                                                       Chinese · Light theme                                                                                                        |
| :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
|                [<img src="docs/screenshots/hdr-convert-dark-en.jpg" alt="HDR conversion with the 203-nit reference white preset (English, dark theme)" width="450"/>](docs/screenshots/hdr-convert-dark-en.jpg)                 |                [<img src="docs/screenshots/hdr-convert-light-zh.jpg" alt="HDR conversion with the 203-nit reference white preset (Chinese, light theme)" width="450"/>](docs/screenshots/hdr-convert-light-zh.jpg)                 |
| [<img src="docs/screenshots/style-edit-dark-en.jpg" alt="Style Edit preview of a font and size change for the English style across four episodes (English, dark theme)" width="450"/>](docs/screenshots/style-edit-dark-en.jpg) | [<img src="docs/screenshots/style-edit-light-zh.jpg" alt="Style Edit preview of a font and size change for the English style across four episodes (Chinese, light theme)" width="450"/>](docs/screenshots/style-edit-light-zh.jpg) |

<details>
<summary>See Time Shift, Font Embed and Batch Rename</summary>

|                                                                                               English · Dark theme                                                                                                |                                                                                                Chinese · Light theme                                                                                                 |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| [<img src="docs/screenshots/timing-shift-dark-en.jpg" alt="Timing map preview with separate offsets for the opening and dialogue (English, dark theme)" width="450"/>](docs/screenshots/timing-shift-dark-en.jpg) | [<img src="docs/screenshots/timing-shift-light-zh.jpg" alt="Timing map preview with separate offsets for the opening and dialogue (Chinese, light theme)" width="450"/>](docs/screenshots/timing-shift-light-zh.jpg) |
|       [<img src="docs/screenshots/font-embed-dark-en.jpg" alt="Font Embed showing three system fonts found across four files (English, dark theme)" width="450"/>](docs/screenshots/font-embed-dark-en.jpg)       |       [<img src="docs/screenshots/font-embed-light-zh.jpg" alt="Font Embed showing three system fonts found across four files (Chinese, light theme)" width="450"/>](docs/screenshots/font-embed-light-zh.jpg)       |
| [<img src="docs/screenshots/batch-rename-dark-en.jpg" alt="Batch Rename pairing each episode with Chinese and English subtitles (English, dark theme)" width="450"/>](docs/screenshots/batch-rename-dark-en.jpg)  | [<img src="docs/screenshots/batch-rename-light-zh.jpg" alt="Batch Rename pairing each episode with Chinese and English subtitles (Chinese, light theme)" width="450"/>](docs/screenshots/batch-rename-light-zh.jpg)  |

</details>

---

<a name="目录--contents"></a>

## Contents

- [Download](#download)
- [Features](#features)
- [Supported Formats](#supported-formats)
- [Usage](#usage)
  - [Appearance and keyboard shortcuts](#appearance-and-keyboard-shortcuts) · [Style Edit](#style-edit)
- [CLI Usage](#cli-usage)
- [Background](#background)
- [How HDR Conversion Works](#how-hdr-conversion-works)
- [Build from Source](#build-from-source)
- [Architecture](#architecture)
- [Credits](#credits)
- [License](#license)

---

<a name="下载--download"></a>

## Download

Download the portable Windows executables from [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases). No installer is needed. Choose the latest stable build for everyday use.

> [!NOTE]
> The same page lists preview builds for testing fixes and improvements before a stable release.

The `*` in each filename stands for the version number. Choose the file you need.

- **Desktop app** `ssahdrify_v*_x64.exe` — double-click to open the graphical user interface (GUI).
- **Command-line app** `ssahdrify-cli_v*_x64.exe` — use the command-line interface (CLI) for batch jobs and scripts. See [Quick Examples](#quick-examples) to get started.

Windows releases target **Windows 10/11 x64 (64-bit Intel/AMD)**. Windows 7/8/8.1 and 32-bit Windows are unsupported. The oldest compatible Windows 10 build has not been verified.

**The GUI requires an installed, up-to-date Microsoft Edge WebView2 Runtime**. It is normally present on Windows 11 and most Windows 10 devices. If it is missing, install the Evergreen Runtime from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/). These portable executables do not install it automatically. **The CLI embeds its JavaScript engine and does not require WebView2**. Neither executable needs a separate Node.js, npm, Rust, or Deno installation.

The project supports Windows 10/11 x64 only, including source builds and releases. Linux and macOS compatibility is no longer maintained.

---

<a name="功能--features"></a>

## Features

| Tab                                               | Description                                                                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[HDR Color Conversion](#hdr-color-conversion)** | Convert subtitle colors for BT.2100 PQ or HLG playback.                                                                                                                                                 |
| **[Timing Shift](#timing-shift)**                 | Shift subtitles in batches. Use a single offset (optionally after a chosen time) or import a `.json` or `.csv` timing map and preview the results.                                                      |
| **[Font Embedding](#font-embedding)**             | Identify fonts used by a subtitle, find them in local or system sources and embed the required subsets in the ASS file.                                                                                 |
| **[Batch Rename](#batch-rename)**                 | Match subtitles to video filenames. Adjust pairings manually or keep several languages as separate subtitle files for one video.                                                                        |
| **[Style Edit](#style-edit)**                     | Change fonts and sizes in ASS and SSA. On desktop, edit an existing ASS style, change selected properties across files by name, or apply presets to groups. Review the combined changes and write once. |

> [!TIP]
> **Non-ASCII paths are fully supported** — File paths containing Chinese, Japanese, or other non-ASCII characters are handled correctly. Tauri and Rust use native Unicode APIs under the hood.

---

<a name="支持格式--supported-formats"></a>

## Supported Formats

Each tool accepts different subtitle formats. **HDR Convert** converts `.srt`, `.sub` and `.vtt` to ASS before processing.

| Workflow             | `.ass` / `.ssa`       | `.srt`                | `.sub`                | `.vtt`                                             | `.sup`                               |
| -------------------- | --------------------- | --------------------- | --------------------- | -------------------------------------------------- | ------------------------------------ |
| HDR Color Conversion | native                | convert to ASS        | convert to ASS        | basic text cues convert to ASS                     | no                                   |
| Timing Shift         | preserve format       | preserve format       | preserve format       | Rebuilds basic cues and loses some WebVTT metadata | no                                   |
| Font Embedding       | yes                   | no                    | no                    | no                                                 | no                                   |
| Style Edit           | yes                   | no                    | no                    | no                                                 | no                                   |
| `diagnose-fonts`     | yes                   | no                    | no                    | no                                                 | no                                   |
| Batch Rename         | pair, copy, or rename | pair, copy, or rename | pair, copy, or rename | pair, copy, or rename                              | Pair, copy or rename without parsing |
| `chain`              | depends on steps      | depends on steps      | depends on steps      | only where the chosen step accepts `.vtt`          | no                                   |

> [!NOTE]
> Here `.sub` means MicroDVD text subtitles. Blu-ray PGS `.sup` and VobSub `.sub/.idx` are image subtitle formats, so HDR text color conversion, Timing Shift, ASS font embedding, and `diagnose-fonts` do not apply. `.sup` is only paired, copied, or renamed as an opaque sidecar in Batch Rename. To turn image subtitles into text subtitles, use a dedicated subtitle conversion/OCR tool first.

ASS/SSA timing operations follow the `Format:` declaration in `[Events]`, including reordered fields and signed Layer values. The supported format requires `Text` last and unambiguous Start/End fields. Unsupported declarations produce an explicit error. Standard ASS field order is recommended for compatibility across players.

---

<a name="使用方法--usage"></a>

## Usage

### Appearance and Keyboard Shortcuts

Open **Appearance** in the top-right corner. Choose **Cool gray** (default) or **Warm gray** independently of light, dark or system mode. Upgrades keep your existing mode. **Interface scale** adjusts the whole app from 90% to 150% in steps of 10 percentage points. Click the percentage to restore the default (100%). At larger scales, you can scroll wide tables horizontally in a narrow window. Your palette, mode and scale are saved on this device. The title bar has larger minimize, maximize/restore and close buttons.

**Appearance** lists shortcuts for choosing files, switching tabs and zooming. You can also use `Ctrl+=` to zoom in. To use `Ctrl+O` or `Ctrl+1`–`Ctrl+5`, close any popups or dialogs and move focus outside text boxes and dropdowns first. These shortcuts are unavailable while processing.

| Shortcut                       | Action                                                 |
| ------------------------------ | ------------------------------------------------------ |
| `Ctrl+O`                       | Choose files on the current tab                        |
| `Ctrl+1` – `Ctrl+5`            | Switch tabs in order from HDR Convert to Style Edit    |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Increase, decrease or reset interface scale to 100%    |
| `Ctrl+Enter`                   | Apply the current Style Edit changes in memory         |
| `Ctrl+Z`                       | Undo the last applied style change outside text fields |

Hover over a single-choice dropdown, such as the preset list, and scroll to change options without clicking. The wheel skips disabled options and stops at either end without scrolling the page. Move the pointer outside the dropdown to scroll the page. Moving across a dropdown while typing leaves the text field focused.

<a name="字幕编码与写入确认--subtitle-encoding-and-file-changes"></a>

### Subtitle Encoding and File Changes

HDR Convert, Timing Shift, Font Embedding and Style Edit detect each file’s encoding automatically. Short files can be ambiguous. The same bytes can represent Chinese text in GBK and entirely different text in UTF-8. Open **Preview text** to inspect a file. If the text looks wrong, change **Input encoding** and check again. A manual choice applies to the entire batch in that tab. Process files with different encodings separately.

Automatic detection warns when a guess relies on only 1–24 non-ASCII bytes. Some incorrect guesses can still look valid. Invalid byte sequences or a conflict with the file’s byte-order mark (BOM) block writing that file. Overwrite and in-place rename confirmations start on **Cancel**. Press Esc to cancel.

<a name="hdr-色彩转换--hdr-color-conversion"></a>

### HDR Color Conversion

1. Choose a PQ or HLG curve (EOTF).
2. Set the target subtitle brightness. The default is 203 nits.
3. Select one or more subtitle files.
4. Click **Convert**.
5. The default output extension is `.hdr.ass`. You can change it.

> **Parameter guide**
>
> | Parameter         | Default  | Description                                                                                                                     |
> | ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
> | EOTF curve        | PQ       | Choose PQ (ST 2084) for HDR10 or Dolby Vision and HLG for broadcast HDR.                                                        |
> | Target brightness | 203 nits | Peak SDR subtitle brightness (BT.2408 reference value). Lower it if subtitles look too bright or raise it if they look too dim. |

HLG uses a 1,000-nit reference peak. Set it between 1 and 1,000 nits to avoid turning different light grays into the same white. PQ accepts 1–10,000 nits. Both default to 203 nits.

WebVTT conversion preserves nested bold, italic and underline tags, including tags with classes. For example, `<b.red>` produces bold text. Class names do not set colors.

<a name="时间轴偏移--timing-shift"></a>

### Timing Shift

1. Select one or more subtitle files.
2. Choose **Single offset** and enter an offset and direction (**Faster** or **Slower**). You can limit the change to lines after a chosen timestamp. To adjust different segments separately, choose **Timing map (.json / .csv)** and import a rule file.
3. Preview the rules and shifted timings in real time.
4. Export the subtitles.

<a name="字体嵌入--font-embedding"></a>

### Font Embedding

Open **Font Embed** to check for changes to saved font folders. If the index is incompatible or a folder has changed, choose **Review cache** here. You can keep working without clearing anything. After a successful rescan or reset, the dialog closes and the result appears in this tab.

1. Click **Select Subtitle File(s)** to choose one or more ASS/SSA files.
2. The app detects the fonts used by the subtitle and checks added sources, the font cache and system fonts in that order.
3. Check the main panel for local font coverage (N / M) and missing families. Each font shows its source (Local, Cache or System) and status (Found or Missing).
4. Save beside each source subtitle (default) or choose a folder. The second option places all output files in one folder and skips duplicate names.
5. Click **Embed Selected Fonts** to write the font subsets into `.embedded.ass` files.

SSA HDRify keeps numeric ASS font weights such as `\b600` (Semibold) and `\b900` (Black). DirectWrite matches installed Windows fonts. A nearby weight may be used if the requested face is unavailable. If a font’s size or modification time changes after analysis, rescan the font source and analyze the subtitles again before embedding.

Open **Font Sources** to use fonts without installing them on your system. **Add Folder** scans only the selected folder. **Add Font Library** also scans all its subfolders.

Large folders and nested libraries show progress during discovery and parsing. You can cancel at any time. The app asks for confirmation before scanning a source with about 5,000 font files or 5 GiB of content. To stay within [scan and cache limits](#limitations), unusually large, changing, unreadable or cancelled sources may stop early or remain available only for this session. The app reports this on screen or in the log. Recursive scans skip symbolic links, junctions and other reparse points.

> **Font Name Matching**
>
> The tool reads each font's OpenType `name` table and indexes supported localized family, typographic-family, full-face, and PostScript name variants (English, Chinese, etc.), with built-in safety caps against abnormal fonts. An ASS script referencing any supported name resolves to the same font file. The ASS `@FamilyName` vertical-writing prefix is treated as the same font.
>
> For `.ttc` / `.otc` collections, the matched face index is extracted and embedded as a single-face subset. The ASS `[Fonts]` `fontname:` line is a generated attachment label, such as `dream_han_serif_sc_w22.ttf`. It does not mean the source file had to be `.ttf`. Matching relies on the preserved internal `name` table in the subset font.

Skera preserves localized font names and changes in character width across font weights. SSA HDRify rebuilds legacy Windows symbol mappings after subsetting and omits redundant monochrome bitmaps when scalable outlines are available. If a font relies entirely on those bitmaps, SSA HDRify skips the font and reports the problem.

<a name="样式编辑--style-edit"></a>

### Style Edit

Select one or more subtitle files in **Style Edit**. **Apply changes** puts edits in the preview. You can **Undo** them before choosing **Write** to save the files.

#### Edit an existing ASS style

To darken the outline across a season, you can start with one episode and skip creating a preset.

1. Click the style name in that episode’s preview row, or click **Edit style** under **Select by style name**. If several rows share a name, choose a file and line under **Starting style**. The editor shows the properties present in that row, including edits already applied in the preview.
2. Click the swatch beside **Outline color** or type a color in `&HAABBGGRR` format. The picker keeps the starting row’s transparency. To switch to a different row after editing, choose **Reset values** first.
3. By default, only the starting row changes. To update the whole season, check **Apply to all … ASS rows with this name across the loaded files** and click **Apply changes**. Each matching row gets the new outline color, including its transparency. Other properties, such as each episode’s font and size, stay as they were. If a target lacks a changed property, the app applies none of this batch.

#### Quick edit and Advanced ASS

- **Quick edit** (ASS or SSA) changes the font family, size or both. You can limit font replacement to one source family.
- **Advanced ASS** (desktop) accepts one standard ASS `Style:` line. Paste your own or click **Use example**, then edit individual values below the line.

```text
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1
```

#### Apply different presets to dialogue and signs across a season

For bilingual dialogue, use **Only** on the Chinese style, apply its preset, then do the same for the English style. Click **Write** once. If you select just those two styles, the opening and ending styles stay unchanged.

1. Open **Advanced ASS** and load a style line. Choose **Clear properties**, check **Outline width** and enter `2.5`. For all 22 properties, choose **Full style**.
2. To reuse these settings, click **Save as new**. The suggested name comes from the pasted line. You can change it to “Dialogue outline”.
3. Under **Select by style name**, find the dialogue style, for example `Default`, and click **Only** next to it. This selects every row with that exact name across all loaded files. Each name appears once with file and row counts. To combine groups, check multiple names. You can also adjust individual rows in the preview.
4. Click **Apply changes** (`Ctrl+Enter`). This keeps the edit in memory and clears the selection for the next group. Select the sign style, for example `Signs`, load a different preset and apply again. If you change the same property on the same row twice, the later value wins. Other applied properties stay in place.
5. Expand rows in the combined preview to compare old and new values. **Undo** (`Ctrl+Z` outside text fields) reverses the most recent **Apply changes** action. You can undo up to 20 actions, one at a time.
6. Click **Write** once for all applied changes. The button stays at the bottom while you scroll.

**Write** becomes available once you have applied at least one change and there are no new edits selected. Apply the last group or clear the new selection before writing. While changes are pending, the file list and input encoding are locked. To start over, choose **Discard all** and confirm. This clears all pending edits and undo history.

#### Save copies or replace originals

By default, **Write** creates `.styled.ass` or `.styled.ssa` files beside the originals and leaves existing outputs untouched. The `style-edit` command continues to write to separate files.

> [!WARNING]
> **Replace originals** is available only in the desktop app. **Backups are off by default.** Without a backup, you cannot undo an overwrite. Existing `.bak` files stay untouched. Review the file list and backup choice before confirming.
>
> Once writing starts, cancelling leaves completed changes in place. Check each file’s result. Successfully replaced files leave the list. Unfinished edits remain available.
>
> To keep a backup, select **Replace originals**, then **Keep a backup (.bak)**. The app remembers the backup setting and asks you to confirm each batch. With backups on, it saves a copy of each original in the same folder. For example, `episode.ass` gets a backup named `episode.ass.bak`. If the initial check finds an existing backup, the whole batch stops before writing. Move that backup somewhere safe or save new copies instead.
>
> If a backup fails, it may be incomplete. Verify the backup before using it. To restore the original, first move the edited `episode.ass` aside. Then rename `episode.ass.bak` to `episode.ass` in the original folder.

The default preserves the original encoding, byte-order mark and line endings. If the encoding cannot preserve a character, choose UTF-8 without a byte-order mark. Preview again if the source changes.

#### Preset storage and style format

Up to 100 presets are saved locally with their full style line and checked properties. File paths and row selections stay out of presets. You can update, rename, duplicate or delete presets. Duplicate uses the saved version. Use Quick edit for legacy SSA `[V4 Styles]`. The `style-edit` command keeps its font family and size options.

A pasted line needs 23 fields in [standard ASS order](https://github.com/libass/libass/wiki/ASS-File-Format-Guide#style-sections), including the name. Use `&HAABBGGRR` for colors and `-1` (on) or `0` (off) for switches. All fields must pass validation. The editor matches selected properties by each destination’s `Format:` column names and blocks writing if a selected column is missing. Existing style names, dialogue, comments and inline overrides such as `\fn` and `\fs` stay intact.

> [!NOTE]
> Style Edit is available in both the desktop preview UI and the standalone `.\ssahdrify-cli.exe style-edit` subcommand (outside `chain`). Each source file is capped at 50 MiB. In the desktop UI, one selection is capped at 500 files, 200 MiB of source bytes, 200 MiB of decoded text retained in memory, and 2,000 Style rows. If a limit is exceeded, the app rejects the entire selection to keep the preview complete.

<a name="批量重命名--batch-rename"></a>

### Batch Rename

1. Drop a folder of videos and subtitles or click **Select Files** to choose them manually. The app groups files by format.
2. The app extracts episode numbers from common subtitle naming patterns and fills in the pairing table.
3. To fix a missing or incorrect match, choose a subtitle from that row’s dropdown. The app adds the row to the rename queue.
4. Enable **Keep multiple subtitles per video** to keep several languages for one video. Tagged subtitles get names such as `Video.sc.ass` and `Video.tc.ass`.
5. Choose whether to rename in place, copy to the video’s folder or copy to a custom folder.
6. Click **Run**. If a generated name already exists at the destination, the app asks you to confirm before overwriting it.

> **Pairing Algorithm**
>
> Bracket cleanup → priority-ordered episode regex (`S\d+E\d+`, `][NN][`, `- NN`, `第N话`, `EP\d+`) → parallel season-aware scan → `(season, episode)` pairing key → manual selection as the final safety net. Pattern coverage has been validated against multiple real-world fan-sub naming samples, including bilingual CJK titles, external multi-language subtitles, and season-suffix variants.

---

<a name="cli-使用--cli-usage"></a>

## CLI Usage

`ssahdrify-cli` is built from the same source as the GUI and supports HDR Convert (`hdr`), Time Shift (`shift`), Font Embed (`embed`), Batch Rename (`rename`), and Style Edit (`style-edit`). The CLI also provides `chain` (run multiple stream-transform steps with only the last step writing), `refresh-fonts` (build or refresh the CLI font cache), and `diagnose-fonts` (read-only font diagnostics).

<a name="快速示例--quick-examples"></a>

### Quick Examples

To get started in Windows PowerShell or PowerShell 7, follow these steps.

1. Download `ssahdrify-cli_v*_x64.exe` and rename it to `ssahdrify-cli.exe`. If File Explorer hides file extensions, type only `ssahdrify-cli`.
2. Open PowerShell in the folder containing the file. The `.\` prefix tells PowerShell to run the program in that folder.
3. Run the command below. When the help text appears, you’re ready to try an example.

```text
.\ssahdrify-cli.exe --help
```

You can also keep the downloaded filename and substitute it for `ssahdrify-cli.exe` in each example. Replace `input.ass`, `input.srt` and `timing-map.json` with your filenames or paths. Quote paths that contain spaces. Replace placeholders such as `<font-folder>`, including the angle brackets, with real paths and keep the surrounding quotes.

**Copy one example at a time.** For a command that spans lines, copy the whole block, including the backticks at the ends of lines. Omit `--lang` to use the system locale, or put `--lang zh` or `--lang en` before the subcommand to choose the output language.

#### HDR conversion and timing

**Convert ASS subtitle colors using the PQ curve**

```text
.\ssahdrify-cli.exe hdr --eotf pq input.ass
```

**Delay all subtitles by 500 ms**

```text
.\ssahdrify-cli.exe shift --offset +500ms input.ass
```

**Read a GBK-encoded SRT file and delay the subtitles by 500 ms**

```text
.\ssahdrify-cli.exe --input-encoding GBK shift --offset +500ms input.srt
```

**Apply different offsets to different segments using a timing map**

```text
.\ssahdrify-cli.exe shift --map timing-map.json input.srt
```

**Convert to HDR and delay by 500 ms, saving only the final result**

```text
.\ssahdrify-cli.exe chain hdr --eotf pq + shift --offset +500ms input.ass
```

#### Fonts and styles

**Check font availability without writing subtitles**

```text
.\ssahdrify-cli.exe diagnose-fonts --font-dir "<font-folder>" input.ass
```

**Find fonts in one folder and embed them in the subtitle file**

```text
.\ssahdrify-cli.exe embed --font-dir "<font-folder>" input.ass
```

**Search the font library and its subfolders before embedding fonts**

```text
.\ssahdrify-cli.exe embed --recursive-font-dir "<font-library-root>" input.ass
```

**Scan the font library and save font information to the local cache**

Replace `<font-library-root>` with a folder that contains at least one readable font file, either directly or in a subfolder.

```text
.\ssahdrify-cli.exe refresh-fonts --recursive-font-dir "<font-library-root>"
```

**Embed fonts using the existing cache**

```text
.\ssahdrify-cli.exe embed input.ass
```

Choose one of the two style examples below. When a style changes, `style-edit` saves a `.styled.ass` or `.styled.ssa` copy beside the original. It skips unchanged files and reports an error if the copy already exists. Move the existing copy elsewhere before trying again.

**Change the font and size in style definitions**

```text
.\ssahdrify-cli.exe style-edit --font-family "LXGW WenKai" --font-size 56 input.ass
```

**Set the font to Arial and save a UTF-8 copy without a byte order mark (BOM)**

```text
.\ssahdrify-cli.exe style-edit --font-family "Arial" --output-encoding utf-8 input.ass
```

#### Batch matching and copying

**Preview multiple subtitle tracks per video with language suffixes, without writing files**

```text
.\ssahdrify-cli.exe rename "<series-folder>" --langs all --dry-run
```

**Copy each subtitle beside its matching video using the video’s base name**

```text
.\ssahdrify-cli.exe rename "<series-folder>"
```

**Copy matched subtitles to a folder of your choice**

```text
.\ssahdrify-cli.exe rename --mode copy-to-chosen `
  --output-dir "<output-folder>" "<series-folder>"
```

`rename --mode` controls the file operation. The default `copy-to-video` copies each subtitle beside its matched video. `rename` renames the source subtitle in its existing directory. `copy-to-chosen` copies it to the directory supplied through `--output-dir`. `--output-dir` is required with `copy-to-chosen` and is rejected with the other two modes.

A shift-only `chain` preserves the input extension by default. A chain containing HDR conversion or font embedding defaults to `.ass`. Explicit output templates retain the requested filename.

The GUI protects loaded subtitle sources, and the CLI protects inputs selected for the current batch. Ordinary overwrite consent or `--overwrite` does not allow another output to replace these sources. In the GUI, overwrite consent covers destinations included in the preflight confirmation, including destinations whose existence could not be checked. Other paths retain exclusive creation or rename checks. **Replace originals** requires separate confirmation in desktop [Style Edit](#style-edit).

`rename --langs auto` keeps the same default behavior as the GUI. It chooses one subtitle per video, with the output filename matching the video stem exactly (`Video.ass`). `rename --langs all` or an explicit list such as `--langs sc,jp` can plan multiple subtitles for the same video and write them with language suffixes such as `Video.sc.ass` and `Video.jp.srt`. Untagged subtitles still use the exact video name (`Video.ass`). If multiple rows would write to the same target path, the CLI blocks those conflicting rows before writing.

`shift --map <FILE>` uses a read-only timing-map file. It does not run Sushi, alass, FFmpeg, or any audio auto-sync helper. JSON can look like `{"rules":[{"start":"00:00:00.000","end":"00:05:00.000","offset":"+1s","label":"opening"},{"startMs":5000,"offsetMs":-500}]}`. A CSV file may use `start,end,offset,label,enabled`, for example `00:00:00.000,00:05:00.000,+1s,opening,true`. `start` is inclusive, `end` is exclusive, and overlapping rules use the first matching row in file order. The map is parsed and validated before batch processing starts. If validation fails, no subtitles are written.

`style-edit --output-encoding original` keeps the input encoding by default. Use `--output-encoding utf-8` for UTF-8 without a BOM. A dry run also checks character preservation.

<a name="全部子命令--all-subcommands"></a>

### All Subcommands

Append `--help` to a subcommand to see its options. These commands only display help.

<details>
<summary>Show help commands for all nine subcommands</summary>

**HDR conversion**

```text
.\ssahdrify-cli.exe hdr --help
```

**Time shift**

```text
.\ssahdrify-cli.exe shift --help
```

**Font embedding**

```text
.\ssahdrify-cli.exe embed --help
```

**Batch rename**

```text
.\ssahdrify-cli.exe rename --help
```

**Style editing**

```text
.\ssahdrify-cli.exe style-edit --help
```

**Font diagnostics**

```text
.\ssahdrify-cli.exe diagnose-fonts --help
```

**Font cache refresh**

```text
.\ssahdrify-cli.exe refresh-fonts --help
```

**Chaining operations**

```text
.\ssahdrify-cli.exe chain --help
```

**License notices**

```text
.\ssahdrify-cli.exe licenses --help
```

</details>

<a name="全局选项--global-options"></a>

### Global Options

| Option                     | Description                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--lang <en\|zh>`          | Output language. Auto-detected from OS locale when omitted (zh\* → zh, otherwise en)                                            |
| `--json`                   | Emit machine-readable JSON for supported subcommands. See JSON Mode below                                                       |
| `--verbose`                | Show more detailed progress                                                                                                     |
| `--quiet`                  | Suppress normal progress and per-file text warnings. JSON reports retain warning fields                                         |
| `--dry-run`                | Preview planned work without writing files                                                                                      |
| `--overwrite`              | Replace existing output files instead of skipping                                                                               |
| `--output-dir <DIR>`       | Redirect output to a specific directory                                                                                         |
| `--input-encoding <LABEL>` | Subtitle input encoding, default `auto`. Place before `chain`. Timing maps are unaffected.                                      |
| `--no-cache`               | Skip the font cache for this run and leave the cache file untouched                                                             |
| `--cache-file <PATH>`      | Use a specific cache file path instead of the OS default (see Cache Location below)                                             |
| `--fail-fast`              | Abort the batch on the first failed file. Earlier outputs remain. A partially written file may remain at the failed destination |

> **JSON Mode**
>
> `--json` applies to `hdr` / `shift` / `embed` / `rename` / `style-edit` / `chain` and `diagnose-fonts`. Normal subcommands (including `chain` and `--dry-run`) emit a fixed-schema report listing per-file status (`written` / `planned` / `skipped` / `failed`), output path, encoding, warnings, and related fields. Standard error (stderr) can still print human-readable diagnostics. `diagnose-fonts --json` emits the diagnostic report directly. `refresh-fonts` reports status on stderr and does not support `--json`.
>
> With `--diagnose`, JSON includes the full `diagnostics` object even when the terminal displays only the default summary. Without `--diagnose`, the normal JSON schema is unchanged.
>
> **Displaying filenames safely in a terminal**
>
> `--json` output follows RFC 8259, but BiDi format characters (U+200E/U+202E etc.), zero-width characters, and the U+2028/U+2029 line separators are valid in JSON strings and are not additionally escaped. If you use `jq -r` to restore fields such as `.input` / `.output` and then insert or interpolate those values into a terminal (`echo`, prompts, or another CLI's arguments), crafted filenames may affect terminal display. Downstream scripts should sanitize at the terminal output boundary (for example with jq's `gsub` or a wrapping shell tool). The CLI's own human-readable output (without `--json`) already passes every print site through `sanitize_for_display` and is not affected.

Font diagnostics include the requested numeric `weight` in JSON. The existing `bold` field remains available and is true at weights of 600 and above.

<a name="诊断输出--diagnostics"></a>

### Diagnostics

`hdr` / `shift` / `embed` / `rename` / `style-edit` support `--diagnose[=summary|full]`. `--diagnose` and `--diagnose=summary` are equivalent and attach compact diagnostics after the command finishes. `--diagnose=full` lists per-file details, and `embed` also lists font-resolution tiers (font sources passed for this run, persistent cache, system fonts) plus cache status. `chain` and `refresh-fonts` do not support `--diagnose`. Passing it returns an error.

`diagnose-fonts` is the standalone detailed diagnostic command. It is verbose by default and read-only. It does not write output subtitles and does not refresh or modify the font cache. It accepts subtitle inputs and supports `--font-dir`, `--recursive-font-dir`, `--font-file`, `--no-system-fonts`, `--no-cache`, `--cache-file`, `--lang`, and `--json`. Add `--subset-check` explicitly when you need to confirm whether resolved font files can actually be subset. The check runs in memory and does not write subtitles.

`diagnose-fonts` and `embed --diagnose` report a font quality status for the whole batch. `complete` means all font references in the checked files resolved successfully. `incomplete` means there were missing fonts, warnings or skipped optional subset checks. `blocked` indicates a failed file diagnostic, a font resolution error or a failed `--subset-check`.

To prevent diagnostics from running too long on unusual subtitle/font combinations, `--subset-check` allows up to 128 subset calls and about 100 MiB of cumulative subset output per command. After that, remaining checks are marked skipped and one budget-exhausted warning is emitted.

**Check font availability without writing subtitles**

```text
.\ssahdrify-cli.exe diagnose-fonts --font-dir "<font-folder>" input.ass
```

**Also check whether the required glyphs can be extracted, without writing subtitles**

```text
.\ssahdrify-cli.exe diagnose-fonts --subset-check --font-dir "<font-folder>" input.ass
```

**Embed fonts and show a diagnostic summary**

```text
.\ssahdrify-cli.exe embed --diagnose input.ass
```

**Embed fonts and show detailed diagnostics for each file**

```text
.\ssahdrify-cli.exe embed --diagnose=full --font-dir "<font-folder>" input.ass
```

**Require all fonts and stop on the first error with diagnostics**

```text
.\ssahdrify-cli.exe embed --font-dir "<font-folder>" `
  --on-missing fail --fail-fast --diagnose input.ass
```

By default, `embed` uses `--on-missing warn`. It embeds the fonts it can and reports missing fonts or subset failures as warnings. The summary says `written with warnings / incomplete` when the file was written but some fonts could not be embedded.

<a name="字体缓存--font-cache"></a>

### Font Cache

Each time `embed` starts, it normally scans the files under each `--font-dir` (one level) or `--recursive-font-dir` (including subfolders) to build a lookup table. This can take several seconds to tens of seconds, or minutes for over 5,000 fonts. Run `refresh-fonts` once to store font metadata in a **persistent font cache** on disk (SQLite). Subsequent `embed` commands reuse the cache while it remains valid. This saves time when processing episodes in batches.

<a name="工作流--workflow"></a>

#### Workflow

**Scan two font folders without searching their subfolders**

```text
.\ssahdrify-cli.exe refresh-fonts --font-dir "<anime-font-folder>" `
  --font-dir "<latin-font-folder>"
```

**Alternatively, scan one font library and all its subfolders**

```text
.\ssahdrify-cli.exe refresh-fonts --recursive-font-dir "<font-library-root>"
```

**Embed fonts using the cache**

```text
.\ssahdrify-cli.exe embed input.ass
```

**Use both the cache and a project font folder for this run**

```text
.\ssahdrify-cli.exe embed --font-dir "<project-font-folder>" input.ass
```

**Bypass the cache for this run and keep the saved cache file**

```text
.\ssahdrify-cli.exe --no-cache embed --font-dir "<font-folder>" input.ass
```

**Rescan the two folders to update the cache after fonts change**

```text
.\ssahdrify-cli.exe refresh-fonts --font-dir "<anime-font-folder>" `
  --font-dir "<latin-font-folder>"
```

<a name="缓存位置--cache-location"></a>

#### Cache Location

The Windows CLI uses `%APPDATA%/ssahdrify/cli_font_cache.sqlite3` by default. Keeping this cache separate from the GUI cache avoids lock contention.

Use `--cache-file <PATH>` to choose a different path.

<a name="漂移检测--drift-detection"></a>

#### Drift Detection

At startup, `embed` validates each cached source's directory inventory and candidate-font metadata, including nested folders for recursive sources. If drift is detected (meaning you added, deleted, replaced, or renamed font files or folders), the CLI lists the changed source and its scan scope on stderr, automatically falls back to no-cache mode for this run (using explicit font sources or system fonts), and tells you to run `refresh-fonts`. **The cache is never silently rebuilt** — cache writes are always triggered explicitly by `refresh-fonts`.

<a name="限制--limitations"></a>

#### Limitations

- `--font-dir` and GUI **Add Folder** always scan one level. Only `--recursive-font-dir` and **Add Font Library** recurse. The same root can be tracked independently in both scopes.
- The font cache tracks at most 256 sources. A recursive scan is also bounded to 4096 real directories, 64 levels, 50,000 candidate font files, 128 GiB of candidate-file data, and 200,000 directory entries.
- Each cached source can store up to **32,768 font faces**. If a source exceeds that limit, the scan is cancelled, a read is incomplete or files change during the scan, the app skips saving that source to the cache. The GUI may still offer the fonts it read successfully for the current session and will say so.
- A single font file is capped at **64 MiB** for scanning/subsetting. Larger files are refused with an error.
- Recursive scans do not follow symbolic links, Windows junctions, or other reparse points, which prevents traversal outside the chosen library root and directory cycles.
- The GUI and CLI use separate caches to avoid SQLite lock conflicts. Each executable opens one cache at a time (the default or `--cache-file` path). A `chain` with `embed` reads the cache, honors `--no-cache` and `--cache-file`, and falls back if the source changes. It leaves the cache untouched. Without `embed`, `chain` warns that these flags have no effect.
- Font cache format 8 records numeric weights. Older indexes lack this information and are left intact. Note your source folders before rebuilding. In **Font Embed**, choose **Review cache** → **Clear cache**, then add the sources again. For the CLI, move the reported incompatible cache file aside, then run `refresh-fonts` with `--font-dir` or `--recursive-font-dir`. Rebuilding the index leaves font files untouched.

---

<a name="背景--background"></a>

## Background

SSA/ASS subtitles do not carry color-space metadata, so renderers usually treat them as SDR content. The result is that subtitles can look oversaturated and overly bright in HDR video. When an HDR video plays, the display enters HDR mode, but subtitles are still blended as SDR. That is where the color mismatch comes from.

> If your player already handles subtitle brightness correctly (e.g. mpv with `blend-subtitles=video`, or madVR with xy-SubFilter color management), you don't need this tool.

See [libass/libass#297](https://github.com/libass/libass/issues/297) for the related discussion.

For video-and-subtitle rename workflows, [arition/SubRenamer](https://github.com/arition/SubRenamer) is another option (alphabetical + index pairing). This project's Batch Rename feature (Tab 4) uses an independently implemented regex pairing flow built around common fan-sub naming patterns.

---

<a name="hdr-转换原理--how-hdr-conversion-works"></a>

## How HDR Conversion Works

```
SSA/ASS subtitle colors (sRGB)
├─ 1. Convert to XYZ (D65) with Color.js
├─ 2. PQ: scale by target brightness / 203, then use Color.js to convert to rec2100pq
│     HLG: scale by target brightness, convert to BT.2020 linear RGB, then apply manual inverse OOTF + OETF
└─ 3. Clamp to 0–255, round, and write the subtitle color values
```

<a name="精度说明--accuracy-note"></a>

### Accuracy Note

The color engine's [regression tests](src/features/hdr-convert/color-engine.test.ts) compare representative PQ and HLG inputs with reference values from Python `colour-science`, requiring exact 8-bit RGB results. The HLG path manually implements the BT.2100 inverse OOTF + OETF and bypasses the `rec2100hlg` conversion in Color.js. These tests cover selected numerical results. They cannot guarantee the appearance in every player or the result for every input.

Subtitle blending, HDMI metadata negotiation and display tone mapping all affect the result. The aim is to preserve the basic impression that “red stays red and blue stays blue.” For color grading or other work requiring strict color accuracy, use dedicated tools.

---

<a name="从源码构建--build-from-source"></a>

## Build from Source

> [!IMPORTANT]
> Source builds, runtime compatibility, and releases support Windows 10/11 x64 only. Linux and macOS compatibility is no longer maintained.

<a name="前置条件--prerequisites"></a>

### Prerequisites

- [Node.js](https://nodejs.org/) v26 LTS, starting at v26.15.1.
- npm 12.2.3, declared by `packageManager` and enforced in continuous integration (CI).
- [Rust toolchain](https://rustup.rs/) 1.101.0 minimum. This matches the pinned and tested stable toolchain, which rustup selects automatically.
- [Microsoft C++ Build Tools](https://v2.tauri.app/start/prerequisites/#windows). Select **Desktop development with C++** in the installer and use the MSVC Rust toolchain. Running the GUI also requires the WebView2 Runtime described under [Download](#download).

Node.js, npm, and Rust are only needed to build from source. Users of the released executables do not need to install them.

Source builds track the current active Node LTS line (validated on its latest stable release in CI), and the Rust minimum matches the pinned build toolchain without a separate older-version compatibility matrix. Reviewed maintenance advances these build baselines. The executables' operating-system requirements are a separate concern.

<a name="开发--development"></a>

### Development

Run these commands in order in PowerShell. If a step fails, resolve the error before continuing.

**Clone the repository**

```text
git clone https://github.com/koagaroon/ssaHdrify-tauri.git
```

**Open the project directory**

```text
cd ssaHdrify-tauri
```

**Check the installation scripts. Continue only if the check passes.**

```text
node scripts/check-npm-install.mjs
```

**Install the locked dependencies**

```text
npm ci
```

**Start the desktop app in development mode**

```text
npm run tauri dev
```

<a name="构建--production-build"></a>

### Production Build

Run one of the following commands from the project directory.

**Build the desktop app only**

```text
npm run tauri build
```

**Build the command-line app only**

```text
npm run build:cli
```

**Build both apps in sequence**

```text
npm run build:all
```

`npm run build:all` produces both native release executables in sequence. During the GUI stage, Tauri's `beforeBuildCommand` automatically runs the TypeScript 7 type-check and Vite frontend build.

On Windows, portable executables are produced under `src-tauri/target/release/` by default. The application itself has no installer. The GUI still requires the WebView2 Runtime described above. `tauri.conf.json` currently sets `bundle.active: false`, so the default output is portable binaries.

The default Windows release build creates these files.

```text
src-tauri/target/release/ssahdrify.exe
src-tauri/target/release/ssahdrify-cli.exe
```

Setting `CARGO_TARGET_DIR` or passing an explicit `--target` changes the output location. If a Windows Rusty V8 build reports a directory-link privilege error while the Cargo cache and build output are on different drives, move the output to the cache's drive for the current PowerShell session and retry the build.

```powershell
$cargoCache = if ($env:CARGO_HOME) {
  $env:CARGO_HOME
} else {
  Join-Path $env:USERPROFILE '.cargo'
}
$env:CARGO_TARGET_DIR = Join-Path $cargoCache 'ssahdrify-target'
npm run build:all
```

<a name="修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli"></a>

### Modify V8 Math Code and Relink the CLI

The [v1.9.1 source archive](https://github.com/koagaroon/ssaHdrify-tauri/releases/tag/v1.9.1) `ssahdrify_v1.9.1_source.tar.gz` extracts to `ssahdrify-v1.9.1-source/` and contains Rusty V8 150.4.0 and the glibc math sources. Use the [v1.9.1 relinking instructions](https://github.com/koagaroon/ssaHdrify-tauri/blob/v1.9.1/README.md#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli) with that archive.

Download the companion archive for your version from [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases) and extract it on the same drive as the Cargo cache. For v1.11.2, download `ssahdrify_v1.11.2_source.tar.gz`. The `ssahdrify-v1.11.2-source/` directory contains the application in `app/` and [Rusty V8 158.1.0](https://github.com/denoland/rusty_v8/tree/f7258fb721d8c52a96ea366a94f67c17c846fbfe) in `rusty_v8/`, including [the pinned V8 revision](https://github.com/denoland/v8/tree/297f7771e10071f09a77a53b3d1955957e4ceca5), `tools/win`, and all other submodules. The crates.io package alone lacks source-build inputs.

Edit the math implementation under `rusty_v8/third_party/llvm-libc/src/` while preserving the V8 interface and build features. In addition to the Windows prerequisites above, allow for Python 3, `curl`, network access and sufficient disk space. The build downloads tools including libclang. For a custom LLVM installation, use libclang 21.1 or newer and set `LIBCLANG_PATH` to the directory containing `libclang.dll`.

In a fresh PowerShell 7.4 or newer session, replace `<extracted-source-root>` with the parent directory of both source trees. The commands create separate output directories, compile the modified V8, then use its static library and matching bindings in the CLI build. A failed command stops the sequence.

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $true
  Set-Location -LiteralPath '<extracted-source-root>'
  $sourceRoot = (Get-Location).Path
  $toolchainPath = Join-Path $sourceRoot 'app/rust-toolchain.toml'
  $toolchain = Get-Content -LiteralPath $toolchainPath -Raw -Encoding utf8
  $pattern = '(?m)^channel\s*=\s*"(?<channel>\d+\.\d+\.\d+)"\s*\r?$'
  if ($toolchain -notmatch $pattern) {
    throw 'Failed to read pinned Rust channel from app/rust-toolchain.toml'
  }

  $target = 'x86_64-pc-windows-msvc'
  $buildArgs = @(
    "+$($Matches.channel)", 'build', '--locked', '--release', '--target', $target
  )
  $buildRoot = Join-Path $sourceRoot ('build-' + [guid]::NewGuid().ToString('N'))
  $python = Get-Command python -CommandType Application | Select-Object -First 1
  $env:PYTHON = $python.Source
  $env:CARGO_TARGET_DIR = Join-Path $buildRoot 'v8'
  $env:V8_FROM_SOURCE = '1'
  Set-Location -LiteralPath (Join-Path $sourceRoot 'rusty_v8')
  cargo @buildArgs --lib --features simdutf

  $releaseDir = Join-Path $env:CARGO_TARGET_DIR "$target/release"
  $outputs = @(
    foreach ($folder in 'build/gn_out', 'gn_out') {
      $dir = Join-Path $releaseDir $folder
      $lib = Join-Path $dir 'obj/rusty_v8.lib'
      $binding = Join-Path $dir 'src_binding.rs'
      if ((Test-Path -LiteralPath $lib -PathType Leaf) -and
          (Test-Path -LiteralPath $binding -PathType Leaf)) {
        $dir
      }
    }
  )
  if ($outputs.Count -ne 1) {
    throw 'Expected one matching V8 library and binding pair.'
  }

  $archive = Join-Path $outputs[0] 'obj/rusty_v8.lib'
  $hash = Get-FileHash -LiteralPath $archive -Algorithm SHA256
  $env:RUSTY_V8_ARCHIVE = $archive
  $env:RUSTY_V8_ARCHIVE_SHA256 = $hash.Hash.ToLowerInvariant()
  $env:RUSTY_V8_SRC_BINDING_PATH = Join-Path $outputs[0] 'src_binding.rs'
  Remove-Item Env:V8_FROM_SOURCE

  $env:CARGO_TARGET_DIR = Join-Path $buildRoot 'app'
  Set-Location -LiteralPath (Join-Path $sourceRoot 'app')
  node scripts/check-npm-install.mjs
  npm ci
  npm run typecheck:ts7
  npm run build:engine
  cargo @buildArgs --bin ssahdrify-cli --manifest-path src-tauri/Cargo.toml
  $cli = Join-Path $env:CARGO_TARGET_DIR "$target/release/ssahdrify-cli.exe"
  & $cli --version
}
```

The resulting CLI is in the separate application build directory. `RUSTY_V8_ARCHIVE` and `RUSTY_V8_SRC_BINDING_PATH` select the library and bindings from the same build. These settings were checked against the [pinned build script](https://github.com/denoland/rusty_v8/blob/f7258fb721d8c52a96ea366a94f67c17c846fbfe/build.rs). A complete V8 source rebuild remains unverified in this project.

<a name="测试--testing"></a>

### Testing

**Run the frontend unit tests**

```text
npm run test:run
```

**Check the TypeScript 7 release build and TypeScript 6 API compatibility**

```text
npm run typecheck:all
```

**Audit the full dependency graph without exceptions**

```text
npm run audit:dependencies
```

**Build the embedded engine and notices before running the Rust tests**

```text
npm run build:engine
```

**Run the Rust tests**

```text
cargo test --manifest-path src-tauri/Cargo.toml
```

> `npm test` defaults to watch mode (development). Use `npm run test:run` for a single-pass run.
>
> Release builds use native TypeScript 7 for type-checking. ESLint and `typescript-eslint` continue to use TypeScript 6's programmatic API through the official `@typescript/typescript6` compatibility package, and CI checks both toolchains. Use the `npm run typecheck:*` scripts above instead of relying on bare `tsc` / `npx tsc` resolution order.
>
> `Dependency Watch` is a read-only weekly check over the Windows x64 graph for direct npm and Cargo dependencies, selected Windows runtime transitive crates (`wry`, `tao`, `webview2-com`), the aliased TypeScript toolchain, Node.js LTS and pinned npm/Rust build tools, the actual bundled SQLite source, and GitHub Actions pinned to full commit hashes. Each row labels whether updates affect code shipped in the `.exe` binaries, build-output tools, or dev/CI tooling only. Available updates or versions needing manual review mark the workflow run red and produce a summary. The watch cannot create a branch or pull request. Other ordinary transitive dependency updates are outside this monitor's scope. GitHub Dependabot Alerts separately monitor dependency security vulnerabilities.
>
> A separate report compares selected dependency and build inputs with the latest stable release tag, using resolved dependency closures to distinguish shipped `.exe` runtime changes, bundler/compiler changes, and dev/CI-only changes. Differences inform a release decision. They do not establish executable contents or require immediate publication. Unverifiable release tags, history, or network data make the monitor incomplete. A verified absence of stable releases is reported explicitly as no baseline.

Before installing dependencies, run `node scripts/check-npm-install.mjs` directly. It needs no `node_modules` and rejects unreviewed project install hooks, workspaces, and implicit native installation. CI also runs it before every `npm ci`.

`npm run audit:dependencies` audits the complete npm dependency graph, including development, optional, and peer dependencies. Any reported vulnerability fails the check, regardless of severity, with no exceptions. Failed audits, incomplete reports, and inconsistent exit statuses also fail. Run `npm audit` directly to inspect the raw report.

---

<a name="架构--architecture"></a>

## Architecture

The desktop app and CLI share a TypeScript subtitle engine and Rust libraries. The desktop app imports the engine directly. The CLI runs a bundled copy in V8.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  Shared TypeScript modules                                                   │
│  - GUI: HDR, Shift, Embed, Rename, and Style Edit                            │
│  - CLI: HDR, Shift, Embed, Rename, Style Edit, and Chain                     │
│  - Color.js (PQ/HLG color math), shared ASS font collector                   │
│  - Custom subtitle parser, fan-sub regex pairing engine                      │
└──────────────┬───────────────────────────────────────┬───────────────────────┘
               │                                       │
   imported as React modules              bundled via esbuild (IIFE)
               │                                       │
┌──────────────┴───────────────┐ ┌─────────────────────┴───────────────────────┐
│  GUI binary                  │ │  CLI binary                                 │
│  ssahdrify.exe               │ │  ssahdrify-cli.exe                          │
│                              │ │                                             │
│  Tauri 2 + React +           │ │  clap (argv parsing)                        │
│  Tailwind frontend           │ │  deno_core / V8 (embedded JS bundle)        │
│  - 5 tabs                    │ │  - feature and utility subcommands          │
│  - i18n (zh/en),             │ │  - JSON reports + font diagnostics          │
│    dark/light/auto theme     │ │  - env_logger (stderr warnings)             │
│  - FontSourceModal UI        │ │  - sys-locale (when --lang is omitted)      │
└──────────────┬───────────────┘ └─────────────────────┬───────────────────────┘
               │                                       │
           Tauri IPC                       execute_script + JSON
               │                                       │
               └────────────────────┬──────────────────┘
                                    │
┌───────────────────────────────────┴──────────────────────────────────────────┐
│  Shared Rust crates                                                          │
│  - DirectWrite (installed Windows font matching)                             │
│  - Skera (subsetting) and Skrifa (font metadata)                             │
│  - chardetng + encoding_rs (encoding detection + conversion)                 │
│  - serde / serde_json (serialization)                                        │
│  - rusqlite (font cache + user font index)                                   │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

<a name="致谢--credits"></a>

## Credits

- Original project by [ying](https://github.com/ying) (2021), then [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify) (2024–2025).
- The H-transition app icon was created for this project. See [`src-tauri/icons/source.svg`](src-tauri/icons/source.svg).
- Some interface icons come from [Feather Icons](https://github.com/feathericons/feather) (MIT).

---

<a name="许可证--license"></a>

## License

Copyright (C) 2021 ying<br />
Copyright (C) 2024-2025 gky99<br />
Copyright (C) 2026 koagaroon

This project is licensed under the [GNU General Public License v3.0 or later](LICENSE).

<a name="来源与衍生作品--origin-and-derivative-work"></a>

### Origin and Derivative Work

This project is a Tauri desktop rewrite of [ssaHdrify](https://github.com/gky99/ssaHdrify). The original project was created by ying (2021) and later maintained by gky99 (2024-2025). It is also licensed under GPL-3.0.

The HDR color conversion algorithm was reimplemented in TypeScript (using [Color.js](https://colorjs.io/)) based on the approach in the Python version (which used [colour-science](https://www.colour-science.org/)). No code was copied verbatim. For licensing purposes, this project is treated as a derivative work.

<a name="算法归属--algorithm-attribution"></a>

### Algorithm Attribution

The font collection algorithm in `src/features/font-embed/font-collector.ts` is inspired by [Aegisub](https://github.com/Aegisub/Aegisub)'s FontCollector design (BSD-3-Clause). No Aegisub code was copied. The implementation is original TypeScript written for this project.

This software is based in part on the work of the FreeType Team. Skrifa uses a vector normalization routine adapted from FreeType. The offline **Licenses** document includes the [FreeType License](src/assets/licenses/native-sources/FreeType-FTL.txt) and credits for HarfBuzz, FontTools and Rust Font Tools.

<a name="第三方依赖--third-party-dependencies"></a>

### Third-Party Dependencies

The tables below list the main direct dependencies and bundled assets. For the full transitive dependency chain, see `package-lock.json` and `src-tauri/Cargo.lock`.

<a name="运行时依赖随应用分发-runtime-shipped-with-the-application"></a>

#### Runtime (shipped with the application)

| Component                                                                    | License                                                                                                                                                           | Usage                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tauri](https://tauri.app/)                                                  | Apache-2.0 OR MIT                                                                                                                                                 | Desktop app framework                                                                                                                                                             |
| [Tauri plugins](https://v2.tauri.app/plugin/)                                | Apache-2.0 OR MIT                                                                                                                                                 | Dialog, filesystem, logging, and single-instance startup protection                                                                                                               |
| [React](https://react.dev/) / React DOM                                      | MIT                                                                                                                                                               | UI framework                                                                                                                                                                      |
| [React Window](https://github.com/bvaughn/react-window)                      | MIT                                                                                                                                                               | Virtualized large lists                                                                                                                                                           |
| [Color.js](https://colorjs.io/)                                              | MIT                                                                                                                                                               | HDR color space conversion (PQ/HLG)                                                                                                                                               |
| [entities](https://github.com/fb55/entities)                                 | BSD-2-Clause                                                                                                                                                      | WebVTT text character-reference decoding (GUI and CLI)                                                                                                                            |
| [windows-rs](https://github.com/microsoft/windows-rs)                        | MIT OR Apache-2.0                                                                                                                                                 | Rust bindings for installed font matching through [Windows DirectWrite](https://learn.microsoft.com/windows/win32/directwrite/direct-write-portal). Windows supplies DirectWrite. |
| [Fontations](https://github.com/googlefonts/fontations)                      | MIT OR Apache-2.0                                                                                                                                                 | Font subsetting, reading and writing with Skera, Skrifa, read-fonts and write-fonts                                                                                               |
| [chardetng](https://github.com/hsivonen/chardetng)                           | MIT OR Apache-2.0                                                                                                                                                 | Encoding detection (Firefox's engine)                                                                                                                                             |
| [encoding_rs](https://github.com/hsivonen/encoding_rs)                       | (Apache-2.0 OR MIT) AND BSD-3-Clause                                                                                                                              | Encoding conversion                                                                                                                                                               |
| [rusqlite / libsqlite3-sys](https://github.com/rusqlite/rusqlite)            | [MIT](src/assets/licenses/native-notices.txt)                                                                                                                     | Rust bindings for the font cache and local font index                                                                                                                             |
| [SQLite](https://sqlite.org/)                                                | [Public domain](https://sqlite.org/copyright.html)                                                                                                                | Cache database statically compiled into the executables                                                                                                                           |
| [serde](https://serde.rs/) / serde_json                                      | MIT OR Apache-2.0                                                                                                                                                 | Rust serialization                                                                                                                                                                |
| [deno_core](https://github.com/denoland/deno)                                | MIT                                                                                                                                                               | Embedded V8 JS runtime (CLI)                                                                                                                                                      |
| [V8](https://v8.dev/)                                                        | BSD-3-Clause + [third-party licenses](src/assets/licenses/native-notices.txt)                                                                                     | JavaScript engine via deno_core (CLI)                                                                                                                                             |
| [LLVM libc](https://libc.llvm.org/)                                          | [Apache-2.0 WITH LLVM-exception](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt)                                                                      | V8 math functions (CLI)                                                                                                                                                           |
| [clap](https://github.com/clap-rs/clap)                                      | MIT OR Apache-2.0                                                                                                                                                 | CLI argument parsing (CLI)                                                                                                                                                        |
| [env_logger](https://github.com/rust-cli/env_logger)                         | MIT OR Apache-2.0                                                                                                                                                 | CLI logging backend on stderr (CLI)                                                                                                                                               |
| [sys-locale](https://github.com/1Password/sys-locale)                        | MIT OR Apache-2.0                                                                                                                                                 | OS locale detection when `--lang` is omitted (CLI)                                                                                                                                |
| [base64](https://github.com/marshallpierce/rust-base64)                      | MIT OR Apache-2.0                                                                                                                                                 | Base64 encoding for Rust-side font payloads                                                                                                                                       |
| [unicode-normalization](https://github.com/unicode-rs/unicode-normalization) | ([MIT](src/assets/licenses/unicode-normalization-LICENSE-MIT.txt) OR Apache-2.0) AND [Unicode-3.0](src/assets/licenses/unicode-normalization-LICENSE-UNICODE.txt) | Unicode path and output-key normalization                                                                                                                                         |
| [sha2](https://github.com/RustCrypto/hashes)                                 | MIT OR Apache-2.0                                                                                                                                                 | SHA-256 source-revision fingerprints for Style Edit                                                                                                                               |
| [rfd](https://github.com/PolyMeilex/rfd)                                     | MIT                                                                                                                                                               | Native error dialog for startup failures                                                                                                                                          |
| [Feather Icons](https://github.com/feathericons/feather)                     | [MIT](src/assets/licenses/feather-LICENSE.txt)                                                                                                                    | Inline interface glyphs, including the theme toggle                                                                                                                               |

The build statically compiles SQLite from the locked `libsqlite3-sys` release package into both executables. No separate SQLite installation is needed. The [SQLite source record](src-tauri/sqlite-bundle.json) ties the package checksum to the actual bundled SQLite source and bindings. Both executables' offline notices include the Rust bindings' complete MIT license text and SQLite's public-domain attribution.

<a name="捆绑字体随应用分发-bundled-fonts-shipped-with-the-application"></a>

#### Bundled Fonts (shipped with the application)

| Font                                                                                                                          | License                                                                         | Usage                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [Inter](https://rsms.me/inter/) · © The Inter Project Authors                                                                 | [SIL Open Font License 1.1](src/assets/fonts/inter/LICENSE.txt) · OFL-1.1       | Latin UI body + stable product wordmark in every locale  |
| [Smiley Sans 得意黑](https://github.com/atelier-anchor/smiley-sans) · © 2022–2024 [atelierAnchor](https://atelier-anchor.com) | [SIL Open Font License 1.1](src/assets/fonts/smiley-sans/LICENSE.txt) · OFL-1.1 | Chinese-mode tagline display face (Chinese tagline only) |

> OFL-1.1 allows these fonts to be bundled, embedded, and redistributed alongside any software, including GPL-3.0 projects. The fonts and their derivatives must remain licensed under OFL, must not be sold on their own, and modified versions must not use Reserved Font Names declared by their respective licenses. The bundled Smiley Sans license declares `Smiley` and `得意黑`. The bundled Inter license declares none.

In the desktop app, click **Licenses** in the footer to open a read-only document in a separate window. Press **Ctrl+F** to find a component or phrase. The document is built into the executable and works offline.

The document includes the full project GPL and notices for JavaScript dependencies, bundled fonts and icons, SQLite, and the locked Windows x64 native dependencies. The native section includes Rust crates, V8 and its third-party components, the WebView2 SDK loader, and the Rust standard library, with their license texts and sources. The separately installed WebView2 Runtime is not bundled in the executables.

Run `.\ssahdrify-cli.exe licenses` to read the same notices offline. Frontend and engine builds emit identical `third-party-notices.txt` files and embed them in their respective applications. The shared inventory conservatively includes components used by only one executable and some build tools. It does not describe exactly which components are linked into each binary. Unmodified MPL-covered source is available under the MPL through each entry's exact-version source link. Builds for other operating systems need a separate native-license review.

Native notice provenance is recorded in [`src/assets/licenses/native-notices.json`](src/assets/licenses/native-notices.json) and [`scripts/native-notice-sources.json`](scripts/native-notice-sources.json). After changing Cargo dependencies or the Rust toolchain, review licenses for new and embedded components, run `node scripts/native-notices.mjs --write`, and commit the generated files. `--check` reproduces the inventory from locked sources and runs in CI. Ordinary frontend builds verify the committed snapshot without Cargo or network access. License notices do not replace source-availability obligations when distributing binaries.

<a name="v8-数学代码的源码与修改--source-and-modification-of-v8-math-code"></a>

#### Source and Modification of V8 Math Code

The [pinned V8 source](https://github.com/denoland/v8/blob/297f7771e10071f09a77a53b3d1955957e4ceca5/src/base/ieee754.cc) calls [LLVM libc](https://chromium.googlesource.com/external/github.com/llvm/llvm-project/libc/+/631cc29c6dde5bafcf4b22674af6ecad67147977/shared/math.h) for functions including sine and cosine. The offline notices include the [LLVM license and exceptions](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt). The published v1.9.1 CLI uses [glibc math code](https://github.com/denoland/v8/tree/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc) under the [GNU Lesser General Public License (LGPL), version 2.1 or later](https://github.com/denoland/v8/blob/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc/LICENSE).

The [modification and relinking steps](#modify-v8-math-code-and-relink-the-cli) explain how to incorporate your own math implementation into the CLI. They select a locally built library through environment variables, while the application lockfiles describe the original Rust packages. The notice generator checks manifests and lockfiles. It cannot identify the contents of a custom static library. When redistributing a modified program, document the changes, update the corresponding sources and notices, and provide the modified source and rebuilding materials required by the applicable licenses. Changes to Cargo manifests, lockfiles, or notice-source records also require regenerating the native notices before the frontend and engine builds accept the new input fingerprints.

<a name="构建工具--build-tools"></a>

#### Build Tools

Runtime helper code generated by Vite and Rolldown is included in the GUI frontend, and esbuild's helpers are included in the CLI engine. The offline notices retain the full license texts for all three tools and Rolldown's included third-party code. The table below describes each tool's role.

| Component                                                 | License           | Usage                                                                     |
| --------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------- |
| [ass-compiler](https://github.com/weizhenye/ass-compiler) | MIT               | Types and test comparisons only. The app uses its own ASS font collector. |
| [Tailwind CSS](https://tailwindcss.com/)                  | MIT               | CSS utility framework                                                     |
| [TypeScript](https://www.typescriptlang.org/)             | Apache-2.0        | TS7 release gate + TS6 API compatibility layer                            |
| [Vite](https://vite.dev/)                                 | MIT               | Build tool                                                                |
| [Rolldown](https://rolldown.rs/)                          | MIT               | Frontend bundling and runtime helpers                                     |
| [Tauri CLI](https://tauri.app/)                           | MIT OR Apache-2.0 | Tauri build entry point                                                   |
| [ESLint](https://eslint.org/)                             | MIT               | Linting                                                                   |
| [Stylelint](https://stylelint.io/)                        | MIT               | CSS linting                                                               |
| [Prettier](https://prettier.io/)                          | MIT               | Code formatter                                                            |
| [Vitest](https://vitest.dev/)                             | MIT               | Unit testing                                                              |
| [js-base64](https://github.com/dankogai/js-base64)        | BSD-3-Clause      | Test-side base64 wire-format encoding                                     |
| [esbuild](https://esbuild.github.io/)                     | MIT               | Bundles engine.js for CLI embedding                                       |
| [GitHub Actions](https://github.com/actions)              | MIT               | CI checkout, Node setup, caching, and dependency review                   |
