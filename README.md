# SSA HDRify

[![License: GPL v3](https://img.shields.io/badge/License-GPL%20v3-blue.svg)](LICENSE) [![GitHub release](https://img.shields.io/github/v/release/koagaroon/ssaHdrify-tauri)](https://github.com/koagaroon/ssaHdrify-tauri/releases) ![Platform](https://img.shields.io/badge/release%20platform-Windows-blue)

**SSA HDRify prepares subtitles for high dynamic range (HDR) playback.** It converts SSA/ASS subtitle colors and provides tools for timing adjustment, font embedding, batch renaming, and style editing. It processes subtitle files; it does not convert the video.

**SSA HDRify 用于为高动态范围（HDR）播放准备字幕。** 它能转换 SSA/ASS 字幕颜色，并提供时间轴偏移、字体嵌入、批量重命名和样式编辑工具。处理对象是字幕文件，不会转换视频。

Built with **Tauri, React, TypeScript, and Rust**, the project offers a desktop app and a command-line tool that share the subtitle-processing engine. Windows releases are portable executables. The desktop interface supports English and Chinese, with Cool gray and Warm gray palettes; each supports light, dark, and system-following modes.

项目基于 **Tauri、React、TypeScript 和 Rust**，提供共享字幕处理引擎的桌面应用和命令行工具。Windows 发布版为免安装的便携式可执行文件；桌面界面支持中英文，提供冷灰、暖灰两种色调，均可搭配浅色、深色或跟随系统模式。

Use the appearance button in the top-right corner to choose a palette and mode independently. Cool gray is the default palette. Upgrading preserves your saved light, dark, or system-following mode, and both choices are remembered after restart.

点击右上角的外观按钮，可分别选择色调与明暗模式。默认色调为冷灰；升级会保留原有的浅色、深色或跟随系统设置，色调与模式都会在下次启动时恢复。

This is a Tauri rewrite of the original Python [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify). See [Origin and Derivative Work](#来源与衍生作品--origin-and-derivative-work) for its lineage and licensing.

本项目是 Python 原版 [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify) 的 Tauri 重写版；项目来源和许可关系见[来源与衍生作品](#来源与衍生作品--origin-and-derivative-work)。

[Download / 下载](https://github.com/koagaroon/ssaHdrify-tauri/releases/latest) · [Desktop usage / 桌面使用](#使用方法--usage) · [CLI examples / 命令行示例](#快速示例--quick-examples) · [Architecture / 架构](#架构--architecture)

### 界面预览 | Screenshots

|                                      深色主题（英文）/ Dark Theme (English)                                      |                                浅色主题（中文）/ Light Theme (Chinese)                                 |
| :--------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/hdr-convert-dark-en.jpg" alt="HDR conversion in the English dark theme" width="450"/> | <img src="docs/screenshots/hdr-convert-light-zh.jpg" alt="中文浅色主题下的 HDR 转换界面" width="450"/> |

<details>
<summary>更多功能截图 / More workflow screenshots</summary>

|                                     深色主题（英文）/ Dark Theme (English)                                      |                                 浅色主题（中文）/ Light Theme (Chinese)                                  |
| :-------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/timing-shift-dark-en.jpg" alt="Timing shift in the English dark theme" width="450"/> | <img src="docs/screenshots/timing-shift-light-zh.jpg" alt="中文浅色主题下的时间轴偏移界面" width="450"/> |
| <img src="docs/screenshots/font-embed-dark-en.jpg" alt="Font embedding in the English dark theme" width="450"/> |   <img src="docs/screenshots/font-embed-light-zh.jpg" alt="中文浅色主题下的字体嵌入界面" width="450"/>   |
| <img src="docs/screenshots/batch-rename-dark-en.jpg" alt="Batch rename in the English dark theme" width="450"/> | <img src="docs/screenshots/batch-rename-light-zh.jpg" alt="中文浅色主题下的批量重命名界面" width="450"/> |
|   <img src="docs/screenshots/style-edit-dark-en.jpg" alt="Style edit in the English dark theme" width="450"/>   |   <img src="docs/screenshots/style-edit-light-zh.jpg" alt="中文浅色主题下的样式编辑界面" width="450"/>   |

</details>

---

## 目录 | Contents

- [下载 | Download](#下载--download)
- [功能 | Features](#功能--features)
- [支持格式 | Supported Formats](#支持格式--supported-formats)
- [使用方法 | Usage](#使用方法--usage)
- [CLI 使用 | CLI Usage](#cli-使用--cli-usage)
- [背景 | Background](#背景--background)
- [HDR 转换原理 | How HDR Conversion Works](#hdr-转换原理--how-hdr-conversion-works)
- [从源码构建 | Build from Source](#从源码构建--build-from-source)
- [架构 | Architecture](#架构--architecture)
- [致谢 | Credits](#致谢--credits)
- [许可证 | License](#许可证--license)

---

## 下载 | Download

Windows 用户可从 [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases) 页面下载便携版 exe，应用本身无需安装。建议优先使用最新稳定版；预览版也会保留在同一页面，用于测试尚未进入稳定版的功能。

> [!NOTE]
> 预览版可能包含尚未进入稳定版的修复或改进。

- **`ssahdrify*.exe`** — 图形界面（GUI），适合手动操作
- **`ssahdrify-cli*.exe`** — 命令行（CLI），适合自动化流水线、批处理和脚本化场景

Windows 发布版面向 **Windows 10/11 x64（64 位 Intel/AMD）**。Windows 7/8/8.1 和 32 位 Windows 不受支持；目前尚未验证最旧可兼容的 Windows 10 具体版本。

**图形界面需要已安装且保持更新的 Microsoft Edge WebView2 Runtime（运行时）**。Windows 11 和大多数 Windows 10 设备通常已安装；如果缺失，请从 [Microsoft 官方页面](https://developer.microsoft.com/microsoft-edge/webview2/)安装 Evergreen Runtime。便携版不会自动安装它。**命令行版内嵌 JavaScript 引擎，不需要 WebView2**；使用这两个可执行文件均无需另行安装 Node.js、npm、Rust 或 Deno。

项目仅支持 Windows 10/11 x64，包括源码构建和发布版；不再维护 Linux 或 macOS 兼容性。

Windows users can download portable exe files from [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases); the application itself has no installer. Use the latest stable build by default; preview builds remain listed on the same page for testing features that have not entered a stable release yet.

> [!NOTE]
> Preview builds may include fixes or improvements that have not entered the stable line yet.

- **`ssahdrify*.exe`** — graphical interface (GUI), for manual use
- **`ssahdrify-cli*.exe`** — command line (CLI), for automation pipelines, batch jobs, and scripts

Windows releases target **Windows 10/11 x64 (64-bit Intel/AMD)**. Windows 7/8/8.1 and 32-bit Windows are unsupported. The oldest compatible Windows 10 build has not been verified.

**The GUI requires an installed, up-to-date Microsoft Edge WebView2 Runtime**. It is normally present on Windows 11 and most Windows 10 devices. If it is missing, install the Evergreen Runtime from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/). These portable executables do not install it automatically. **The CLI embeds its JavaScript engine and does not require WebView2**; neither executable needs a separate Node.js, npm, Rust, or Deno installation.

The project supports Windows 10/11 x64 only, including source builds and releases. Linux and macOS compatibility is no longer maintained.

---

## 功能 | Features

| 标签页 / Tab                            | 功能 / Description                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HDR 色彩转换 / HDR Color Conversion** | 将字幕颜色转换为适配 BT.2100 PQ 或 HLG 的 HDR 色彩值 / Convert subtitle colors into HDR values suitable for BT.2100 PQ or HLG                                                                                                                                                                                                                                                                                                               |
| **时间轴偏移 / Timing Shift**           | 批量调整字幕时间戳；支持单一偏移（可限定起始时间点）或导入 `.json` / `.csv` 分段时间轴映射表，并实时预览效果 / Batch-adjust subtitle timestamps using either a single offset (optionally after a chosen timestamp) or an imported `.json` / `.csv` timing map, with live preview                                                                                                                                                            |
| **字体嵌入 / Font Embedding**           | 自动检测字幕引用的字体，在系统字体库或本地字体来源中匹配，并把子集化后的字体嵌入 ASS 文件 / Detect fonts referenced by the subtitle, match them from system or local font sources, and embed subset fonts into the ASS file                                                                                                                                                                                                                 |
| **批量重命名 / Batch Rename**           | 自动匹配视频和字幕，并按视频文件名重命名字幕；当同一视频匹配到多个候选字幕时，可手动选择并调整配对，也可以启用多字幕模式，为每个视频保留多种语言的外挂字幕文件。 / Automatically match videos and subtitles, then rename subtitles after the video filename; when one video has multiple subtitle candidates, manually choose and adjust pairings, or enable multi-subtitle mode to keep multiple language sidecar subtitles for each video |
| **样式编辑 / Style Edit**               | 批量修改 ASS/SSA 字体和字号。桌面端可粘贴 ASS 样式、保存预设，逐项预览并应用全部或指定属性。 / Batch-edit ASS/SSA fonts and sizes. On desktop, paste ASS styles, save presets and preview changes to all or selected properties.                                                                                                                                                                                                            |

> [!TIP]
> **完整支持非 ASCII 路径** — 包含中文、日文或其他非 ASCII 字符的文件路径都可以正常处理。Tauri 和 Rust 底层使用 Unicode API，不受传统 ANSI 编码限制。
>
> **Non-ASCII paths are fully supported** — File paths containing Chinese, Japanese, or other non-ASCII characters are handled correctly. Tauri and Rust use native Unicode APIs under the hood.

---

## 支持格式 | Supported Formats

不同功能的格式支持范围并不完全相同；下表描述的是当前实际行为。`HDR 色彩转换` 会先将 `.srt`、`.sub`、`.vtt` 转换为 ASS 再进行处理。

Format support is not identical across workflows. The table below describes current behavior. `HDR Color Conversion` first converts `.srt`, `.sub`, and `.vtt` to ASS before processing.

| 功能 / Workflow                     | `.ass` / `.ssa`                            | `.srt`                                     | `.sub`                                     | `.vtt`                                                                                              | `.sup`                                                                 |
| ----------------------------------- | ------------------------------------------ | ------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| HDR 色彩转换 / HDR Color Conversion | 原生处理 / native                          | 转换为 ASS / convert to ASS                | 转换为 ASS / convert to ASS                | 基本文本 cue 转换为 ASS / basic text cues convert to ASS                                            | 不支持 / no                                                            |
| 时间轴偏移 / Timing Shift           | 保持格式 / preserve format                 | 保持格式 / preserve format                 | 保持格式 / preserve format                 | 重建基础 cue；不保留全部 WebVTT 元数据 / rebuilds basic cues; does not preserve all WebVTT metadata | 不支持 / no                                                            |
| 字体嵌入 / Font Embedding           | 支持 / yes                                 | 不支持 / no                                | 不支持 / no                                | 不支持 / no                                                                                         | 不支持 / no                                                            |
| 样式编辑 / Style Edit               | 支持 / yes                                 | 不支持 / no                                | 不支持 / no                                | 不支持 / no                                                                                         | 不支持 / no                                                            |
| `diagnose-fonts`                    | 支持 / yes                                 | 不支持 / no                                | 不支持 / no                                | 不支持 / no                                                                                         | 不支持 / no                                                            |
| 批量重命名 / Batch Rename           | 配对、复制或重命名 / pair, copy, or rename | 配对、复制或重命名 / pair, copy, or rename | 配对、复制或重命名 / pair, copy, or rename | 配对、复制或重命名 / pair, copy, or rename                                                          | 作为外挂字幕文件配对、复制或重命名（不解析内容） / opaque sidecar only |
| `chain`                             | 取决于步骤 / depends on steps              | 取决于步骤 / depends on steps              | 取决于步骤 / depends on steps              | 仅当所选步骤本身支持 `.vtt` 时可用 / only where the chosen step accepts `.vtt`                      | 不支持 / no                                                            |

> [!NOTE]
> 这里的 `.sub` 指 MicroDVD 文本字幕。Blu-ray PGS `.sup` 和 VobSub `.sub/.idx` 属于图像字幕，不适用于 HDR 文本颜色转换、时间轴偏移、ASS 字体嵌入或 `diagnose-fonts`。`.sup` 只会在「批量重命名」中作为外挂字幕文件进行配对、复制或重命名，不会解析其中的内容。如需把图像字幕变成文本字幕，请先使用专门的字幕转换/OCR 工具。
>
> Here `.sub` means MicroDVD text subtitles. Blu-ray PGS `.sup` and VobSub `.sub/.idx` are image subtitle formats, so HDR text color conversion, Timing Shift, ASS font embedding, and `diagnose-fonts` do not apply. `.sup` is only paired, copied, or renamed as an opaque sidecar in Batch Rename. To turn image subtitles into text subtitles, use a dedicated subtitle conversion/OCR tool first.

ASS/SSA 的时间轴处理遵循 `[Events]` 中的 `Format:` 字段声明，支持字段重排及带正负号的 Layer。当前支持范围要求 `Text` 位于最后，且 Start/End 字段完整、无歧义；超出此范围的声明会明确报错。为获得跨播放器兼容性，建议使用标准 ASS 字段顺序。

ASS/SSA timing operations follow the `Format:` declaration in `[Events]`, including reordered fields and signed Layer values. The supported format requires `Text` last and unambiguous Start/End fields; unsupported declarations produce an explicit error. Standard ASS field order is recommended for compatibility across players.

---

## 使用方法 | Usage

### 字幕编码与写入确认 / Subtitle Encoding and File Changes

HDR 转换、时间轴偏移、字体嵌入和样式编辑默认逐个文件自动检测编码。短字幕的同一组字节可能对应不同文字，例如简体中文的 GBK 字节也可能是有效的 UTF-8。处理前可打开「预览文字」，逐个检查文件。若出现乱码，请选择正确的「输入编码」再检查预览。手动选择会应用于当前页的整批字幕，编码不同的文件请分批处理。

HDR Convert, Timing Shift, Font Embedding and Style Edit detect each file’s encoding automatically. Short files can be ambiguous. The same bytes can represent Chinese text in GBK and entirely different text in UTF-8. Open **Preview text** to inspect a file. If the text looks wrong, change **Input encoding** and check again. A manual choice applies to the entire batch in that tab. Process files with different encodings separately.

自动检测时，如果只有 1 至 24 个非 ASCII 字节可供判断，程序会提示检查文字。自动检测无法识别所有误判。遇到不符合所选编码的字节或与文件字节顺序标记（BOM）冲突时，不会写入该文件。覆盖文件和原地重命名对话框默认选中「取消」，按 Esc 可取消操作。

Automatic detection warns when a guess relies on only 1–24 non-ASCII bytes. Some incorrect guesses can still look valid. Invalid byte sequences or a conflict with the file’s byte-order mark (BOM) block writing that file. Overwrite and in-place rename confirmations start on **Cancel**. Press Esc to cancel.

### HDR 色彩转换 / HDR Color Conversion

1. 选择 EOTF 曲线（PQ 或 HLG）/ Select EOTF curve (PQ or HLG)
2. 设置字幕目标亮度（默认 203 nits）/ Set target subtitle brightness (default: 203 nits)
3. 选择字幕文件（支持多选）/ Select subtitle files (multi-select supported)
4. 点击「转换」/ Click **Convert**
5. 默认输出扩展名为 `.hdr.ass`（可修改）/ Default output extension is `.hdr.ass` (customizable)

> **参数说明 | Parameter Guide**
>
> | 参数 / Parameter  | 默认值 / Default | 说明 / Description                                                                                                                                                       |
> | ----------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
> | EOTF curve        | PQ               | PQ (ST 2084) 用于 HDR10/杜比视界；HLG 用于广播 HDR / PQ for HDR10/Dolby Vision; HLG for broadcast HDR                                                                    |
> | Target brightness | 203 nits         | SDR 字幕峰值亮度（BT.2408 参考值）。如果字幕太亮就调低，太暗就调高 / Peak SDR subtitle brightness (BT.2408 reference value). Lower it if too bright; raise it if too dim |

HLG 使用 1,000 尼特的参考峰值，目标亮度范围为 1–1,000 尼特。更高的值会让浅灰色变成同一种白色。PQ 的范围为 1–10,000 尼特，两者默认均为 203 尼特。

HLG uses a 1,000-nit reference peak. Set it between 1 and 1,000 nits to avoid turning different light grays into the same white. PQ accepts 1–10,000 nits. Both default to 203 nits.

转换 WebVTT 字幕时会保留嵌套和带类别的粗体、斜体及下划线，例如 `<b.red>` 仍会产生粗体。不会将 CSS 类名转换为颜色。

WebVTT conversion preserves nested bold, italic and underline tags, including tags with classes. For example, `<b.red>` produces bold text. Class names do not set colors.

### 时间轴偏移 / Timing Shift

1. 选择字幕文件（支持多选）/ Select subtitle files (multi-select supported)
2. 选择「单一偏移」并输入偏移量与「提前 / 延后」（可选仅偏移指定时间点之后的行），或切换到「时间轴映射表（.json / .csv）」并导入分段规则文件 / Choose **Single offset** and enter an offset plus Faster or Slower (optionally after a specific timestamp), or switch to **Timing map (.json / .csv)** and import a multi-segment rule file
3. 实时预览已解析的规则与偏移后的时间轴效果 / Preview parsed rules and shifted caption timings in real time
4. 导出 / Export

### 字体嵌入 / Font Embedding

1. 点击「选择字幕文件 / Select Subtitle File」，选择一个或多个 ASS/SSA 字幕文件 / Click **Select Subtitle File** to pick one or more ASS/SSA files
2. 工具会自动检测字幕引用的字体，依次尝试已添加的字体来源、字体缓存和系统字体库 / The tool detects fonts referenced by the subtitle and checks added font sources, the font cache, and system fonts in that order
3. 主面板会实时显示本地字体来源覆盖情况（覆盖 N / M）和尚未匹配的字体；每个字体都会标注来源（本地 / 缓存 / 系统）和状态（已找到 / 缺失）/ The main panel shows live local-source coverage (Coverage: N / M) and lists any still-missing families; each detected font is tagged with its source (Local / Cache / System) and status (Found / Missing)
4. 选择输出位置：默认保存到源字幕旁，也可以保存到指定文件夹；指定文件夹模式会将输出平铺到该文件夹，重复输出名会自动跳过 / Choose the output location: save beside each source subtitle by default, or save into a chosen folder; chosen-folder mode writes flat outputs into that folder and skips duplicate output names
5. 点击「嵌入已选字体」，将子集化后的字体数据写入 `.embedded.ass` 输出文件 / Click **Embed Selected Fonts** to write the subset font data into `.embedded.ass` output files

字体匹配保留 ASS 的数字字重，例如 `\b600`（半粗）和 `\b900`（特黑）。Windows 已安装字体通过 DirectWrite 匹配。缺少精确字重时，匹配结果可能是相近字重。嵌入前会检查字体文件大小和修改时间，如果文件已变化，请重新扫描字体来源并重新分析字幕。

SSA HDRify keeps numeric ASS font weights such as `\b600` (Semibold) and `\b900` (Black). DirectWrite matches installed Windows fonts. A nearby weight may be used if the requested face is unavailable. If a font’s size or modification time changes after analysis, rescan the font source and analyze the subtitles again before embedding.

字幕组排版所用的字体往往没有安装在系统中。打开「字体来源 / Font Sources」面板：选择「添加文件夹 / Add Folder」只扫描所选文件夹这一层；选择「添加字体库 / Add Font Library」会扫描所选根目录及其所有子文件夹。这些字体无需安装到系统即可参与匹配。

Fonts commonly used in fan-sub typesetting are often not installed system-wide. Open **Font Sources**: **Add Folder** scans only the selected folder, while **Add Font Library** scans the selected root and all of its subfolders. These fonts can be matched without installing them into the OS.

支持大型字体文件夹和多层字体库；发现文件与解析字体时都会显示进度，也可以随时取消。扫描包含约 5000 个字体文件或内容总量 5 GiB 以上的来源前，程序会先弹出确认对话框。扫描和缓存写入都有安全上限；超大、扫描中变化、无法完整读取或被取消的来源可能提前停止，或仅用于本次会话而不写入持久化缓存，并会在界面/日志中提示。递归扫描不会跟随符号链接、junction（目录联接）或其他 reparse point（重解析点）。

Large font folders and nested libraries are supported; discovery and parsing show progress and can be cancelled. Before scanning a source with about 5000 font files or about 5 GiB of content, the app asks for confirmation. Scanning and cache writes are bounded by safety ceilings; unusually large, changing, unreadable, or cancelled sources may stop early or remain available only for the current session instead of being written to the persistent cache, with a visible UI/log message. Recursive scans do not follow symbolic links, junctions, or other reparse points.

> **字体名称匹配 / Font Name Matching**
>
> 工具会读取字体文件的 OpenType `name` 表，并索引受支持的本地化字体族名称、排印字体族名称（typographic family）、完整字体名称（full-face）和 PostScript 名称变体（英文、中文等），同时内置了针对异常字体的安全上限。ASS 脚本无论引用哪个受支持名称，都能匹配到同一个字体文件；`@字体族名` 这类竖排前缀也会按同一字体处理。
>
> The tool reads each font's OpenType `name` table and indexes supported localized family, typographic-family, full-face, and PostScript name variants (English, Chinese, etc.), with built-in safety caps against abnormal fonts. An ASS script referencing any supported name resolves to the same font file; the ASS `@FamilyName` vertical-writing prefix is treated as the same font.
>
> 对 `.ttc` / `.otc` 字体集合，工具会按匹配到的 face index 提取对应的 face，并嵌入为单 face 子集。ASS `[Fonts]` 里的 `fontname:` 是生成的嵌入项标签，例如 `dream_han_serif_sc_w22.ttf`，不代表源文件必须是 `.ttf`；实际匹配依赖子集字体内部保留的 `name` 表。
>
> For `.ttc` / `.otc` collections, the matched face index is extracted and embedded as a single-face subset. The ASS `[Fonts]` `fontname:` line is a generated attachment label, such as `dream_han_serif_sc_w22.ttf`; it does not mean the source file had to be `.ttf`. Matching relies on the preserved internal `name` table in the subset font.

嵌入时，SSA HDRify 使用 Skera 保留字体的多语言名称和可变字重对应的字符宽度，并在子集化后重建传统 Windows 符号字体的字符映射。对于带有可缩放轮廓的字体，工具会省略冗余的单色点阵数据。若字体只有这类点阵、没有可缩放轮廓，工具会跳过该字体并报告原因。

Skera preserves localized font names and changes in character width across font weights. SSA HDRify rebuilds legacy Windows symbol mappings after subsetting and omits redundant monochrome bitmaps when scalable outlines are available. If a font relies entirely on those bitmaps, SSA HDRify skips the font and reports the problem.

### 样式编辑 / Style Edit

在「样式编辑」中选择一个或多个字幕文件，按需要选择模式。 / Select one or more subtitle files in **Style Edit** and choose a mode.

- **快捷编辑 / Quick edit**（ASS、SSA）— 可单独修改字体族或字号，也可同时修改。更换字体族时可限定原字体。 / Change the font family, size, or both. Optionally restrict the family replacement to one source font.
- **ASS 高级编辑 / Advanced ASS**（桌面端 / desktop）— 粘贴一行标准 ASS `Style:` 定义或点击「填入示例」。可以直接编辑各项属性。 / Paste a single standard ASS `Style:` line or click **Use example**. Edit individual values below the line.

```text
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1
```

**例：只改整季字幕的正文描边 / Example — change only the dialogue outline across a season**

1. 点击「取消全选属性」，勾选「描边宽度」并填入 `2.5`。如需应用全部 22 项属性，点击「整套外观」。 / Click **Clear properties**, check **Outline width**, and enter `2.5`. Choose **Full style** to apply all 22 properties.
2. 「另存预设」默认使用粘贴行中的样式名。可自行命名，例如「正文描边」，以便下次加载。 / **Save as new** suggests the pasted style name. Give the preset a name such as “Dialogue outline” to reuse it later.
3. 在预览中只保留正文行的勾选。展开变化列表可逐项核对原值和新值。 / Leave only dialogue styles checked in the preview. Expand each row’s changes to review every old and new value.
4. 点击「写入」。结果另存为同目录下的 `.styled.ass` 或 `.styled.ssa`，不会覆盖原文件或已有输出。 / Click **Write** to create new `.styled.ass` or `.styled.ssa` files alongside the originals. Existing files are never overwritten.

预设在本机保存整行样式和勾选的属性（最多 100 个），不保存字幕路径或行选择。可以更新、重命名、复制或删除预设。复制使用已保存的版本。旧版 SSA 的 `[V4 Styles]` 请使用快捷编辑。命令行 `style-edit` 仍提供字体族和字号编辑。

Up to 100 presets are saved locally with their full style line and checked properties. File paths and row selections stay out of presets. You can update, rename, duplicate or delete presets. Duplicate uses the saved version. Use Quick edit for legacy SSA `[V4 Styles]`. The `style-edit` command keeps its font family and size options.

粘贴的样式行须按标准顺序包含 23 个字段，包括样式名。颜色格式为 `&HAABBGGRR`，开关使用 `-1`（开）或 `0`（关）。所有字段都需通过校验。目标文件按自身 `Format:` 列名匹配，缺少勾选的列时会阻止写入。原样式名、对白、注释和行内覆盖标签（如 `\fn`、`\fs`）保持不变。

A pasted line needs 23 fields in [standard ASS order](https://github.com/libass/libass/wiki/ASS-File-Format-Guide#style-sections), including the name. Use `&HAABBGGRR` for colors and `-1` (on) or `0` (off) for switches. All fields must pass validation. The editor matches selected properties by each destination’s `Format:` column names and blocks writing if a selected column is missing. Existing style names, dialogue, comments and inline overrides such as `\fn` and `\fs` stay intact.

默认保留原编码、字节顺序标记和换行符。若编码无法保留字符，请选择 UTF-8（无 BOM）。预览后源文件有变化时需重新预览。 / The default preserves the original encoding, byte-order mark and line endings. If the encoding cannot preserve a character, choose UTF-8 without a byte-order mark. Preview again if the source changes.

> [!NOTE]
> 样式编辑同时提供桌面端预览和独立 CLI 子命令 `ssahdrify-cli style-edit`（不属于 `chain`）。每个源文件上限为 50 MiB；桌面端单次选择上限为 500 个文件、200 MiB 源文件字节、内存中保留的 200 MiB 解码文本和 2,000 个 Style 行，超过任一上限时会拒绝整个选择，以保证写入前的预览完整。
>
> Style Edit is available in both the desktop preview UI and the standalone `ssahdrify-cli style-edit` subcommand (outside `chain`). Each source file is capped at 50 MiB; in the desktop UI, one selection is capped at 500 files, 200 MiB of source bytes, 200 MiB of decoded text retained in memory, and 2,000 Style rows so the pre-write preview remains complete.

### 批量重命名 / Batch Rename

1. 拖入包含视频和字幕的文件夹（或点击「选择文件 / Select Files」手动选择）；程序会按文件格式自动归类 / Drop a folder containing both videos and subtitles (or click **Select Files** to pick manually); the app categorizes files by format automatically
2. 应用会按字幕组常见命名方式提取剧集号，并预填配对表 / The app extracts episode numbers from common fan-sub naming patterns and pre-fills the pairing table
3. 如果出现错配或漏配，可直接在对应行的下拉框中手动选择字幕；选中后该行会自动加入重命名队列 / If a row is paired incorrectly or missed, choose a subtitle from that row's dropdown; once selected, the row is automatically added to the rename queue
4. 如果要为同一视频保留多个语言字幕，启用「保留每个视频的多个字幕」；带语言标签的字幕会写成 `Video.sc.ass`、`Video.tc.ass` 这类文件名 / To keep multiple language subtitles for the same video, enable **Keep multiple subtitles per video**; tagged subtitles are written as names such as `Video.sc.ass` and `Video.tc.ass`
5. 选择输出策略：就地重命名 / 复制到视频所在目录 / 复制到自定义目录 / Pick the output strategy: rename in place, copy to the video's directory, or copy to a custom directory
6. 点击「运行」；如果目标路径已存在按同一规则生成的同名文件，程序会先弹出覆盖确认对话框 / Click **Run**; if a file with the generated name already exists at the target path, an overwrite confirmation appears first

> **配对算法 | Pairing Algorithm**
>
> 处理流程：清理括号内容 → 按优先级尝试剧集号正则（`S\d+E\d+`、`][NN][`、`- NN`、`第N话`、`EP\d+`）→ 分季并行扫描 → `(season, episode)` 配对键 → 最后由手动选择兜底。规则已在多组真实字幕组命名样本上验证过，包括中日双语标题、外挂多语字幕、季后缀变体等。
>
> Pipeline: bracket cleanup → priority-ordered episode regex (`S\d+E\d+`, `][NN][`, `- NN`, `第N话`, `EP\d+`) → parallel season-aware scan → `(season, episode)` pairing key → manual selection as the final safety net. Pattern coverage has been validated against multiple real-world fan-sub naming samples, including bilingual CJK titles, external multi-language subtitles, and season-suffix variants.

---

## CLI 使用 | CLI Usage

`ssahdrify-cli` 与 GUI 从同一份源代码构建，并提供全部五项工作流：HDR 转换（`hdr`）、时间轴偏移（`shift`）、字体嵌入（`embed`）、批量重命名（`rename`）与样式编辑（`style-edit`）。CLI 另外提供 `chain`（一次调用串联多个流式转换步骤，只有最后一步写入文件）、`refresh-fonts`（构建或刷新 CLI 字体缓存）和 `diagnose-fonts`（只诊断字体解析，不写字幕）等子命令。

`ssahdrify-cli` is built from the same source as the GUI and provides all five workflows: HDR Convert (`hdr`), Time Shift (`shift`), Font Embed (`embed`), Batch Rename (`rename`), and Style Edit (`style-edit`). The CLI also provides `chain` (run multiple stream-transform steps with only the last step writing), `refresh-fonts` (build or refresh the CLI font cache), and `diagnose-fonts` (read-only font diagnostics).

### 快速示例 | Quick Examples

下面示例中的 `<font-folder>`、`<series-folder>` 等都是占位符；请替换成你自己电脑上的实际路径。

Placeholders such as `<font-folder>` and `<series-folder>` stand for real paths on your own computer; replace them before running the commands.

```bash
# HDR 色彩转换（PQ 曲线）/ HDR conversion (PQ curve)
ssahdrify-cli hdr --eotf pq input.ass

# 指定简体中文编码 / Read a Simplified Chinese subtitle as GBK
ssahdrify-cli --input-encoding GBK shift --offset +500ms input.srt

# 另存为无 BOM 的 UTF-8 / Save the edited copy as UTF-8 without a BOM
ssahdrify-cli style-edit --font-family "Arial" --output-encoding utf-8 input.ass

# 时间轴偏移 +500ms / Timing shift +500ms
ssahdrify-cli shift --offset +500ms input.ass

# 时间轴映射：按多个时间段应用不同偏移 / Timing map: apply different offsets by segment
ssahdrify-cli shift --map timing-map.json input.srt

# 字体嵌入：从指定文件夹查找字体 / Font embed: search a folder for fonts
ssahdrify-cli embed --font-dir "<font-folder>" input.ass

# 字体嵌入：递归搜索整个字体库树 / Font embed: recursively search a font-library tree
ssahdrify-cli embed --recursive-font-dir "<font-library-root>" input.ass

# 字体解析诊断：不写输出文件 / Font diagnostics: no output subtitle writes
ssahdrify-cli diagnose-fonts --font-dir "<font-folder>" input.ass

# 持久化字体缓存：先扫描一次，后续 embed 复用 / Persistent font cache: scan once, reuse later
ssahdrify-cli refresh-fonts --recursive-font-dir "<font-library-root>"
ssahdrify-cli embed input.ass            # 自动使用缓存 / uses cache automatically

# 链式调用：一次完成 HDR 转换和时间轴偏移，只有最后一步写文件 / Chain: HDR + shift in one command, only the final step writes
ssahdrify-cli chain hdr --eotf pq + shift --offset +500ms input.ass

# 批量重命名：默认复制到视频所在目录 / Batch rename (default: copy sub next to video)
ssahdrify-cli rename "<series-folder>"

# 批量重命名：复制到自定义目录 / Batch rename: copy to a chosen directory
ssahdrify-cli rename --mode copy-to-chosen --output-dir "<output-folder>" "<series-folder>"

# 多个外挂字幕文件：保留语言后缀 / Multiple sidecar subtitles: keep language suffixes
ssahdrify-cli rename "<series-folder>" --langs all --dry-run

# 样式编辑：批量修改 Style: 行的字体族与字号（输出 .styled.ass/.ssa 同级新文件）/ Style edit: update Style: font family and size into new sibling .styled.ass/.ssa files
ssahdrify-cli style-edit --font-family "LXGW WenKai" --font-size 56 input.ass
```

`rename --mode` 控制文件操作。默认的 `copy-to-video` 会把字幕复制到匹配视频所在的目录；`rename` 会在字幕原目录中直接重命名源文件；`copy-to-chosen` 会把字幕复制到 `--output-dir` 指定的目录。`copy-to-chosen` 必须同时传入 `--output-dir`，另外两种模式则不接受该参数。

`rename --mode` controls the file operation. The default `copy-to-video` copies each subtitle beside its matched video; `rename` renames the source subtitle in its existing directory; and `copy-to-chosen` copies it to the directory supplied through `--output-dir`. `--output-dir` is required with `copy-to-chosen` and is rejected with the other two modes.

仅包含时间轴偏移的 `chain` 默认保留输入扩展名；包含 HDR 或字体嵌入步骤时默认输出 `.ass`。若显式指定输出模板，则仍按模板生成文件名。

A shift-only `chain` preserves the input extension by default. A chain containing HDR conversion or font embedding defaults to `.ass`. Explicit output templates retain the requested filename.

GUI 会保护已加载的字幕源文件，CLI 会保护本批次所选的输入文件；常规的覆盖确认或 `--overwrite` 不允许用另一个输出替换这些源文件。在 GUI 中，覆盖确认仅涵盖预检查中列出的目标（包括无法确认是否存在的目标）；其他路径仍使用独占创建或重命名检查。

The GUI protects loaded subtitle sources, and the CLI protects inputs selected for the current batch. Ordinary overwrite consent or `--overwrite` does not allow another output to replace these sources. In the GUI, overwrite consent covers destinations included in the preflight confirmation, including destinations whose existence could not be checked. Other paths retain exclusive creation or rename checks.

`rename --langs auto` 保持和 GUI 一致的默认行为：每个视频只选一个字幕，输出文件名与视频主名（stem）完全一致（如 `Video.ass`）。`rename --langs all` 或显式列表（如 `--langs sc,jp`）可以为同一个视频规划多个字幕，并写成带语言后缀的文件名（如 `Video.sc.ass`、`Video.jp.srt`）；没有语言标记的字幕仍使用与视频同名的文件名（如 `Video.ass`）。如果多行会写入同一个目标路径，CLI 会在写入前拦截这些存在冲突的行。

`rename --langs auto` keeps the same default behavior as the GUI: one subtitle per video, with the output filename matching the video stem exactly (`Video.ass`). `rename --langs all` or an explicit list such as `--langs sc,jp` can plan multiple subtitles for the same video and write them with language suffixes such as `Video.sc.ass` and `Video.jp.srt`; untagged subtitles still use the exact video name (`Video.ass`). If multiple rows would write to the same target path, the CLI blocks those conflicting rows before writing.

`shift --map <FILE>` 使用一个只读时间轴映射文件，不运行 Sushi、alass、FFmpeg 或任何音频自动同步工具。JSON 格式可以写成 `{"rules":[{"start":"00:00:00.000","end":"00:05:00.000","offset":"+1s","label":"opening"},{"startMs":5000,"offsetMs":-500}]}`。也可以使用简单 CSV 行：`start,end,offset,label,enabled`，例如 `00:00:00.000,00:05:00.000,+1s,opening,true`。`start` 为闭区间，`end` 为开区间；规则出现重叠时，按文件顺序以最先匹配的为准。映射文件会在批处理开始前先解析和校验，失败时不会写任何字幕。

`shift --map <FILE>` uses a read-only timing-map file; it does not run Sushi, alass, FFmpeg, or any audio auto-sync helper. JSON can look like `{"rules":[{"start":"00:00:00.000","end":"00:05:00.000","offset":"+1s","label":"opening"},{"startMs":5000,"offsetMs":-500}]}`. A simple CSV shape is also accepted: `start,end,offset,label,enabled`, for example `00:00:00.000,00:05:00.000,+1s,opening,true`. `start` is inclusive, `end` is exclusive, and overlapping rules use the first matching row in file order. The map is parsed and validated before batch processing starts; if validation fails, no subtitles are written.

`style-edit --output-encoding original` 保留源文件编码（默认），`--output-encoding utf-8` 输出无 BOM 的 UTF-8。`--dry-run` 也会检查字符能否完整保留。

`style-edit --output-encoding original` keeps the input encoding by default. Use `--output-encoding utf-8` for UTF-8 without a BOM. A dry run also checks character preservation.

### 全部子命令 | All Subcommands

每个子命令都可通过 `--help` 查看完整参数。

Each subcommand can show the full parameter reference with `--help`.

<!-- Deliberately `text`, not `bash`: GitHub's shell grammar would highlight the
     `shift` subcommand as the shell builtin, coloring one row of this uniform
     list for no reason. This block has no strings/comments, so `text` loses nothing. -->

```text
ssahdrify-cli --help
ssahdrify-cli hdr            --help
ssahdrify-cli shift          --help
ssahdrify-cli embed          --help
ssahdrify-cli rename         --help
ssahdrify-cli style-edit     --help
ssahdrify-cli diagnose-fonts --help
ssahdrify-cli refresh-fonts  --help
ssahdrify-cli chain          --help
ssahdrify-cli licenses       --help
```

### 全局选项 | Global Options

| 选项 / Option              | 说明 / Description                                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--lang <en\|zh>`          | 输出语言；不指定时按系统区域设置自动检测（zh\* → zh，否则 en）/ Output language; auto-detected from OS locale when omitted (zh\* → zh, otherwise en)                                                                                                             |
| `--json`                   | 为支持的子命令输出机器可读 JSON 报告；详见下方 JSON 模式 / Emit machine-readable JSON for supported subcommands; see JSON Mode below                                                                                                                             |
| `--verbose`                | 显示更详细的进度 / Show more detailed progress                                                                                                                                                                                                                   |
| `--quiet`                  | 隐藏常规进度和逐文件文本警告；JSON 报告保留警告字段 / Suppress normal progress and per-file text warnings; JSON reports retain warning fields                                                                                                                    |
| `--dry-run`                | 预览计划执行的操作，不写入文件 / Preview planned work without writing files                                                                                                                                                                                      |
| `--overwrite`              | 允许覆盖已存在的输出文件 / Replace existing output files instead of skipping                                                                                                                                                                                     |
| `--output-dir <DIR>`       | 将输出重定向到指定目录 / Redirect output to a specific directory                                                                                                                                                                                                 |
| `--input-encoding <LABEL>` | 字幕输入编码，默认 `auto`。用于 `chain` 时请放在子命令前，不影响时间映射文件 / Subtitle input encoding, default `auto`. Place before `chain`. Timing maps are unaffected.                                                                                        |
| `--no-cache`               | 跳过本次运行的字体缓存；缓存文件本身保持不变 / Skip the font cache for this run; leave the cache file untouched                                                                                                                                                  |
| `--cache-file <PATH>`      | 使用指定缓存文件路径，覆盖默认路径（见下方缓存位置） / Use a specific cache file path instead of the OS default (see Cache Location below)                                                                                                                       |
| `--fail-fast`              | 任一文件失败即停止处理后续输入；已成功写出的文件会保留，失败输入的目标位置可能残留未完整写入的文件 / Abort the batch on the first failed file; previously-succeeded outputs are kept, but the failed input may leave a partial-write artifact at its destination |

> **JSON 模式 | JSON Mode**
>
> `--json` 适用于 `hdr` / `shift` / `embed` / `rename` / `style-edit` / `chain` 和 `diagnose-fonts`。常规子命令（含 `chain` 与 `--dry-run`）会输出固定 schema 的报告，按文件列出 status (`written` / `planned` / `skipped` / `failed`)、output path、encoding、warnings 等字段；stderr 仍可输出文本形式的诊断信息。`diagnose-fonts --json` 直接输出诊断报告；`refresh-fonts` 使用 stderr 输出状态而不提供 `--json`。
>
> `--json` applies to `hdr` / `shift` / `embed` / `rename` / `style-edit` / `chain` and `diagnose-fonts`. Normal subcommands (including `chain` and `--dry-run`) emit a fixed-schema report listing per-file status (`written` / `planned` / `skipped` / `failed`), output path, encoding, warnings, and related fields; stderr can still print human-readable diagnostics. `diagnose-fonts --json` emits the diagnostic report directly; `refresh-fonts` reports status on stderr rather than `--json`.
>
> 启用 `--diagnose` 时，即使常规文本输出采用默认的 summary 模式，JSON 也会额外包含完整的 `diagnostics` 对象。未启用 `--diagnose` 时，常规 JSON schema 保持不变。
>
> When `--diagnose` is enabled, JSON additionally includes the full `diagnostics` object even when human output uses the default summary mode. Without `--diagnose`, the normal JSON schema is unchanged.
>
> **终端字符串插值安全注意事项 | Terminal string-interpolation safety note**
>
> `--json` 按 RFC 8259 输出；BiDi 控制符（U+200E/U+202E 等）、零宽字符，以及 U+2028/U+2029 行分隔符在 JSON 字符串中都是合法字符，因此不会额外转义。如果用 `jq -r` 将 `.input` / `.output` 等字段还原后再插入到终端（例如 `echo`、提示符或其他 CLI 参数），恶意构造的文件名可能影响终端显示。下游脚本应在终端输出边界自行过滤（如 jq 的 `gsub` 或 shell 包装工具）。CLI 自身的常规文本输出（未启用 `--json`）已在所有打印点调用 `sanitize_for_display`，不受此问题影响。
>
> `--json` output follows RFC 8259, but BiDi format characters (U+200E/U+202E etc.), zero-width characters, and the U+2028/U+2029 line separators are valid in JSON strings and are not additionally escaped. If you use `jq -r` to restore fields such as `.input` / `.output` and then insert or interpolate those values into a terminal (`echo`, prompts, or another CLI's arguments), crafted filenames may affect terminal display. Downstream scripts should sanitize at the terminal output boundary (for example with jq's `gsub` or a wrapping shell tool). The CLI's own human-readable output (without `--json`) already passes every print site through `sanitize_for_display` and is not affected.

字体诊断的 JSON 字段 `weight` 是请求的数字字重。为兼容旧脚本，`bold` 字段仍保留，字重达到 600 时为真。

Font diagnostics include the requested numeric `weight` in JSON. The existing `bold` field remains available and is true at weights of 600 and above.

### 诊断输出 | Diagnostics

`hdr` / `shift` / `embed` / `rename` / `style-edit` 支持 `--diagnose[=summary|full]`。`--diagnose` 与 `--diagnose=summary` 等价，会在命令完成后附加简要诊断；`--diagnose=full` 会列出逐文件细节，`embed` 还会列出字体解析层级（本次传入的字体来源、持久化缓存、系统字体）和缓存状态。`chain` 与 `refresh-fonts` 不支持 `--diagnose`，传入会报错而不是静默忽略。

`hdr` / `shift` / `embed` / `rename` / `style-edit` support `--diagnose[=summary|full]`. `--diagnose` and `--diagnose=summary` are equivalent and attach compact diagnostics after the command finishes; `--diagnose=full` lists per-file details, and `embed` also lists font-resolution tiers (font sources passed for this run, persistent cache, system fonts) plus cache status. `chain` and `refresh-fonts` do not support `--diagnose`; passing it returns an error instead of being silently ignored.

`diagnose-fonts` 是独立的详细诊断命令，默认输出 verbose 报告，而且只读：不写输出字幕、不刷新或修改字体缓存。它接受字幕输入和字体解析选项：`--font-dir`、`--recursive-font-dir`、`--font-file`、`--no-system-fonts`、`--no-cache`、`--cache-file`、`--lang`、`--json`。需要确认字体文件是否真的能被子集化时，可显式加入 `--subset-check`；该检查只在内存中运行，不写出字幕。

`diagnose-fonts` is the standalone detailed diagnostic command. It is verbose by default and read-only: it does not write output subtitles and does not refresh or modify the font cache. It accepts subtitle inputs plus font-resolution options: `--font-dir`, `--recursive-font-dir`, `--font-file`, `--no-system-fonts`, `--no-cache`, `--cache-file`, `--lang`, and `--json`. Add `--subset-check` explicitly when you need to confirm whether resolved font files can actually be subset; the check runs in memory and does not write subtitles.

`diagnose-fonts` 和带 `--diagnose` 的 `embed` 还会输出 package-level Font QA 状态：`complete`、`incomplete` 或 `blocked`。`complete` 表示已检查文件里的字体引用全部解析成功；`incomplete` 表示有缺失字体、警告或被跳过的可选子集化检查；`blocked` 表示文件诊断失败、字体解析错误，或 `--subset-check` 明确失败。

`diagnose-fonts` and `embed --diagnose` also report a package-level Font QA status: `complete`, `incomplete`, or `blocked`. `complete` means all font references in the checked files resolved successfully; `incomplete` means missing fonts, warnings, or skipped optional subset checks remain; `blocked` means a file diagnostic failed, a font resolution errored, or `--subset-check` explicitly failed.

为避免诊断命令在异常字幕/字体组合上长时间运行，`--subset-check` 有命令级预算：最多 128 次子集化调用，累计子集输出约 100 MiB；超出后剩余检查会标记为 skipped，并输出一次 budget exhausted 警告。

To prevent diagnostics from running too long on unusual subtitle/font combinations, `--subset-check` uses one command-level budget: up to 128 subset calls and about 100 MiB of cumulative subset output. After that, remaining checks are marked skipped and one budget-exhausted warning is emitted.

```bash
# 附加简要诊断 / Attach compact diagnostics
ssahdrify-cli embed --diagnose input.ass

# 附加完整诊断 / Attach full diagnostics
ssahdrify-cli embed --diagnose=full --font-dir "<font-folder>" input.ass

# 只诊断字体解析，不写字幕 / Diagnose font resolution only, no subtitle writes
ssahdrify-cli diagnose-fonts --font-dir "<font-folder>" input.ass

# 额外检查已解析字体能否子集化 / Also check whether resolved fonts can be subset
ssahdrify-cli diagnose-fonts --subset-check --font-dir "<font-folder>" input.ass

# 下游打包必须完整嵌入字体时推荐 / Recommended when downstream packaging requires every font
ssahdrify-cli embed --font-dir "<font-folder>" --on-missing fail --fail-fast --diagnose input.ass
```

`embed` 默认仍使用 `--on-missing warn`：能嵌入的字体会继续嵌入，缺失或子集化失败的字体会变成 warning。此时输出文件可能已经写出，但 summary 会明确显示 `written with warnings / incomplete`，避免把部分成功误读成「全部字体都成功」。

`embed` still defaults to `--on-missing warn`: fonts that can be embedded continue to be embedded, while missing fonts or subset failures become warnings. In that case the output file may already be written, but the summary explicitly says `written with warnings / incomplete` so partial success is not mistaken for “all fonts succeeded.”

### 字体缓存 | Font Cache

`embed` 每次启动通常都要扫描每个 `--font-dir`（浅层）或 `--recursive-font-dir`（递归）下的字体文件，构建查找表（一般几秒到几十秒；5000+ 字体可能需要几分钟）。**持久化字体缓存**能将这一过程变为一次性操作：先运行 `refresh-fonts`，将字体元数据写入磁盘上的 SQLite 文件；之后 `embed` 会在缓存仍有效时直接复用它，跳过扫描。对按集批量处理字幕的字幕组尤其有用。

The `embed` subcommand normally scans the font files under each shallow `--font-dir` or recursive `--recursive-font-dir` every time it starts to build its lookup table (usually seconds to tens of seconds; minutes for 5000+ font collections). The **persistent font cache** turns this into a one-time step: run `refresh-fonts` to write font metadata into a SQLite file on disk, then later `embed` calls reuse it while the cache is still valid. This is especially useful for fan-sub teams processing episodes in batches.

#### 工作流 | Workflow

```bash
# 一次性扫描字体目录，构建缓存 / Scan once to build the cache
ssahdrify-cli refresh-fonts --font-dir "<anime-font-folder>" --font-dir "<latin-font-folder>"

# 也可以把一棵字体目录树作为一个来源 / Or track one whole directory tree as one source
ssahdrify-cli refresh-fonts --recursive-font-dir "<font-library-root>"

# 后续 embed 自动复用缓存（不再扫描） / Subsequent embed uses cache (no scan)
ssahdrify-cli embed input.ass

# 也可以继续加 --font-dir，临时合并额外字体来源（缓存 + 额外目录） /
# You can still pass --font-dir to merge extra dirs with the cache
ssahdrify-cli embed --font-dir "<project-font-folder>" input.ass

# 本次强制不用缓存 / Force no-cache for one run
ssahdrify-cli --no-cache embed --font-dir "<font-folder>" input.ass

# 字体目录变更后刷新缓存 / Refresh cache after fonts change
ssahdrify-cli refresh-fonts --font-dir "<anime-font-folder>" --font-dir "<latin-font-folder>"
```

#### 缓存位置 | Cache Location

Windows 默认位置（与 GUI 缓存独立，避免锁竞争）：

- Windows: `%APPDATA%/ssahdrify/cli_font_cache.sqlite3`

`--cache-file <PATH>` 可改用指定路径。

The default Windows location is separate from the GUI cache to avoid lock contention:

- Windows: `%APPDATA%/ssahdrify/cli_font_cache.sqlite3`

Use `--cache-file <PATH>` to choose a different path.

#### 漂移检测 | Drift Detection

`embed` 启动时会校验每个缓存来源的目录清单和候选字体文件元数据，包括递归来源的子文件夹。如果发现漂移（说明你添加 / 删除 / 替换 / 重命名了字体文件或文件夹），CLI 会在 stderr 列出发生变化的来源及其扫描范围，本次运行自动回退到无缓存模式（使用显式字体来源或系统字体），并提示你运行 `refresh-fonts` 更新。**缓存不会被静默重建**——缓存写入必须由 `refresh-fonts` 显式触发。

At startup, `embed` validates each cached source's directory inventory and candidate-font metadata, including nested folders for recursive sources. If drift is detected (meaning you added, deleted, replaced, or renamed font files or folders), the CLI lists the changed source and its scan scope on stderr, automatically falls back to no-cache mode for this run (using explicit font sources or system fonts), and tells you to run `refresh-fonts`. **The cache is never silently rebuilt** — cache writes are always triggered explicitly by `refresh-fonts`.

#### 限制 | Limitations

- `--font-dir` 和 GUI 的「添加文件夹 / Add Folder」始终只扫描一层；`--recursive-font-dir` 和「添加字体库 / Add Font Library」才会递归扫描。两种范围可以同时用于同一个根目录，并作为独立来源管理。
- 字体缓存最多记录 256 个来源。单个递归扫描还受 4096 个真实目录、64 层深度、50,000 个候选字体文件、128 GiB 候选文件总量和 200,000 个目录项等安全上限约束。
- 单个缓存来源最多安全写入 **32,768 个 font faces**。超过上限、用户取消、遇到读取不完整或扫描期间来源变化时，结果不会作为完整缓存写入；GUI 已成功读取的部分字体可以仅在当前会话继续使用，并会明确提示。
- 单个字体文件的扫描/子集化读取上限为 **64 MiB**；超过会被拒绝并报告错误。
- 递归扫描不会跟随符号链接、Windows junction 或其他 reparse point（重解析点），从而避免越过所选字体库根目录或形成目录循环。
- GUI 和 CLI 各自使用独立缓存文件，避免 SQLite 锁竞争；同一个可执行文件同一时间只会打开一个缓存文件（默认路径或 `--cache-file` 覆盖路径）。当 `chain` 包含 `embed` 步骤时，会以只读方式读取持久化缓存（遵循 `--no-cache` 与 `--cache-file`，检测到漂移时自动回退且不修改缓存文件）；不包含 `embed` 步骤的 `chain` 会提示缓存参数不生效。
- 字体缓存格式版本 8 会记录数字字重。旧缓存缺少该信息，程序不会自动改写。请先记下字体来源。图形界面中选择「清除缓存」后重新添加来源。命令行用户可先将程序报告的不兼容缓存文件移到别处，再用 `refresh-fonts` 和 `--font-dir` 或 `--recursive-font-dir` 重建。重建只影响字体索引，不会删除字体文件。

- `--font-dir` and GUI **Add Folder** always scan one level; only `--recursive-font-dir` and **Add Font Library** recurse. The same root can be tracked independently in both scopes.
- The font cache tracks at most 256 sources. A recursive scan is also bounded to 4096 real directories, 64 levels, 50,000 candidate font files, 128 GiB of candidate-file data, and 200,000 directory entries.
- A single cached source can safely persist **32,768 font faces**. A ceiling hit, user cancellation, incomplete read, or source mutation prevents publication as a complete cache; successfully parsed GUI results may remain available for the current session with an explicit notice.
- A single font file is capped at **64 MiB** for scanning/subsetting; larger files are refused with an error.
- Recursive scans do not follow symbolic links, Windows junctions, or other reparse points, which prevents traversal outside the chosen library root and directory cycles.
- GUI and CLI use separate cache files to avoid SQLite lock contention; a single binary opens exactly one cache at a time (default path or `--cache-file` override). When `chain` includes an `embed` step, it consults the persistent cache in read-only mode (honoring `--no-cache` and `--cache-file` and falling back on drift without mutating the cache); chains without an `embed` step report those flags as inert.
- Font cache format 8 records numeric weights. Older indexes lack this information and are left intact. Note your source folders before rebuilding. In the GUI choose **Clear cache**, then add the sources again. For the CLI, move the reported incompatible cache file aside, then run `refresh-fonts` with `--font-dir` or `--recursive-font-dir`. Rebuilding the index leaves font files untouched.

---

## 背景 | Background

SSA/ASS 字幕自身不带色彩空间元数据，渲染器通常会按 SDR 处理，结果是字幕在 HDR 画面里显得过饱和、过亮。播放 HDR 视频时，显示设备会进入 HDR 模式，但字幕仍按 SDR 混合，色差就来自这里。

SSA/ASS subtitles do not carry color-space metadata, so renderers usually treat them as SDR content. The result is that subtitles can look oversaturated and overly bright in HDR video. When an HDR video plays, the display enters HDR mode, but subtitles are still blended as SDR; that is where the color mismatch comes from.

> 如果你的播放器已经能正确处理字幕亮度（例如 mpv 的 `blend-subtitles=video`，或 madVR 配合 xy-SubFilter 的字幕色彩管理），则不需要本工具。
>
> If your player already handles subtitle brightness correctly (e.g. mpv with `blend-subtitles=video`, or madVR with xy-SubFilter color management), you don't need this tool.

_相关讨论 / Related discussion: [libass/libass#297](https://github.com/libass/libass/issues/297)_

相关工具 / Related tool: [arition/SubRenamer](https://github.com/arition/SubRenamer) 也是视频与字幕重命名工作流的一个选择（按字母顺序 + 序号配对）。本项目的批量重命名功能（Tab 4）则使用面向字幕组命名习惯的正则配对流程，代码独立实现。

For video-and-subtitle rename workflows, [arition/SubRenamer](https://github.com/arition/SubRenamer) is another option (alphabetical + index pairing). This project's Batch Rename feature (Tab 4) uses an independently implemented regex pairing flow built around common fan-sub naming patterns.

---

## HDR 转换原理 | How HDR Conversion Works

```
SSA/ASS 字幕颜色 (sRGB)
├─ 1. Color.js 转换为 XYZ (D65)
├─ 2. PQ：按目标亮度 / 203 缩放，再由 Color.js 转换为 rec2100pq
│     HLG：按目标亮度缩放，转换为 BT.2020 线性 RGB，再手动应用逆 OOTF + OETF
└─ 3. 限制到 0–255 并取整，写回字幕颜色值
```

```
SSA/ASS subtitle colors (sRGB)
├─ 1. Convert to XYZ (D65) with Color.js
├─ 2. PQ: scale by target brightness / 203, then use Color.js to convert to rec2100pq
│     HLG: scale by target brightness, convert to BT.2020 linear RGB, then apply manual inverse OOTF + OETF
└─ 3. Clamp to 0–255, round, and write the subtitle color values
```

### 精度说明 | Accuracy Note

颜色引擎的[回归测试](src/features/hdr-convert/color-engine.test.ts)将 PQ 和 HLG 的代表性输入与 Python `colour-science` 生成的参考值逐项比较，要求输出的 8 位 RGB 数值完全一致。HLG 路径手动实现 BT.2100 逆 OOTF + OETF，不使用 Color.js 的 `rec2100hlg` 转换。这些测试仅验证了所选输入的数值结果，并未覆盖所有可能的输入，也未验证在所有播放器中的显示效果。

The color engine's [regression tests](src/features/hdr-convert/color-engine.test.ts) compare representative PQ and HLG inputs with reference values from Python `colour-science`, requiring exact 8-bit RGB results. The HLG path manually implements the BT.2100 inverse OOTF + OETF rather than using Color.js's `rec2100hlg` conversion. These tests cover selected numerical results, not every possible input or the appearance in every player.

由于字幕混合链路和 HDR 显示环境很复杂（HDMI 元数据协商、显示器色调映射等），实际效果主要保证「红还是红、蓝还是蓝」的基础观感，不适合严格校色场景。

Due to the complexity of subtitle blending pipelines and HDR display environments (HDMI metadata negotiation, display tone mapping, etc.), the result is mainly intended to preserve the basic impression that “red stays red and blue stays blue.” It is not meant for strict color-accuracy or color-grading workflows.

---

## 从源码构建 | Build from Source

> [!IMPORTANT]
> 源码构建、运行兼容性和发布版仅支持 Windows 10/11 x64；不再维护 Linux 或 macOS 兼容性。
>
> Source builds, runtime compatibility, and releases support Windows 10/11 x64 only. Linux and macOS compatibility is no longer maintained.

### 前置条件 | Prerequisites

- [Node.js](https://nodejs.org/)（支持 v26.15.1 及以上的 v26 LTS / v26 LTS from v26.15.1）
- npm 12.2.3（由 `packageManager` 声明并由 CI 强制 / declared by `packageManager` and enforced in CI）
- [Rust 工具链 / Rust toolchain](https://rustup.rs/)（最低 1.100.1，与仓库锁定且经过测试的稳定工具链一致；rustup 会自动选择该版本 / 1.100.1 minimum, matching the repository-pinned tested stable toolchain; rustup selects that version automatically）
- Windows: [Microsoft C++ Build Tools / C++ 构建工具](https://v2.tauri.app/start/prerequisites/#windows)。安装构建工具时勾选「Desktop development with C++ / 使用 C++ 的桌面开发」，并使用 MSVC Rust 工具链。运行图形界面还需要[下载部分](#下载--download)说明的 WebView2 Runtime。 / Select **Desktop development with C++** in the Build Tools installer and use the MSVC Rust toolchain. Running the GUI also requires the WebView2 Runtime described under [Download](#下载--download).

Node.js、npm 和 Rust 仅用于源码构建；使用发布的可执行文件不需要安装它们。

Node.js, npm, and Rust are only needed to build from source; users of the released executables do not need to install them.

源码构建跟踪当前活跃的 Node LTS 主版本（CI 在该版本线最新稳定版上验证），Rust 的最低版本与锁定的构建工具链保持一致，不再额外维护面向外部源码编译者的旧版本兼容矩阵。构建基线会随经过验证的维护更新推进；这不等于改变可执行文件的系统运行要求。

Source builds track the current active Node LTS line (validated on its latest stable release in CI), and the Rust minimum matches the pinned build toolchain without a separate older-version compatibility matrix. Reviewed maintenance advances these build baselines; the executables' operating-system requirements are a separate concern.

### 开发 | Development

```bash
git clone https://github.com/koagaroon/ssaHdrify-tauri.git
cd ssaHdrify-tauri
node scripts/check-npm-install.mjs
npm ci
npm run tauri dev
```

### 构建 | Production Build

```bash
# GUI portable executable
npm run tauri build

# CLI portable executable
npm run build:cli

# Build both GUI and CLI
npm run build:all
```

`npm run build:all` 会依次生成 GUI 和 CLI 两个原生发布版可执行文件；GUI 阶段由 Tauri 的 `beforeBuildCommand` 自动运行 TypeScript 7 类型检查和 Vite 前端构建。

`npm run build:all` produces both native release executables in sequence. During the GUI stage, Tauri's `beforeBuildCommand` automatically runs the TypeScript 7 type-check and Vite frontend build.

在 Windows 上，便携式 exe 默认生成到 `src-tauri/target/release/`。应用本身无需安装，但图形界面仍需要上文说明的 WebView2 Runtime。`tauri.conf.json` 目前设置了 `bundle.active: false`，因此默认生成便携式二进制文件，而不是安装包。

On Windows, portable executables are produced under `src-tauri/target/release/` by default. The application itself has no installer; the GUI still requires the WebView2 Runtime described above. `tauri.conf.json` currently sets `bundle.active: false`, so the default output is portable binaries rather than installers.

Default Windows release build outputs:

```text
src-tauri/target/release/ssahdrify.exe
src-tauri/target/release/ssahdrify-cli.exe
```

设置 `CARGO_TARGET_DIR` 或显式传入 `--target` 会改变输出位置。如果 Windows 上的 Rusty V8 构建因 Cargo 缓存与构建输出位于不同盘符而报目录链接权限错误，可在当前 PowerShell 会话中将输出目录移到 Cargo 缓存所在盘，再重试构建：

Setting `CARGO_TARGET_DIR` or passing an explicit `--target` changes the output location. If a Windows Rusty V8 build reports a directory-link privilege error while the Cargo cache and build output are on different drives, move the output to the cache's drive for the current PowerShell session and retry:

```powershell
$cargoCache = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE ".cargo" }
$env:CARGO_TARGET_DIR = Join-Path $cargoCache "ssahdrify-target"
npm run build:all
```

### 修改 V8 数学代码并重新链接 CLI | Modify V8 Math Code and Relink the CLI

**已发布的 v1.9.1 / Published v1.9.1** — [v1.9.1](https://github.com/koagaroon/ssaHdrify-tauri/releases/tag/v1.9.1) 的配套源码包 `ssahdrify_v1.9.1_source.tar.gz` 解压为 `ssahdrify-v1.9.1-source/`。该版本使用 Rusty V8 150.4.0 和 glibc 数学代码。请按 [v1.9.1 的重新链接说明](https://github.com/koagaroon/ssaHdrify-tauri/blob/v1.9.1/README.md#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli) 操作。

The [v1.9.1 source archive](https://github.com/koagaroon/ssaHdrify-tauri/releases/tag/v1.9.1) contains Rusty V8 150.4.0 and the glibc math sources. Use the [v1.9.1 relinking instructions](https://github.com/koagaroon/ssaHdrify-tauri/blob/v1.9.1/README.md#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli) with that archive.

从 [发布页面](https://github.com/koagaroon/ssaHdrify-tauri/releases) 选择对应版本，下载配套源码包，解压到 Cargo 缓存所在的盘符。以 v1.10.0 为例，发布后的文件名为 `ssahdrify_v1.10.0_source.tar.gz`。`ssahdrify-v1.10.0-source/` 目录包含应用源码 `app/` 和 [Rusty V8 158.1.0](https://github.com/denoland/rusty_v8/tree/f7258fb721d8c52a96ea366a94f67c17c846fbfe) 源码 `rusty_v8/`，包括[固定版本的 V8](https://github.com/denoland/v8/tree/297f7771e10071f09a77a53b3d1955957e4ceca5)、`tools/win` 和其他子模块。仅下载 crates.io 的包不足以重建 V8。

Download the companion archive for your version from [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases) and extract it on the same drive as the Cargo cache. For v1.10.0, the archive will be named `ssahdrify_v1.10.0_source.tar.gz` upon publication. The `ssahdrify-v1.10.0-source/` directory contains the application in `app/` and [Rusty V8 158.1.0](https://github.com/denoland/rusty_v8/tree/f7258fb721d8c52a96ea366a94f67c17c846fbfe) in `rusty_v8/`, including [the pinned V8 revision](https://github.com/denoland/v8/tree/297f7771e10071f09a77a53b3d1955957e4ceca5), `tools/win`, and all other submodules. The crates.io package alone lacks source-build inputs.

在 `rusty_v8/third_party/llvm-libc/src/` 中修改数学实现，保持 V8 接口和构建特性不变。除上述 Windows 构建环境外，还需要 Python 3、`curl`、网络连接和足够的磁盘空间。构建脚本会下载所需的工具，包括 libclang。若使用自定义 LLVM，请使用 libclang 21.1 或更高版本，并将 `LIBCLANG_PATH` 指向 `libclang.dll` 所在目录。

Edit the math implementation under `rusty_v8/third_party/llvm-libc/src/` while preserving the V8 interface and build features. In addition to the Windows prerequisites above, allow for Python 3, `curl`, network access and sufficient disk space. The build downloads tools including libclang. For a custom LLVM installation, use libclang 21.1 or newer and set `LIBCLANG_PATH` to the directory containing `libclang.dll`.

在新的 PowerShell 7.4 或更高版本会话中，将 `<extracted-source-root>` 替换为包含这两个目录的路径。命令会创建独立的输出目录，编译修改后的 V8，再将静态库及配套绑定用于 CLI 构建。每一步失败时会停止。

In a fresh PowerShell 7.4 or newer session, replace `<extracted-source-root>` with the parent directory of both source trees. The commands create separate output directories, compile the modified V8, then use its static library and matching bindings in the CLI build. A failed command stops the sequence.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location '<extracted-source-root>'
$sourceRoot = (Get-Location).Path
$toolchainToml = Get-Content -Raw -LiteralPath (Join-Path $sourceRoot 'app/rust-toolchain.toml')
if ($toolchainToml -notmatch '(?m)^channel\s*=\s*"(?<channel>\d+\.\d+\.\d+)"\s*\r?$') {
  throw 'Failed to read pinned Rust channel from app/rust-toolchain.toml'
}
$rustToolchain = "+$($Matches.channel)"
$buildRoot = Join-Path $sourceRoot ('build-' + [guid]::NewGuid().ToString('N'))
$env:PYTHON = (Get-Command python -CommandType Application).Source
$env:CARGO_TARGET_DIR = Join-Path $buildRoot 'v8'
$env:V8_FROM_SOURCE = '1'
Set-Location (Join-Path $sourceRoot 'rusty_v8')
cargo $rustToolchain build --locked --release --lib --features simdutf --target x86_64-pc-windows-msvc

$releaseDir = Join-Path $env:CARGO_TARGET_DIR 'x86_64-pc-windows-msvc/release'
$outputs = @('build/gn_out', 'gn_out' | ForEach-Object {
  $dir = Join-Path $releaseDir $_
  if ((Test-Path -LiteralPath (Join-Path $dir 'obj/rusty_v8.lib') -PathType Leaf) -and
      (Test-Path -LiteralPath (Join-Path $dir 'src_binding.rs') -PathType Leaf)) { $dir }
})
if ($outputs.Count -ne 1) { throw 'Expected one matching V8 library and binding pair.' }
$gnOutput = $outputs[0]
$env:RUSTY_V8_ARCHIVE = (Resolve-Path (Join-Path $gnOutput 'obj/rusty_v8.lib')).Path
$env:RUSTY_V8_ARCHIVE_SHA256 = (Get-FileHash -LiteralPath $env:RUSTY_V8_ARCHIVE -Algorithm SHA256).Hash.ToLowerInvariant()
$env:RUSTY_V8_SRC_BINDING_PATH = (Resolve-Path (Join-Path $gnOutput 'src_binding.rs')).Path
Remove-Item Env:V8_FROM_SOURCE
$env:CARGO_TARGET_DIR = Join-Path $buildRoot 'app'
Set-Location (Join-Path $sourceRoot 'app')
node scripts/check-npm-install.mjs
npm ci
npm run typecheck:ts7
npm run build:engine
cargo $rustToolchain build --locked --release --bin ssahdrify-cli --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc
& (Join-Path $env:CARGO_TARGET_DIR 'x86_64-pc-windows-msvc/release/ssahdrify-cli.exe') --version
```

生成的 CLI 位于独立的应用构建目录中。`RUSTY_V8_ARCHIVE` 和 `RUSTY_V8_SRC_BINDING_PATH` 分别指定同一次构建生成的静态库和绑定。已对照[固定版本的构建脚本](https://github.com/denoland/rusty_v8/blob/f7258fb721d8c52a96ea366a94f67c17c846fbfe/build.rs)核对这些设置。完整的 V8 源码重建尚未在本项目中验证。

The resulting CLI is in the separate application build directory. `RUSTY_V8_ARCHIVE` and `RUSTY_V8_SRC_BINDING_PATH` select the library and bindings from the same build. These settings were checked against the [pinned build script](https://github.com/denoland/rusty_v8/blob/f7258fb721d8c52a96ea366a94f67c17c846fbfe/build.rs). A complete V8 source rebuild remains unverified in this project.

### 测试 | Testing

```bash
npm run test:run                                  # 前端单元测试 / Frontend unit tests
npm run typecheck:all                             # TypeScript 7 release gate + TypeScript 6 API compatibility
npm run audit:dependencies                       # 完整依赖审计，不接受漏洞例外 / Full dependency audit without exceptions
npm run build:engine                              # 构建 CLI 内嵌引擎及许可声明 / Build the embedded CLI engine and notices
cargo test --manifest-path src-tauri/Cargo.toml   # Rust 后端测试 / Rust backend tests
```

> `npm test` 默认进入 watch 模式（开发用）；`npm run test:run` 是单次运行。
>
> `npm test` defaults to watch mode (development); use `npm run test:run` for a single-pass run.
>
> 发布构建使用原生 TypeScript 7 类型检查；ESLint 和 `typescript-eslint` 通过官方 `@typescript/typescript6` 兼容包继续使用 TypeScript 6 的程序化 API。CI 会检查两个工具链。请使用上面的 `npm run typecheck:*` 脚本；不要依赖裸 `tsc` / `npx tsc` 的解析顺序。
>
> Release builds use native TypeScript 7 for type-checking. ESLint and `typescript-eslint` continue to use TypeScript 6's programmatic API through the official `@typescript/typescript6` compatibility package, and CI checks both toolchains. Use the `npm run typecheck:*` scripts above instead of relying on bare `tsc` / `npx tsc` resolution order.
>
> `Dependency Watch` 是只读的每周检查：它按 Windows x64 构建图监视直接 npm 和 Cargo 依赖、关键 Windows 运行时间接 crate（`wry`、`tao`、`webview2-com`）、TypeScript 别名工具链、Node.js LTS 与锁定的 npm / Rust 构建工具、实际内置的 SQLite 源码，以及锁定到完整提交哈希的 GitHub Actions，并标注每一项是进入 `.exe` 的运行时代码、构建产物工具，还是仅限开发 / CI。发现更新或需要人工评估的新版本时，它会将工作流运行标红并写入汇总；不会创建分支或拉取请求。其余间接依赖的普通更新不在监视范围内；依赖安全漏洞由 GitHub Dependabot Alerts 单独监视。
>
> `Dependency Watch` is a read-only weekly check over the Windows x64 graph for direct npm and Cargo dependencies, selected Windows runtime transitive crates (`wry`, `tao`, `webview2-com`), the aliased TypeScript toolchain, Node.js LTS and pinned npm/Rust build tools, the actual bundled SQLite source, and GitHub Actions pinned to full commit hashes. Each row labels whether updates affect code shipped in the `.exe` binaries, build-output tools, or dev/CI tooling only. Available updates or versions needing manual review mark the workflow run red and produce a summary; the watch cannot create a branch or pull request. Other ordinary transitive dependency updates are outside this monitor's scope; GitHub Dependabot Alerts separately monitor dependency security vulnerabilities.
>
> 报告另行比较当前源码与最新稳定发布标签中的依赖和构建输入，按解析后的依赖闭包区分进入 `.exe` 的运行时依赖变更、打包 / 编译工具变更与仅涉及开发 / CI 的变更。差异仅供发布决策参考，不代表已检查可执行文件内容或必须立即发布。发布标签、历史记录或网络数据无法核实时，监视结果会标为不完整；成功确认尚无稳定发布则会明确显示没有比较基线。
>
> A separate report compares selected dependency and build inputs with the latest stable release tag, using resolved dependency closures to distinguish shipped `.exe` runtime changes, bundler/compiler changes, and dev/CI-only changes. Differences inform a release decision; they do not establish executable contents or require immediate publication. Unverifiable release tags, history, or network data make the monitor incomplete; a verified absence of stable releases is reported explicitly as no baseline.

安装依赖前，先直接运行 `node scripts/check-npm-install.mjs`；它不依赖 `node_modules`，会拒绝未经评估的项目安装脚本、工作区和隐式原生安装入口。CI 也会在每次 `npm ci` 前执行这项检查。

Before installing dependencies, run `node scripts/check-npm-install.mjs` directly. It needs no `node_modules` and rejects unreviewed project install hooks, workspaces, and implicit native installation. CI also runs it before every `npm ci`.

`npm run audit:dependencies` 会审计完整的 npm 依赖图，包括开发、可选和对等依赖。任何级别的漏洞都会使检查失败，不接受例外；审计无法完成、报告不完整或结果与退出状态不一致时也会失败。直接运行 `npm audit` 可查看原始报告。

`npm run audit:dependencies` audits the complete npm dependency graph, including development, optional, and peer dependencies. Any reported vulnerability fails the check, regardless of severity, with no exceptions. Failed audits, incomplete reports, and inconsistent exit statuses also fail. Run `npm audit` directly to inspect the raw report.

---

## 架构 | Architecture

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
│  - FontSourceModal UI        │ │  - sys-locale (--lang auto)                 │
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

## 致谢 | Credits

- 原项目 / Original project: [ying](https://github.com/ying) (2021), [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify) (2024-2025)
- 应用图标 / App icon: 为本项目制作的 H-transition 图形，源文件见 `src-tauri/icons/source.svg` / H-transition artwork created for this project; source: `src-tauri/icons/source.svg`
- 部分界面图标 / Some interface glyphs: [Feather Icons](https://github.com/feathericons/feather)（MIT）

---

## 许可证 | License

Copyright (C) 2021 ying  
Copyright (C) 2024-2025 gky99  
Copyright (C) 2026 koagaroon

本项目采用 [GNU 通用公共许可证 v3.0 或更高版本](LICENSE) 授权。

This project is licensed under the [GNU General Public License v3.0 or later](LICENSE).

### 来源与衍生作品 | Origin and Derivative Work

本项目是 [ssaHdrify](https://github.com/gky99/ssaHdrify) 的 Tauri 桌面重写版，原项目由 ying (2021) 创建，后由 gky99 (2024-2025) 维护。原项目同样采用 GPL-3.0 授权。

This project is a Tauri desktop rewrite of [ssaHdrify](https://github.com/gky99/ssaHdrify).
The original project was created by ying (2021) and later maintained by gky99 (2024-2025).
It is also licensed under GPL-3.0.

HDR 色彩转换算法用 TypeScript（基于 [Color.js](https://colorjs.io/)）重新实现，方案参考了 Python 原版（使用 [colour-science](https://www.colour-science.org/)）。实现代码重新编写，未原样照搬；但出于许可证考量，本项目仍按衍生作品处理。

The HDR color conversion algorithm was reimplemented in TypeScript (using
[Color.js](https://colorjs.io/)) based on the approach in the Python version
(which used [colour-science](https://www.colour-science.org/)). No code was
copied verbatim; the implementation is new, but the project is treated as a
derivative work for license purposes.

### 算法归属 | Algorithm Attribution

`src/features/font-embed/font-collector.ts` 中的字体收集算法受 [Aegisub](https://github.com/Aegisub/Aegisub) 的 FontCollector 设计（BSD-3-Clause）启发。未复制 Aegisub 代码；TypeScript 实现由本项目独立编写。

The font collection algorithm in `src/features/font-embed/font-collector.ts`
is inspired by [Aegisub](https://github.com/Aegisub/Aegisub)'s FontCollector
design (BSD-3-Clause). No Aegisub code was copied; the implementation is
original TypeScript written for this project.

本软件的部分功能基于 FreeType 团队的工作。Skrifa 使用了移植自 FreeType 的向量归一化算法。完整的 [FreeType 许可](src/assets/licenses/native-sources/FreeType-FTL.txt) 以及 HarfBuzz、FontTools 和 Rust Font Tools 的相关声明可在「关于」的离线许可清单中查看。

This software is based in part on the work of the FreeType Team. Skrifa uses a vector normalization routine adapted from FreeType. The offline notices in **About** include the [FreeType License](src/assets/licenses/native-sources/FreeType-FTL.txt) and credits for HarfBuzz, FontTools and Rust Font Tools.

### 第三方依赖 | Third-Party Dependencies

下表列出主要直接依赖和随应用分发的资产；完整的传递依赖链请分别参见 `package-lock.json` 和 `src-tauri/Cargo.lock`。

The tables below list the main direct dependencies and bundled assets. For the full transitive dependency chain, see `package-lock.json` and `src-tauri/Cargo.lock`, respectively.

#### 运行时依赖（随应用分发）| Runtime (shipped with the application)

| 组件 / Component                                                             | 许可证 / License                                                                                                                                                  | 用途 / Usage                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tauri](https://tauri.app/)                                                  | Apache-2.0 OR MIT                                                                                                                                                 | 桌面应用框架 / Desktop app framework                                                                                                                                                                                             |
| [Tauri plugins](https://v2.tauri.app/plugin/)                                | Apache-2.0 OR MIT                                                                                                                                                 | 对话框、文件访问、日志和单实例启动保护 / Dialog, filesystem, logging, and single-instance startup protection                                                                                                                     |
| [React](https://react.dev/) / React DOM                                      | MIT                                                                                                                                                               | UI 框架 / UI framework                                                                                                                                                                                                           |
| [React Window](https://github.com/bvaughn/react-window)                      | MIT                                                                                                                                                               | 大列表虚拟滚动 / Virtualized large lists                                                                                                                                                                                         |
| [Color.js](https://colorjs.io/)                                              | MIT                                                                                                                                                               | HDR 色彩空间转换 (PQ/HLG) / HDR color space conversion                                                                                                                                                                           |
| [entities](https://github.com/fb55/entities)                                 | BSD-2-Clause                                                                                                                                                      | WebVTT 文本字符引用解码（GUI 与 CLI）/ WebVTT text character-reference decoding (GUI and CLI)                                                                                                                                    |
| [windows-rs](https://github.com/microsoft/windows-rs)                        | MIT OR Apache-2.0                                                                                                                                                 | 通过 Windows 自带的 [DirectWrite](https://learn.microsoft.com/windows/win32/directwrite/direct-write-portal) 查找系统字体 / Rust bindings for installed font matching through Windows DirectWrite. Windows supplies DirectWrite. |
| [Fontations](https://github.com/googlefonts/fontations)                      | MIT OR Apache-2.0                                                                                                                                                 | 字体子集化及字体数据读写 / Font subsetting, reading and writing with Skera, Skrifa, read-fonts and write-fonts                                                                                                                   |
| [chardetng](https://github.com/hsivonen/chardetng)                           | MIT OR Apache-2.0                                                                                                                                                 | 编码检测 (Firefox 引擎) / Encoding detection (Firefox's engine)                                                                                                                                                                  |
| [encoding_rs](https://github.com/hsivonen/encoding_rs)                       | (Apache-2.0 OR MIT) AND BSD-3-Clause                                                                                                                              | 编码转换 / Encoding conversion                                                                                                                                                                                                   |
| [rusqlite / libsqlite3-sys](https://github.com/rusqlite/rusqlite)            | [MIT](src/assets/licenses/native-notices.txt)                                                                                                                     | 字体缓存和本地字体索引的 Rust 绑定 / Rust bindings for the font cache and local font index                                                                                                                                       |
| [SQLite](https://sqlite.org/)                                                | [公有领域 / Public domain](https://sqlite.org/copyright.html)                                                                                                     | 随可执行文件静态编译的缓存数据库 / Cache database statically compiled into the executables                                                                                                                                       |
| [serde](https://serde.rs/) / serde_json                                      | MIT OR Apache-2.0                                                                                                                                                 | Rust 序列化 / Rust serialization                                                                                                                                                                                                 |
| [deno_core](https://github.com/denoland/deno)                                | MIT                                                                                                                                                               | 嵌入式 V8 JS 运行时（CLI）/ Embedded V8 JS runtime (CLI)                                                                                                                                                                         |
| [V8](https://v8.dev/)                                                        | BSD-3-Clause + [third-party licenses](src/assets/licenses/native-notices.txt)                                                                                     | JavaScript 引擎（经 deno_core 嵌入，CLI）/ JavaScript engine via deno_core (CLI)                                                                                                                                                 |
| [LLVM libc](https://libc.llvm.org/)                                          | [Apache-2.0 WITH LLVM-exception](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt)                                                                      | V8 数学函数（CLI）/ V8 math functions (CLI)                                                                                                                                                                                      |
| [clap](https://github.com/clap-rs/clap)                                      | MIT OR Apache-2.0                                                                                                                                                 | CLI 参数解析（CLI）/ CLI argument parsing (CLI)                                                                                                                                                                                  |
| [env_logger](https://github.com/rust-cli/env_logger)                         | MIT OR Apache-2.0                                                                                                                                                 | CLI 日志后端（输出到 stderr）/ CLI logging backend on stderr (CLI)                                                                                                                                                               |
| [sys-locale](https://github.com/1Password/sys-locale)                        | MIT OR Apache-2.0                                                                                                                                                 | OS 区域设置检测（驱动 `--lang` 自动检测，CLI）/ OS locale detection driving `--lang` auto (CLI)                                                                                                                                  |
| [base64](https://github.com/marshallpierce/rust-base64)                      | MIT OR Apache-2.0                                                                                                                                                 | Rust 侧字体载荷 base64 编码 / Base64 encoding for Rust-side font payloads                                                                                                                                                        |
| [unicode-normalization](https://github.com/unicode-rs/unicode-normalization) | ([MIT](src/assets/licenses/unicode-normalization-LICENSE-MIT.txt) OR Apache-2.0) AND [Unicode-3.0](src/assets/licenses/unicode-normalization-LICENSE-UNICODE.txt) | Unicode 路径 / 输出键规范化 / Unicode path and output-key normalization                                                                                                                                                          |
| [sha2](https://github.com/RustCrypto/hashes)                                 | MIT OR Apache-2.0                                                                                                                                                 | 样式编辑源文件 SHA-256 修订指纹 / SHA-256 source-revision fingerprints for Style Edit                                                                                                                                            |
| [rfd](https://github.com/PolyMeilex/rfd)                                     | MIT                                                                                                                                                               | 启动失败时的原生错误对话框 / Native error dialog for startup failures                                                                                                                                                            |
| [Feather Icons](https://github.com/feathericons/feather)                     | [MIT](src/assets/licenses/feather-LICENSE.txt)                                                                                                                    | 主题切换等内联界面图标 / Inline interface glyphs, including the theme toggle                                                                                                                                                     |

构建使用锁定的 `libsqlite3-sys` 发布包，将 SQLite 静态编译进两个可执行文件；无需单独安装 SQLite。[SQLite 来源记录](src-tauri/sqlite-bundle.json) 将包的校验值与实际内置的 SQLite 源码及绑定关联起来。两个可执行文件的离线许可声明均包含 Rust 绑定的完整 MIT 许可文本和 SQLite 的公有领域说明。

The build statically compiles SQLite from the locked `libsqlite3-sys` release package into both executables; no separate SQLite installation is needed. The [SQLite source record](src-tauri/sqlite-bundle.json) ties the package checksum to the actual bundled SQLite source and bindings. Both executables' offline notices include the Rust bindings' complete MIT license text and SQLite's public-domain attribution.

#### 捆绑字体（随应用分发）| Bundled Fonts (shipped with the application)

| 字体 / Font                                                                                                                   | 许可证 / License                                                                | 用途 / Usage                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [Inter](https://rsms.me/inter/) · © The Inter Project Authors                                                                 | [SIL Open Font License 1.1](src/assets/fonts/inter/LICENSE.txt) · OFL-1.1       | 拉丁字符界面正文与各语言一致的产品字标 / Latin UI body + stable product wordmark in every locale     |
| [Smiley Sans 得意黑](https://github.com/atelier-anchor/smiley-sans) · © 2022–2024 [atelierAnchor](https://atelier-anchor.com) | [SIL Open Font License 1.1](src/assets/fonts/smiley-sans/LICENSE.txt) · OFL-1.1 | 中文界面副标题展示字体（仅用于中文副标题）/ Chinese-mode tagline display face (Chinese tagline only) |

> OFL-1.1 允许这些字体与任何软件一起捆绑、嵌入和再分发，包括 GPL-3.0 项目；字体及其衍生作品必须继续以 OFL 授权，不得单独销售，且修改版本不得使用相应许可证声明的保留字体名称。随附的 Smiley Sans 许可证声明了 `Smiley` 和 `得意黑`；随附的 Inter 许可证未声明保留字体名称。
>
> OFL-1.1 allows these fonts to be bundled, embedded, and redistributed alongside any software, including GPL-3.0 projects. The fonts and their derivatives must remain licensed under OFL, must not be sold on their own, and modified versions must not use Reserved Font Names declared by their respective licenses. The bundled Smiley Sans license declares `Smiley` and `得意黑`; the bundled Inter license declares none.

在桌面版中，点击页脚的「许可证」即可离线阅读项目 GPL 正文、JavaScript 依赖、捆绑字体与图标、SQLite，以及锁定的 Windows x64 原生依赖许可声明。原生部分包括 Rust crate、V8 及其第三方组件、WebView2 SDK 加载器和 Rust 标准库的许可文本与来源。外部安装的 WebView2 Runtime 不随 exe 捆绑。

In the desktop app, choose **Licenses** in the footer to read offline copies of the project GPL and notices for JavaScript dependencies, bundled fonts and icons, SQLite, and the locked Windows x64 native dependencies. The native section includes Rust crates, V8 and its third-party components, the WebView2 SDK loader, and the Rust standard library, with their license texts and sources. The separately installed WebView2 Runtime is not bundled in the executables.

命令行版运行 `ssahdrify-cli licenses` 可离线查看同一份声明。前端与引擎构建均生成相同的 `third-party-notices.txt` 并将其嵌入各自应用；共享清单保守地包含仅由一个可执行文件使用的组件和部分构建工具，并非逐个二进制文件的链接内容清单。MPL 组件的未修改源码可通过各条目的精确版本来源链接获取，并继续遵循 MPL。其他操作系统的构建需要另行核查原生许可。

Run `ssahdrify-cli licenses` to read the same notices offline. Frontend and engine builds emit identical `third-party-notices.txt` files and embed them in their respective applications. The shared inventory conservatively includes components used by only one executable and some build tools; it is not a per-binary linker inventory. Unmodified MPL-covered source is available under the MPL through each entry's exact-version source link. Builds for other operating systems need a separate native-license review.

原生声明及来源记录保存在 [`src/assets/licenses/native-notices.json`](src/assets/licenses/native-notices.json) 和 [`scripts/native-notice-sources.json`](scripts/native-notice-sources.json)。更新 Cargo 依赖或 Rust 工具链后，先复核新增及内嵌组件的许可证，再运行 `node scripts/native-notices.mjs --write` 并提交生成文件。`--check` 从锁定源码重现清单，CI 会运行该检查；普通前端构建只验证随仓库保存的清单，无需 Cargo 或网络。许可文本不能替代发布时的源码提供义务。

Native notice provenance is recorded in [`src/assets/licenses/native-notices.json`](src/assets/licenses/native-notices.json) and [`scripts/native-notice-sources.json`](scripts/native-notice-sources.json). After changing Cargo dependencies or the Rust toolchain, review licenses for new and embedded components, run `node scripts/native-notices.mjs --write`, and commit the generated files. `--check` reproduces the inventory from locked sources and runs in CI; ordinary frontend builds verify the committed snapshot without Cargo or network access. License notices do not replace source-availability obligations when distributing binaries.

#### V8 数学代码的源码与修改 | Source and Modification of V8 Math Code

当前锁定的 [V8 源码](https://github.com/denoland/v8/blob/297f7771e10071f09a77a53b3d1955957e4ceca5/src/base/ieee754.cc)通过 [LLVM libc](https://chromium.googlesource.com/external/github.com/llvm/llvm-project/libc/+/631cc29c6dde5bafcf4b22674af6ecad67147977/shared/math.h) 实现正弦、余弦等函数。离线声明包含 [LLVM 许可证及例外条款](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt)。已发布的 v1.9.1 使用 [glibc 数学代码](https://github.com/denoland/v8/tree/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc)，遵循 [GNU 宽通用公共许可证（LGPL）2.1 或更高版本](https://github.com/denoland/v8/blob/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc/LICENSE)。

The [pinned V8 source](https://github.com/denoland/v8/blob/297f7771e10071f09a77a53b3d1955957e4ceca5/src/base/ieee754.cc) calls [LLVM libc](https://chromium.googlesource.com/external/github.com/llvm/llvm-project/libc/+/631cc29c6dde5bafcf4b22674af6ecad67147977/shared/math.h) for functions including sine and cosine. The offline notices include the [LLVM license and exceptions](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt). The published v1.9.1 CLI uses [glibc math code](https://github.com/denoland/v8/tree/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc) under the [GNU Lesser General Public License (LGPL), version 2.1 or later](https://github.com/denoland/v8/blob/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc/LICENSE).

上文的[修改与重新链接步骤](#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli)说明如何将自己的数学实现编译进 CLI。该步骤通过环境变量选择自建库；应用的依赖锁文件仍描述原有 Rust 包。许可生成器检查清单和锁文件，不能识别自建静态库的内容。若再分发修改后的程序，应记录源码修改，更新相应来源与声明，并提供适用许可证要求的修改版源码及重新构建材料。修改 Cargo 清单、锁文件或声明来源记录后，还需重新生成原生声明，前端与引擎构建才会接受新的输入指纹。

The [modification and relinking steps](#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli) explain how to incorporate your own math implementation into the CLI. They select a locally built library through environment variables, while the application lockfiles describe the original Rust packages. The notice generator checks manifests and lockfiles; it cannot identify the contents of a custom static library. When redistributing a modified program, document the changes, update the corresponding sources and notices, and provide the modified source and rebuilding materials required by the applicable licenses. Changes to Cargo manifests, lockfiles, or notice-source records also require regenerating the native notices before the frontend and engine builds accept the new input fingerprints.

#### 构建工具 | Build Tools

Vite 和 Rolldown 生成的运行时辅助代码会进入 GUI 前端，esbuild 生成的辅助代码会进入 CLI 引擎。离线许可声明包含这三个工具及 Rolldown 所附第三方代码的完整许可文本。下表说明各工具的用途。

Runtime helper code generated by Vite and Rolldown is included in the GUI frontend, and esbuild's helpers are included in the CLI engine. The offline notices retain the full license texts for all three tools and Rolldown's included third-party code. The table below describes each tool's role.

| 组件 / Component                                          | 许可证 / License  | 用途 / Usage                                                                                                                  |
| --------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [ass-compiler](https://github.com/weizhenye/ass-compiler) | MIT               | 仅用于类型和测试对照。应用使用内部 ASS 字体收集器 / Types and test comparisons only. The app uses its own ASS font collector. |
| [Tailwind CSS](https://tailwindcss.com/)                  | MIT               | CSS 工具框架 / CSS utility framework                                                                                          |
| [TypeScript](https://www.typescriptlang.org/)             | Apache-2.0        | TypeScript 7 发布检查 + TypeScript 6 API 兼容层 / TS7 release gate + TS6 API compatibility layer                              |
| [Vite](https://vite.dev/)                                 | MIT               | 构建工具 / Build tool                                                                                                         |
| [Rolldown](https://rolldown.rs/)                          | MIT               | 前端打包与运行时辅助代码 / Frontend bundling and runtime helpers                                                              |
| [Tauri CLI](https://tauri.app/)                           | MIT OR Apache-2.0 | Tauri 构建入口 / Tauri build entry point                                                                                      |
| [ESLint](https://eslint.org/)                             | MIT               | 代码检查 / Linting                                                                                                            |
| [Stylelint](https://stylelint.io/)                        | MIT               | CSS 代码检查 / CSS linting                                                                                                    |
| [Prettier](https://prettier.io/)                          | MIT               | 代码格式化 / Code formatter                                                                                                   |
| [Vitest](https://vitest.dev/)                             | MIT               | 单元测试 / Unit testing                                                                                                       |
| [js-base64](https://github.com/dankogai/js-base64)        | BSD-3-Clause      | 测试侧 base64 wire-format 编码 / Test-side base64 wire-format encoding                                                        |
| [esbuild](https://esbuild.github.io/)                     | MIT               | 为 CLI 嵌入打包 engine.js / Bundles engine.js for CLI embedding                                                               |
| [GitHub Actions](https://github.com/actions)              | MIT               | CI 检出、Node 配置、缓存和依赖审查 / CI checkout, Node setup, caching, and dependency review                                  |
