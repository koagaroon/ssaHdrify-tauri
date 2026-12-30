# SSA HDRify

**简体中文** · [English](README-EN.md)

[![License: GPL v3](https://img.shields.io/badge/License-GPL%20v3-blue.svg)](LICENSE) [![GitHub release](https://img.shields.io/github/v/release/koagaroon/ssaHdrify-tauri)](https://github.com/koagaroon/ssaHdrify-tauri/releases) ![Platform](https://img.shields.io/badge/release%20platform-Windows-blue)

**SSA HDRify 能让字幕颜色更适合高动态范围（HDR）视频播放。** 除了转换 SSA/ASS 字幕颜色，还可以调整时间轴、嵌入字体、批量重命名和编辑样式。处理字幕时不会改动视频。

项目基于 **Tauri、React、TypeScript 和 Rust**，提供共享字幕处理引擎的桌面应用和命令行工具。Windows 发布版为免安装的便携式可执行文件。桌面界面支持中英文，提供冷灰、暖灰两种色调，均可搭配浅色、深色或跟随系统模式。

本项目是 Python 原版 [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify) 的 Tauri 重写版。项目来源和许可关系见[来源与衍生作品](#来源与衍生作品)。

[下载](https://github.com/koagaroon/ssaHdrify-tauri/releases/latest) · [桌面使用](#使用方法) · [样式编辑](#样式编辑) · [命令行示例](#快速示例) · [架构](#架构)

<a name="screenshots"></a><a name="界面预览--screenshots"></a>

### 界面预览

以下是 **v1.11.1** 的 HDR 转换和样式编辑界面。点击图片可查看大图。

|                                                                                      中文 · 浅色主题                                                                                      |                                                                                     英文 · 深色主题                                                                                     |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
|         [<img src="docs/screenshots/hdr-convert-light-zh.jpg" alt="HDR 转换，已选择 203 尼特参考白预设（中文浅色主题）" width="450"/>](docs/screenshots/hdr-convert-light-zh.jpg)         |         [<img src="docs/screenshots/hdr-convert-dark-en.jpg" alt="HDR 转换，已选择 203 尼特参考白预设（英文深色主题）" width="450"/>](docs/screenshots/hdr-convert-dark-en.jpg)         |
| [<img src="docs/screenshots/style-edit-light-zh.jpg" alt="样式编辑，预览四集字幕中 English 样式的字体和字号变化（中文浅色主题）" width="450"/>](docs/screenshots/style-edit-light-zh.jpg) | [<img src="docs/screenshots/style-edit-dark-en.jpg" alt="样式编辑，预览四集字幕中 English 样式的字体和字号变化（英文深色主题）" width="450"/>](docs/screenshots/style-edit-dark-en.jpg) |

<details>
<summary>查看时间轴偏移、字体嵌入和批量重命名截图</summary>

|                                                                                  中文 · 浅色主题                                                                                   |                                                                                 英文 · 深色主题                                                                                  |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| [<img src="docs/screenshots/timing-shift-light-zh.jpg" alt="时间轴偏移，预览片头和对白分别调整后的时间（中文浅色主题）" width="450"/>](docs/screenshots/timing-shift-light-zh.jpg) | [<img src="docs/screenshots/timing-shift-dark-en.jpg" alt="时间轴偏移，预览片头和对白分别调整后的时间（英文深色主题）" width="450"/>](docs/screenshots/timing-shift-dark-en.jpg) |
|   [<img src="docs/screenshots/font-embed-light-zh.jpg" alt="字体嵌入，在四个字幕文件中找到三种系统字体（中文浅色主题）" width="450"/>](docs/screenshots/font-embed-light-zh.jpg)   |   [<img src="docs/screenshots/font-embed-dark-en.jpg" alt="字体嵌入，在四个字幕文件中找到三种系统字体（英文深色主题）" width="450"/>](docs/screenshots/font-embed-dark-en.jpg)   |
|  [<img src="docs/screenshots/batch-rename-light-zh.jpg" alt="批量重命名，为每集视频匹配中英文两份字幕（中文浅色主题）" width="450"/>](docs/screenshots/batch-rename-light-zh.jpg)  |  [<img src="docs/screenshots/batch-rename-dark-en.jpg" alt="批量重命名，为每集视频匹配中英文两份字幕（英文深色主题）" width="450"/>](docs/screenshots/batch-rename-dark-en.jpg)  |

</details>

---

<a name="contents"></a><a name="目录--contents"></a>

## 目录

- [下载](#下载)
- [功能](#功能)
- [支持格式](#支持格式)
- [使用方法](#使用方法)
  - [外观与快捷键](#外观与快捷键) · [样式编辑](#样式编辑)
- [CLI 使用](#cli-使用)
- [背景](#背景)
- [HDR 转换原理](#hdr-转换原理)
- [从源码构建](#从源码构建)
- [架构](#架构)
- [致谢](#致谢)
- [许可证](#许可证)

---

<a name="download"></a><a name="下载--download"></a>

## 下载

从 [Releases](https://github.com/koagaroon/ssaHdrify-tauri/releases) 下载 Windows 便携版可执行文件，无需安装。日常使用建议选择最新稳定版。

> [!NOTE]
> 同一页面还提供预览版，供试用尚未进入稳定版的修复和改进。

文件名中的 `*` 代表版本号。按用途选择下载文件。

- **桌面版** `ssahdrify_v*_x64.exe`，双击打开，适合日常使用。
- **命令行版** `ssahdrify-cli_v*_x64.exe`，适合批处理和脚本。首次使用请看[命令行示例](#快速示例)。

Windows 发布版面向 **Windows 10/11 x64（64 位 Intel/AMD）**。Windows 7/8/8.1 和 32 位 Windows 不受支持。目前尚未验证最旧可兼容的 Windows 10 具体版本。

**图形界面需要已安装且保持更新的 Microsoft Edge WebView2 Runtime（运行时）**。Windows 11 和大多数 Windows 10 设备通常已安装。如果缺失，请从 [Microsoft 官方页面](https://developer.microsoft.com/microsoft-edge/webview2/) 安装 Evergreen Runtime。便携版不会自动安装它。**命令行版内嵌 JavaScript 引擎，不需要 WebView2**。使用这两个可执行文件均无需另行安装 Node.js、npm、Rust 或 Deno。

项目仅支持 Windows 10/11 x64，包括源码构建和发布版。不再维护 Linux 或 macOS 兼容性。

---

<a name="features"></a><a name="功能--features"></a>

## 功能

| 标签页                            | 功能                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **[HDR 色彩转换](#hdr-色彩转换)** | 将字幕颜色转换为适合 BT.2100 PQ 或 HLG 播放的 HDR 色彩值。                                                                   |
| **[时间轴偏移](#时间轴偏移)**     | 批量调整字幕时间戳。可统一偏移或仅偏移指定时间后的字幕，也可导入 `.json` 或 `.csv` 分段时间轴映射表并实时预览。              |
| **[字体嵌入](#字体嵌入)**         | 自动检测字幕引用的字体，在本地字体来源或系统字体库中匹配，将所需的字体子集嵌入 ASS 文件。                                    |
| **[批量重命名](#批量重命名)**     | 自动匹配视频和字幕，按视频文件名重命名字幕。可手动调整配对，也可为同一视频保留多种语言的外挂字幕。                           |
| **[样式编辑](#样式编辑)**         | 批量修改 ASS/SSA 字体和字号。桌面端可直接编辑已有 ASS 样式，跨文件修改同名样式的指定属性，也可分组应用预设，统一预览并写入。 |

> [!TIP]
> **完整支持非 ASCII 路径** — 包含中文、日文或其他非 ASCII 字符的文件路径都可以正常处理。Tauri 和 Rust 底层使用 Unicode API，不受传统 ANSI 编码限制。

---

<a name="supported-formats"></a><a name="支持格式--supported-formats"></a>

## 支持格式

不同功能的格式支持范围并不完全相同。下表描述的是当前实际行为。`HDR 色彩转换` 会先将 `.srt`、`.sub`、`.vtt` 转换为 ASS 再进行处理。

| 功能             | `.ass` / `.ssa`    | `.srt`             | `.sub`             | `.vtt`                                 | `.sup`                           |
| ---------------- | ------------------ | ------------------ | ------------------ | -------------------------------------- | -------------------------------- |
| HDR 色彩转换     | 原生处理           | 转换为 ASS         | 转换为 ASS         | 基本文本 cue 转换为 ASS                | 不支持                           |
| 时间轴偏移       | 保持格式           | 保持格式           | 保持格式           | 重建基础 cue，部分 WebVTT 元数据会丢失 | 不支持                           |
| 字体嵌入         | 支持               | 不支持             | 不支持             | 不支持                                 | 不支持                           |
| 样式编辑         | 支持               | 不支持             | 不支持             | 不支持                                 | 不支持                           |
| `diagnose-fonts` | 支持               | 不支持             | 不支持             | 不支持                                 | 不支持                           |
| 批量重命名       | 配对、复制或重命名 | 配对、复制或重命名 | 配对、复制或重命名 | 配对、复制或重命名                     | 仅配对、复制或重命名，不解析内容 |
| `chain`          | 取决于步骤         | 取决于步骤         | 取决于步骤         | 仅当所选步骤本身支持 `.vtt` 时可用     | 不支持                           |

> [!NOTE]
> 这里的 `.sub` 指 MicroDVD 文本字幕。Blu-ray PGS `.sup` 和 VobSub `.sub/.idx` 属于图像字幕，不适用于 HDR 文本颜色转换、时间轴偏移、ASS 字体嵌入或 `diagnose-fonts`。`.sup` 只会在「批量重命名」中作为外挂字幕文件进行配对、复制或重命名，不会解析其中的内容。如需把图像字幕变成文本字幕，请先使用专门的字幕转换/OCR 工具。

ASS/SSA 的时间轴处理遵循 `[Events]` 中的 `Format:` 字段声明，支持字段重排及带正负号的 Layer。当前支持范围要求 `Text` 位于最后，且 Start/End 字段完整、无歧义。超出此范围的声明会明确报错。为获得跨播放器兼容性，建议使用标准 ASS 字段顺序。

---

<a name="usage"></a><a name="使用方法--usage"></a>

## 使用方法

<a name="appearance-and-keyboard-shortcuts"></a>

### 外观与快捷键

点击右上角的「外观」，可分别设置色调和明暗模式。色调有冷灰（默认）和暖灰两种，明暗模式可选浅色、深色或跟随系统。升级后会保留原有的明暗模式。「界面缩放」可将整个界面调整到 90% 至 150%，每次调整 10 个百分点，点击百分比即可恢复为默认的 100%。缩放后若窗口较窄，可横向滚动查看较宽的表格。色调、明暗模式和缩放比例都会保存在本机。标题栏的最小化、最大化或还原、关闭按钮也已加大。

「外观」列出了选择文件、切换标签页和调整缩放的快捷键。也可按 `Ctrl+=` 放大界面。要用快捷键选择文件或切换标签页，请先关闭弹窗，将焦点移出输入框或下拉框。处理文件时这两组快捷键不可用。

| 快捷键                         | 操作                                           |
| ------------------------------ | ---------------------------------------------- |
| `Ctrl+O`                       | 在当前标签页选择文件                           |
| `Ctrl+1` – `Ctrl+5`            | 按顺序切换标签页，从「HDR 转换」到「样式编辑」 |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | 放大、缩小或恢复到 100%                        |
| `Ctrl+Enter`                   | 在「样式编辑」中应用当前修改，暂存于内存       |
| `Ctrl+Z`                       | 焦点不在文本框内时，撤销上一次应用的样式修改   |

把鼠标移到预设等单选下拉框上，直接滚动滚轮即可切换选项，无需先点击。滚轮会跳过不可选的选项，到达首尾后继续滚动也不会带动页面。要滚动页面，请把鼠标移到框外。输入文字时，仅将鼠标移过下拉框不会打断输入。

<a name="subtitle-encoding-and-file-changes"></a><a name="字幕编码与写入确认--subtitle-encoding-and-file-changes"></a>

### 字幕编码与写入确认

HDR 转换、时间轴偏移、字体嵌入和样式编辑默认逐个文件自动检测编码。短字幕的同一组字节可能对应不同文字，例如简体中文的 GBK 字节也可能是有效的 UTF-8。处理前可打开「预览文字」，逐个检查文件。若出现乱码，请选择正确的「输入编码」再检查预览。手动选择会应用于当前页的整批字幕，编码不同的文件请分批处理。

自动检测时，如果只有 1 至 24 个非 ASCII 字节可供判断，程序会提示检查文字。自动检测无法识别所有误判。遇到不符合所选编码的字节或与文件字节顺序标记（BOM）冲突时，不会写入该文件。覆盖文件和原地重命名对话框默认选中「取消」，按 Esc 可取消操作。

<a name="hdr-color-conversion"></a><a name="hdr-色彩转换--hdr-color-conversion"></a>

### HDR 色彩转换

1. 选择 EOTF 曲线（PQ 或 HLG）。
2. 设置字幕目标亮度，默认 203 尼特。
3. 选择一个或多个字幕文件。
4. 点击「转换」。
5. 默认输出扩展名为 `.hdr.ass`，可自行修改。

> **参数说明**
>
> | 参数      | 默认值   | 说明                                                             |
> | --------- | -------- | ---------------------------------------------------------------- |
> | EOTF 曲线 | PQ       | PQ（ST 2084）用于 HDR10 或杜比视界，HLG 用于广播 HDR。           |
> | 目标亮度  | 203 尼特 | SDR 字幕峰值亮度（BT.2408 参考值）。字幕太亮就调低，太暗就调高。 |

HLG 使用 1,000 尼特的参考峰值，目标亮度范围为 1–1,000 尼特。更高的值会让浅灰色变成同一种白色。PQ 的范围为 1–10,000 尼特，两者默认均为 203 尼特。

转换 WebVTT 字幕时会保留嵌套和带类别的粗体、斜体及下划线，例如 `<b.red>` 仍会产生粗体。不会将 CSS 类名转换为颜色。

<a name="timing-shift"></a><a name="时间轴偏移--timing-shift"></a>

### 时间轴偏移

1. 选择一个或多个字幕文件。
2. 选择「单一偏移」，输入偏移量并选择「提前」或「延后」，也可以只调整指定时间点之后的字幕。若要分段调整，请切换至「时间轴映射表（.json / .csv）」并导入规则文件。
3. 实时预览已解析的规则与偏移后的时间轴。
4. 导出字幕。

<a name="font-embedding"></a><a name="字体嵌入--font-embedding"></a>

### 字体嵌入

每次启动后，首次打开「字体嵌入」时会检查已记录的字体文件夹是否有变化。如果索引不兼容或已记录的文件夹有变化，可在此点击「查看缓存」，也可以先继续使用其他功能。重新扫描或清除成功后，对话框会自动关闭，结果会显示在本页。

1. 点击「选择字幕文件（可多选）」，选择一个或多个 ASS/SSA 字幕文件。
2. 工具会自动检测字幕引用的字体，依次检查已添加的字体来源、字体缓存和系统字体库。
3. 在主面板中查看本地字体覆盖情况（覆盖 N / M）和未匹配的字体。每个字体都会标注来源（本地、缓存或系统）和状态（已找到或缺失）。
4. 默认保存到源字幕旁，也可以指定文件夹。后者会将所有输出保存在同一文件夹中，自动跳过重复的输出名。
5. 点击「嵌入已选字体」，将字体子集写入 `.embedded.ass` 输出文件。

字体匹配保留 ASS 的数字字重，例如 `\b600`（半粗）和 `\b900`（特黑）。Windows 已安装字体通过 DirectWrite 匹配。缺少精确字重时，匹配结果可能是相近字重。嵌入前会检查字体文件大小和修改时间，如果文件已变化，请重新扫描字体来源并重新分析字幕。

字幕引用的字体无需安装到系统。打开「字体来源」，选择「添加文件夹」只扫描所选文件夹这一层，选择「添加字体库」则同时扫描所有子文件夹。

支持大型字体文件夹和多层字体库。发现文件与解析字体时都会显示进度，也可以随时取消。扫描包含约 5000 个字体文件或内容总量 5 GiB 以上的来源前，程序会先弹出确认对话框。[扫描和缓存写入都有安全上限](#限制)。超大、扫描中变化、无法完整读取或被取消的来源可能提前停止，或仅用于本次会话而不写入持久化缓存，并会在界面/日志中提示。递归扫描不会跟随符号链接、junction（目录联接）或其他 reparse point（重解析点）。

> **字体名称匹配**
>
> 工具会读取字体文件的 OpenType `name` 表，并索引受支持的本地化字体族名称、排印字体族名称（typographic family）、完整字体名称（full-face）和 PostScript 名称变体（英文、中文等），同时内置了针对异常字体的安全上限。ASS 脚本无论引用哪个受支持名称，都能匹配到同一个字体文件。`@字体族名` 这类竖排前缀也会按同一字体处理。
>
> 对 `.ttc` / `.otc` 字体集合，工具会按匹配到的 face index 提取对应的 face，并嵌入为单 face 子集。ASS `[Fonts]` 里的 `fontname:` 是生成的嵌入项标签，例如 `dream_han_serif_sc_w22.ttf`，不代表源文件必须是 `.ttf`。实际匹配依赖子集字体内部保留的 `name` 表。

嵌入时，SSA HDRify 使用 Skera 保留字体的多语言名称和可变字重对应的字符宽度，并在子集化后重建传统 Windows 符号字体的字符映射。对于带有可缩放轮廓的字体，工具会省略冗余的单色点阵数据。若字体只有这类点阵、没有可缩放轮廓，工具会跳过该字体并报告原因。

<a name="style-edit"></a><a name="样式编辑--style-edit"></a>

### 样式编辑

在「样式编辑」中选择一个或多个字幕文件。「应用修改」会先把改动放进预览，确认无误后点击「写入」才会保存。写入前可以「撤销」。

<a name="edit-an-existing-ass-style"></a>

#### 直接编辑已有 ASS 样式

比如只想把整季字幕的描边颜色调深，无需先建预设。

1. 在预览中点击某一集的样式名，或在「按样式名选择」中点击「编辑样式」。有多个同名样式时，可在「样式来源」中选择文件和行号。窗口会显示这一行已有的属性，包括刚才已应用但尚未写入的修改。
2. 点击「描边颜色」旁的色块选色，或直接输入 `&HAABBGGRR` 格式的颜色值。选色时会保留来源行的透明度。如需切换来源，先点击「重置参数」。
3. 默认只改来源行。勾选「同时修改所有已加载文件中的同名 ASS 样式」后，点击「应用修改」。只有改动过的属性会同步，颜色包含透明度，各集原有的字体、字号等其他设置保持不变。若有文件缺少要改的属性，本次修改不会应用到任何文件。

<a name="quick-edit-and-advanced-ass"></a>

#### 快捷编辑与 ASS 高级编辑

- **快捷编辑**（ASS、SSA）可单独修改字体族或字号，也可同时修改。更换字体族时可限定原字体。
- **ASS 高级编辑**（桌面端）支持粘贴一行标准 ASS `Style:` 定义，也可以点击「填入示例」，再逐项修改下方的属性。

```text
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1
```

<a name="apply-different-presets-to-dialogue-and-signs-across-a-season"></a>

#### 为整季字幕的正文和标牌分别应用预设

以双语字幕为例，在中文正文样式旁点击「只选」，应用中文预设。再对英文正文样式做同样的操作，最后统一「写入」。只选这两种样式，就不会改动片头和片尾样式。

1. 在「ASS 高级编辑」中载入样式行。点击「取消全选属性」，勾选「描边宽度」并填入 `2.5`。如需应用全部 22 项属性，点击「整套外观」。
2. 如需下次复用，点击「另存预设」。默认名称来自粘贴行中的样式名，可改为「正文描边」。
3. 在「按样式名选择」中找到正文样式（例如 `Default`），点击名称旁的「只选」，即可选中所有已加载文件中名称完全相同的样式行。每个样式名只列一次，并显示文件数和行数。也可勾选多个名称，或在预览中逐行调整。
4. 点击「应用修改」（`Ctrl+Enter`）。程序会暂存这组修改并清空勾选，方便选择下一组。再选中标牌样式（例如 `Signs`），载入另一套预设并再次应用。同一行的同一属性以最后一次修改为准，其他已应用的属性会保留。
5. 在合并预览中展开各行，逐项核对修改前后的值。点击「撤销」可逐次撤回最近 20 次应用的修改，焦点不在文本框内时也可按 `Ctrl+Z`。
6. 点击「写入」，一次保存所有已应用的修改。滚动页面时，写入按钮始终显示在底部。

至少应用一项修改后，若还有新勾选的修改，请先应用或清除勾选，再点击「写入」。有待写入的修改时，不能更换文件或输入编码。如需重新开始，请选择「放弃全部修改」并确认。这将清空待写入的修改和撤销记录。

<a name="save-copies-or-replace-originals"></a>

#### 另存副本或覆盖源文件

「写入」默认在源文件旁新建 `.styled.ass` 或 `.styled.ssa` 文件，已有输出不会被覆盖。命令行 `style-edit` 仍单独输出文件。

> [!WARNING]
> 只有桌面端可以选择「覆盖源文件」。**备份默认关闭**，覆盖后无法撤销，已有的 `.bak` 文件不会被改动。写入前请核对文件列表和备份选项，再确认覆盖。
>
> 写入开始后，中途取消不会撤销已写入的修改。请逐个查看处理结果。成功覆盖的文件会从列表移除，未完成的修改仍会保留。
>
> 如需备份，选择「覆盖源文件」后勾选「保留备份（.bak）」。程序会记住备份选项，每批仍需确认覆盖。开启后，程序会先在源文件旁保存原件，例如 `episode.ass.bak`。写入前若发现同名备份，整批都不会写入。请先将已有备份移到安全位置，或改为另存副本。
>
> 若创建备份时出错，备份可能不完整，请先检查。恢复时，先将修改后的 `episode.ass` 移到别处，再把原目录中的 `episode.ass.bak` 改名为 `episode.ass`。

默认保留原编码、字节顺序标记和换行符。若原编码无法保留某个字符，请选择 UTF-8（无 BOM）。预览后源文件有变化时需重新预览。

<a name="preset-storage-and-style-format"></a>

#### 预设保存与样式格式

本机最多可保存 100 个预设。每个预设包含完整样式行和勾选的属性，不保存字幕路径或行选择。可以更新、重命名、复制或删除预设。复制时使用已保存的版本。旧版 SSA 的 `[V4 Styles]` 请使用快捷编辑。命令行 `style-edit` 仍提供字体族和字号编辑。

粘贴的样式行须按[标准 ASS 顺序](https://github.com/libass/libass/wiki/ASS-File-Format-Guide#style-sections)包含 23 个字段，包括样式名。颜色格式为 `&HAABBGGRR`，开关使用 `-1`（开）或 `0`（关）。所有字段都需通过校验。目标文件按自身 `Format:` 列名匹配，缺少勾选的列时会阻止写入。原样式名、对白、注释和行内覆盖标签（如 `\fn`、`\fs`）保持不变。

> [!NOTE]
> 样式编辑同时提供桌面端预览和独立 CLI 子命令 `.\ssahdrify-cli.exe style-edit`（不属于 `chain`）。每个源文件上限为 50 MiB。桌面端单次选择上限为 500 个文件、200 MiB 源文件字节、内存中保留的 200 MiB 解码文本和 2,000 个 Style 行，超过任一上限时会拒绝整个选择，以保证写入前的预览完整。

<a name="batch-rename"></a><a name="批量重命名--batch-rename"></a>

### 批量重命名

1. 拖入包含视频和字幕的文件夹，或点击「选择文件」手动选择。程序会按文件格式自动归类。
2. 应用按常见字幕命名方式提取剧集号，并预填配对表。
3. 如有错配或漏配，可在对应行的下拉框中手动选择字幕。选中后该行会自动加入重命名队列。
4. 要为同一视频保留多个语言的字幕，请启用「保留每个视频的多个字幕」。带语言标签的字幕会写成 `Video.sc.ass`、`Video.tc.ass` 这类文件名。
5. 选择就地重命名、复制到视频所在目录或复制到自定义目录。
6. 点击「运行」。如果目标路径已有同名文件，程序会先弹出覆盖确认对话框。

> **配对算法**
>
> 清理括号内容 → 按优先级尝试剧集号正则（`S\d+E\d+`、`][NN][`、`- NN`、`第N话`、`EP\d+`）→ 分季并行扫描 → `(season, episode)` 配对键 → 最后由手动选择兜底。规则已在多组真实字幕组命名样本上验证过，包括中日双语标题、外挂多语字幕、季后缀变体等。

---

<a name="cli-usage"></a><a name="cli-使用--cli-usage"></a>

## CLI 使用

`ssahdrify-cli` 与 GUI 从同一份源代码构建，并支持 HDR 转换（`hdr`）、时间轴偏移（`shift`）、字体嵌入（`embed`）、批量重命名（`rename`）与样式编辑（`style-edit`）。CLI 另外提供 `chain`（一次调用串联多个流式转换步骤，只有最后一步写入文件）、`refresh-fonts`（构建或刷新 CLI 字体缓存）和 `diagnose-fonts`（只诊断字体解析，不写字幕）等子命令。

<a name="quick-examples"></a><a name="快速示例--quick-examples"></a>

### 快速示例

在 Windows 上首次使用命令行版时，按以下步骤操作。

1. 下载 `ssahdrify-cli_v*_x64.exe`，将它重命名为 `ssahdrify-cli.exe`。如果文件资源管理器隐藏了扩展名，只需输入 `ssahdrify-cli`。
2. 在该文件所在的文件夹中打开 PowerShell。命令开头的 `.\` 表示运行当前文件夹中的程序。
3. 运行以下命令。看到帮助信息后，就可以选择下面的示例了。

```text
.\ssahdrify-cli.exe --help
```

也可以保留下载时的文件名，把示例中的 `ssahdrify-cli.exe` 换成实际文件名。将 `input.ass`、`input.srt` 和 `timing-map.json` 换成自己的文件名或路径。路径含空格时请加双引号。把 `<font-folder>` 等占位符连同尖括号一起替换成实际路径，保留外面的双引号。

**每次只复制需要的命令。** 分行显示的命令请连同每行末尾的反引号一起复制。省略 `--lang` 时，程序会根据系统区域设置自动选择输出语言。也可以在子命令前加 `--lang zh` 或 `--lang en`。

#### HDR 转换与时间轴

**按 PQ 曲线转换 ASS 字幕的颜色**

```text
.\ssahdrify-cli.exe hdr --eotf pq input.ass
```

**将所有字幕延后 500 毫秒**

```text
.\ssahdrify-cli.exe shift --offset +500ms input.ass
```

**按 GBK 编码读取 SRT 字幕，整体延后 500 毫秒**

```text
.\ssahdrify-cli.exe --input-encoding GBK shift --offset +500ms input.srt
```

**按时间映射文件分段调整字幕**

```text
.\ssahdrify-cli.exe shift --map timing-map.json input.srt
```

**一次完成 HDR 转换和 500 毫秒延时，只写入最终结果**

```text
.\ssahdrify-cli.exe chain hdr --eotf pq + shift --offset +500ms input.ass
```

#### 字体与样式

**只检查能否找到字体，不写入字幕**

```text
.\ssahdrify-cli.exe diagnose-fonts --font-dir "<font-folder>" input.ass
```

**在指定文件夹中查找字体并嵌入字幕**

```text
.\ssahdrify-cli.exe embed --font-dir "<font-folder>" input.ass
```

**搜索整个字体库，包括子文件夹，再嵌入字体**

```text
.\ssahdrify-cli.exe embed --recursive-font-dir "<font-library-root>" input.ass
```

**扫描字体库，将字体信息保存到本地缓存**

请把 `<font-library-root>` 换成实际的字体库目录。目录或其子目录中至少要有一个可读取的字体文件。

```text
.\ssahdrify-cli.exe refresh-fonts --recursive-font-dir "<font-library-root>"
```

**使用已有缓存嵌入字体**

```text
.\ssahdrify-cli.exe embed input.ass
```

下面两个样式编辑示例任选其一。只有样式发生变化时，`style-edit` 才会在原目录中生成 `.styled.ass` 或 `.styled.ssa` 副本。已有同名副本时会报错，请先移走副本再试。

**修改样式中的字体和字号**

```text
.\ssahdrify-cli.exe style-edit --font-family "LXGW WenKai" --font-size 56 input.ass
```

**将字体改为 Arial，另存为不带 BOM 的 UTF-8 文件**

```text
.\ssahdrify-cli.exe style-edit --font-family "Arial" --output-encoding utf-8 input.ass
```

#### 批量匹配与复制

**预览同一视频的多份外挂字幕文件，保留语言后缀，不写入文件**

```text
.\ssahdrify-cli.exe rename "<series-folder>" --langs all --dry-run
```

**将字幕复制到匹配的视频旁，使用视频的文件名**

```text
.\ssahdrify-cli.exe rename "<series-folder>"
```

**将匹配的字幕复制到指定目录**

```text
.\ssahdrify-cli.exe rename --mode copy-to-chosen `
  --output-dir "<output-folder>" "<series-folder>"
```

`rename --mode` 控制文件操作。默认的 `copy-to-video` 会把字幕复制到匹配视频所在的目录。`rename` 会在字幕原目录中直接重命名源文件。`copy-to-chosen` 会把字幕复制到 `--output-dir` 指定的目录。`copy-to-chosen` 必须同时传入 `--output-dir`，另外两种模式则不接受该参数。

仅包含时间轴偏移的 `chain` 默认保留输入扩展名。包含 HDR 或字体嵌入步骤时默认输出 `.ass`。若显式指定输出模板，则仍按模板生成文件名。

GUI 会保护已加载的字幕源文件，CLI 会保护本批次所选的输入文件。常规的覆盖确认或 `--overwrite` 不允许用另一个输出替换这些源文件。在 GUI 中，覆盖确认仅涵盖预检查中列出的目标（包括无法确认是否存在的目标）。其他路径仍使用独占创建或重命名检查。桌面端[样式编辑](#样式编辑)中的「覆盖源文件」需要单独确认。

`rename --langs auto` 保持和 GUI 一致的默认行为，每个视频只选一个字幕，输出文件名与视频主名（stem）完全一致（如 `Video.ass`）。`rename --langs all` 或显式列表（如 `--langs sc,jp`）可以为同一个视频规划多个字幕，并写成带语言后缀的文件名（如 `Video.sc.ass`、`Video.jp.srt`）。没有语言标记的字幕仍使用与视频同名的文件名（如 `Video.ass`）。如果多行会写入同一个目标路径，CLI 会在写入前拦截这些存在冲突的行。

`shift --map <FILE>` 使用一个只读时间轴映射文件，不运行 Sushi、alass、FFmpeg 或任何音频自动同步工具。JSON 格式可以写成 `{"rules":[{"start":"00:00:00.000","end":"00:05:00.000","offset":"+1s","label":"opening"},{"startMs":5000,"offsetMs":-500}]}`。也可以使用简单的 CSV 行 `start,end,offset,label,enabled`，例如 `00:00:00.000,00:05:00.000,+1s,opening,true`。每段规则包含起点 `start`，不包含终点 `end`。规则出现重叠时，按文件顺序以最先匹配的为准。映射文件会在批处理开始前先解析和校验，失败时不会写任何字幕。

`style-edit --output-encoding original` 保留源文件编码（默认），`--output-encoding utf-8` 输出无 BOM 的 UTF-8。`--dry-run` 也会检查字符能否完整保留。

<a name="all-subcommands"></a><a name="全部子命令--all-subcommands"></a>

### 全部子命令

在子命令后加 `--help` 即可查看参数说明。下面的命令只显示帮助。

<details>
<summary>展开查看 9 个子命令的帮助示例</summary>

**HDR 转换**

```text
.\ssahdrify-cli.exe hdr --help
```

**时间轴偏移**

```text
.\ssahdrify-cli.exe shift --help
```

**字体嵌入**

```text
.\ssahdrify-cli.exe embed --help
```

**批量重命名**

```text
.\ssahdrify-cli.exe rename --help
```

**样式编辑**

```text
.\ssahdrify-cli.exe style-edit --help
```

**字体诊断**

```text
.\ssahdrify-cli.exe diagnose-fonts --help
```

**刷新字体缓存**

```text
.\ssahdrify-cli.exe refresh-fonts --help
```

**串联多个操作**

```text
.\ssahdrify-cli.exe chain --help
```

**查看许可证**

```text
.\ssahdrify-cli.exe licenses --help
```

</details>

<a name="global-options"></a><a name="全局选项--global-options"></a>

### 全局选项

| 选项                       | 说明                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| `--lang <en\|zh>`          | 输出语言。不指定时按系统区域设置自动检测（zh\* → zh，否则 en）                                     |
| `--json`                   | 为支持的子命令输出机器可读 JSON 报告。详见下方 JSON 模式                                           |
| `--verbose`                | 显示更详细的进度                                                                                   |
| `--quiet`                  | 隐藏常规进度和逐文件文本警告。JSON 报告保留警告字段                                                |
| `--dry-run`                | 预览计划执行的操作，不写入文件                                                                     |
| `--overwrite`              | 允许覆盖已存在的输出文件                                                                           |
| `--output-dir <DIR>`       | 将输出重定向到指定目录                                                                             |
| `--input-encoding <LABEL>` | 字幕输入编码，默认 `auto`。用于 `chain` 时请放在子命令前，不影响时间映射文件                       |
| `--no-cache`               | 跳过本次运行的字体缓存。缓存文件本身保持不变                                                       |
| `--cache-file <PATH>`      | 使用指定缓存文件路径，覆盖默认路径（见下方缓存位置）                                               |
| `--fail-fast`              | 任一文件失败即停止处理后续输入。已成功写出的文件会保留，失败输入的目标位置可能残留未完整写入的文件 |

> **JSON 模式**
>
> `--json` 适用于 `hdr` / `shift` / `embed` / `rename` / `style-edit` / `chain` 和 `diagnose-fonts`。常规子命令（含 `chain` 与 `--dry-run`）会输出固定 schema 的报告，按文件列出 status (`written` / `planned` / `skipped` / `failed`)、output path、encoding、warnings 等字段。stderr 仍可输出文本形式的诊断信息。`diagnose-fonts --json` 直接输出诊断报告。`refresh-fonts` 使用 stderr 输出状态而不提供 `--json`。
>
> 启用 `--diagnose` 时，即使常规文本输出采用默认的 summary 模式，JSON 也会额外包含完整的 `diagnostics` 对象。未启用 `--diagnose` 时，常规 JSON schema 保持不变。
>
> **终端中显示文件名的注意事项**
>
> `--json` 按 RFC 8259 输出。BiDi 控制符（U+200E/U+202E 等）、零宽字符，以及 U+2028/U+2029 行分隔符在 JSON 字符串中都是合法字符，因此不会额外转义。如果用 `jq -r` 将 `.input` / `.output` 等字段还原后再插入到终端（例如 `echo`、提示符或其他 CLI 参数），恶意构造的文件名可能影响终端显示。下游脚本应在终端输出边界自行过滤（如 jq 的 `gsub` 或 shell 包装工具）。CLI 自身的常规文本输出（未启用 `--json`）已在所有打印点调用 `sanitize_for_display`，不受此问题影响。

字体诊断的 JSON 字段 `weight` 是请求的数字字重。为兼容旧脚本，`bold` 字段仍保留，字重达到 600 时为真。

<a name="diagnostics"></a><a name="诊断输出--diagnostics"></a>

### 诊断输出

`hdr` / `shift` / `embed` / `rename` / `style-edit` 支持 `--diagnose[=summary|full]`。`--diagnose` 与 `--diagnose=summary` 等价，会在命令完成后附加简要诊断。`--diagnose=full` 会列出逐文件细节，`embed` 还会列出字体解析层级（本次传入的字体来源、持久化缓存、系统字体）和缓存状态。`chain` 与 `refresh-fonts` 不支持 `--diagnose`，传入会报错而不是静默忽略。

`diagnose-fonts` 是独立的详细诊断命令，默认输出详细报告。它只读取输入，不写入字幕，也不会刷新或修改字体缓存。它接受字幕输入和字体解析选项 `--font-dir`、`--recursive-font-dir`、`--font-file`、`--no-system-fonts`、`--no-cache`、`--cache-file`、`--lang`、`--json`。需要确认字体文件是否真的能被子集化时，可显式加入 `--subset-check`。该检查只在内存中运行，不写出字幕。

`diagnose-fonts` 和带 `--diagnose` 的 `embed` 会报告整批文件的字体检查结果，分为 `complete`、`incomplete` 或 `blocked`。`complete` 表示已检查文件里的字体引用全部解析成功。`incomplete` 表示有缺失字体、警告或被跳过的可选子集化检查。`blocked` 表示文件诊断失败、字体解析错误，或 `--subset-check` 明确失败。

为避免诊断命令在异常字幕/字体组合上长时间运行，`--subset-check` 每次运行最多 128 次子集化调用，累计子集输出约 100 MiB。超出后剩余检查会标记为 skipped，并输出一次 budget exhausted 警告。

**只检查能否找到字体，不写入字幕**

```text
.\ssahdrify-cli.exe diagnose-fonts --font-dir "<font-folder>" input.ass
```

**再检查找到的字体能否提取所需字形，不写入字幕**

```text
.\ssahdrify-cli.exe diagnose-fonts --subset-check --font-dir "<font-folder>" input.ass
```

**嵌入字体并显示简要诊断**

```text
.\ssahdrify-cli.exe embed --diagnose input.ass
```

**嵌入字体并显示每个文件的详细诊断**

```text
.\ssahdrify-cli.exe embed --diagnose=full --font-dir "<font-folder>" input.ass
```

**要求所有字体都能嵌入，遇到错误时停止处理并报告原因**

```text
.\ssahdrify-cli.exe embed --font-dir "<font-folder>" `
  --on-missing fail --fail-fast --diagnose input.ass
```

`embed` 默认使用 `--on-missing warn`。能嵌入的字体会继续嵌入，缺失或子集化失败的字体会触发警告。此时输出文件可能已经写出，但摘要会明确显示 `written with warnings / incomplete`，表示仍有部分字体未成功嵌入。

<a name="font-cache"></a><a name="字体缓存--font-cache"></a>

### 字体缓存

`embed` 每次启动通常都要扫描每个 `--font-dir`（浅层）或 `--recursive-font-dir`（递归）下的字体文件，构建查找表（一般几秒到几十秒，5000+ 字体可能需要几分钟）。**持久化字体缓存**能将这一过程变为一次性操作。先运行 `refresh-fonts`，将字体元数据写入磁盘上的 SQLite 文件。之后 `embed` 会在缓存仍有效时直接复用它，跳过扫描。对按集批量处理字幕的字幕组尤其有用。

<a name="workflow"></a><a name="工作流--workflow"></a>

#### 工作流

**扫描两个指定目录中的字体，不搜索子文件夹**

```text
.\ssahdrify-cli.exe refresh-fonts --font-dir "<anime-font-folder>" `
  --font-dir "<latin-font-folder>"
```

**也可以选择一个字体库，连同子文件夹一起扫描**

```text
.\ssahdrify-cli.exe refresh-fonts --recursive-font-dir "<font-library-root>"
```

**使用缓存嵌入字体**

```text
.\ssahdrify-cli.exe embed input.ass
```

**本次同时使用缓存和项目专用字体目录**

```text
.\ssahdrify-cli.exe embed --font-dir "<project-font-folder>" input.ass
```

**本次跳过缓存，保留已保存的缓存文件**

```text
.\ssahdrify-cli.exe --no-cache embed --font-dir "<font-folder>" input.ass
```

**字体有变动时，重新扫描这两个目录以更新缓存**

```text
.\ssahdrify-cli.exe refresh-fonts --font-dir "<anime-font-folder>" `
  --font-dir "<latin-font-folder>"
```

<a name="cache-location"></a><a name="缓存位置--cache-location"></a>

#### 缓存位置

Windows 命令行版默认使用 `%APPDATA%/ssahdrify/cli_font_cache.sqlite3`。此缓存与桌面端缓存独立，避免锁竞争。

`--cache-file <PATH>` 可改用指定路径。

<a name="drift-detection"></a><a name="漂移检测--drift-detection"></a>

#### 漂移检测

`embed` 启动时会校验每个缓存来源的目录清单和候选字体文件元数据，包括递归来源的子文件夹。如果发现漂移（说明你添加 / 删除 / 替换 / 重命名了字体文件或文件夹），CLI 会在 stderr 列出发生变化的来源及其扫描范围，本次运行自动回退到无缓存模式（使用显式字体来源或系统字体），并提示你运行 `refresh-fonts` 更新。**缓存不会被静默重建**——缓存写入必须由 `refresh-fonts` 显式触发。

<a name="limitations"></a><a name="限制--limitations"></a>

#### 限制

- `--font-dir` 和 GUI 的「添加文件夹」始终只扫描一层。`--recursive-font-dir` 和「添加字体库」才会递归扫描。两种范围可以同时用于同一个根目录，并作为独立来源管理。
- 字体缓存最多记录 256 个来源。单个递归扫描还受 4096 个真实目录、64 层深度、50,000 个候选字体文件、128 GiB 候选文件总量和 200,000 个目录项等安全上限约束。
- 每个缓存来源最多写入 **32,768 个字体样式（font faces）**。若超过上限、用户取消、读取不完整或来源在扫描过程中发生变化，结果不会作为完整缓存写入。部分已成功读取的字体可能仅在当前会话可用，图形界面会明确提示。
- 单个字体文件的扫描/子集化读取上限为 **64 MiB**。超过会被拒绝并报告错误。
- 递归扫描不会跟随符号链接、Windows junction 或其他 reparse point（重解析点），从而避免越过所选字体库根目录或形成目录循环。
- GUI 和 CLI 各自使用独立缓存文件，避免 SQLite 锁竞争。同一个可执行文件同一时间只会打开一个缓存文件（默认路径或 `--cache-file` 覆盖路径）。当 `chain` 包含 `embed` 步骤时，会以只读方式读取持久化缓存（遵循 `--no-cache` 与 `--cache-file`，检测到漂移时自动回退且不修改缓存文件）。不包含 `embed` 步骤的 `chain` 会提示缓存参数不生效。
- 字体缓存格式版本 8 会记录数字字重。旧缓存缺少该信息，程序不会自动改写。请先记下字体来源。在「字体嵌入」中选择「查看缓存」→「清除缓存」，然后重新添加来源。命令行用户可先将程序报告的不兼容缓存文件移到别处，再用 `refresh-fonts` 和 `--font-dir` 或 `--recursive-font-dir` 重建。重建只影响字体索引，不会删除字体文件。

---

<a name="background"></a><a name="背景--background"></a>

## 背景

SSA/ASS 字幕自身不带色彩空间元数据，渲染器通常会按 SDR 处理，结果是字幕在 HDR 画面里显得过饱和、过亮。播放 HDR 视频时，显示设备会进入 HDR 模式，但字幕仍按 SDR 混合，色差就来自这里。

> 如果你的播放器已经能正确处理字幕亮度（例如 mpv 的 `blend-subtitles=video`，或 madVR 配合 xy-SubFilter 的字幕色彩管理），则不需要本工具。

相关讨论见 [libass/libass#297](https://github.com/libass/libass/issues/297)。

[arition/SubRenamer](https://github.com/arition/SubRenamer) 也是视频与字幕重命名工作流的一个选择（按字母顺序 + 序号配对）。本项目的批量重命名功能（Tab 4）则使用面向字幕组命名习惯的正则配对流程，代码独立实现。

---

<a name="how-hdr-conversion-works"></a><a name="hdr-转换原理--how-hdr-conversion-works"></a>

## HDR 转换原理

```
SSA/ASS 字幕颜色 (sRGB)
├─ 1. Color.js 转换为 XYZ (D65)
├─ 2. PQ：按目标亮度 / 203 缩放，再由 Color.js 转换为 rec2100pq
│     HLG：按目标亮度缩放，转换为 BT.2020 线性 RGB，再手动应用逆 OOTF + OETF
└─ 3. 限制到 0–255 并取整，写回字幕颜色值
```

<a name="accuracy-note"></a><a name="精度说明--accuracy-note"></a>

### 精度说明

颜色引擎的[回归测试](src/features/hdr-convert/color-engine.test.ts)将 PQ 和 HLG 的代表性输入与 Python `colour-science` 生成的参考值逐项比较，要求输出的 8 位 RGB 数值完全一致。HLG 路径手动实现 BT.2100 逆 OOTF + OETF，不使用 Color.js 的 `rec2100hlg` 转换。这些测试仅验证了所选输入的数值结果，并未覆盖所有可能的输入，也未验证在所有播放器中的显示效果。

由于字幕混合链路和 HDR 显示环境很复杂（HDMI 元数据协商、显示器色调映射等），实际效果主要保证「红还是红、蓝还是蓝」的基础观感，不适合严格校色场景。

---

<a name="build-from-source"></a><a name="从源码构建--build-from-source"></a>

## 从源码构建

> [!IMPORTANT]
> 源码构建、运行兼容性和发布版仅支持 Windows 10/11 x64。不再维护 Linux 或 macOS 兼容性。

<a name="prerequisites"></a><a name="前置条件--prerequisites"></a>

### 前置条件

- [Node.js](https://nodejs.org/) v26 长期支持版（LTS），最低 v26.15.1。
- npm 12.2.3，由 `packageManager` 声明，持续集成（CI）会强制检查版本。
- [Rust 工具链](https://rustup.rs/) 最低 1.101.0，与仓库锁定且经过测试的稳定工具链一致。rustup 会自动选择该版本。
- [Microsoft C++ 构建工具](https://v2.tauri.app/start/prerequisites/#windows)。安装时勾选「使用 C++ 的桌面开发」，并使用 MSVC Rust 工具链。运行图形界面还需要[下载部分](#下载)说明的 WebView2 Runtime。

Node.js、npm 和 Rust 仅用于源码构建。使用发布的可执行文件不需要安装它们。

源码构建跟踪当前活跃的 Node LTS 主版本（CI 在该版本线最新稳定版上验证），Rust 的最低版本与锁定的构建工具链保持一致，不再额外维护面向外部源码编译者的旧版本兼容矩阵。构建基线会随经过验证的维护更新推进。这不等于改变可执行文件的系统运行要求。

<a name="development"></a><a name="开发--development"></a>

### 开发

在 PowerShell 中按顺序执行以下命令。任何一步失败时，先解决问题再继续。

**下载源码**

```text
git clone https://github.com/koagaroon/ssaHdrify-tauri.git
```

**进入项目目录**

```text
cd ssaHdrify-tauri
```

**检查依赖安装脚本，检查通过后再安装**

```text
node scripts/check-npm-install.mjs
```

**按锁定的版本安装依赖**

```text
npm ci
```

**启动桌面应用的开发模式**

```text
npm run tauri dev
```

<a name="production-build"></a><a name="构建--production-build"></a>

### 构建

在项目目录中按需选择一条命令。

**只构建桌面版**

```text
npm run tauri build
```

**只构建命令行版**

```text
npm run build:cli
```

**依次构建桌面版和命令行版**

```text
npm run build:all
```

`npm run build:all` 会依次生成 GUI 和 CLI 两个原生发布版可执行文件。GUI 阶段由 Tauri 的 `beforeBuildCommand` 自动运行 TypeScript 7 类型检查和 Vite 前端构建。

在 Windows 上，便携式 exe 默认生成到 `src-tauri/target/release/`。应用本身无需安装，但图形界面仍需要上文说明的 WebView2 Runtime。`tauri.conf.json` 目前设置了 `bundle.active: false`，因此默认生成便携式二进制文件，而不是安装包。

Windows 发布构建默认生成以下文件。

```text
src-tauri/target/release/ssahdrify.exe
src-tauri/target/release/ssahdrify-cli.exe
```

设置 `CARGO_TARGET_DIR` 或显式传入 `--target` 会改变输出位置。如果 Windows 上的 Rusty V8 构建因 Cargo 缓存与构建输出位于不同盘符而报目录链接权限错误，可在当前 PowerShell 会话中将输出目录移到 Cargo 缓存所在盘，再重试构建。

```powershell
$cargoCache = if ($env:CARGO_HOME) {
  $env:CARGO_HOME
} else {
  Join-Path $env:USERPROFILE '.cargo'
}
$env:CARGO_TARGET_DIR = Join-Path $cargoCache 'ssahdrify-target'
npm run build:all
```

<a name="modify-v8-math-code-and-relink-the-cli"></a><a name="修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli"></a>

### 修改 V8 数学代码并重新链接 CLI

[v1.9.1](https://github.com/koagaroon/ssaHdrify-tauri/releases/tag/v1.9.1) 的配套源码包 `ssahdrify_v1.9.1_source.tar.gz` 解压为 `ssahdrify-v1.9.1-source/`。该版本使用 Rusty V8 150.4.0 和 glibc 数学代码。请按 [v1.9.1 的重新链接说明](https://github.com/koagaroon/ssaHdrify-tauri/blob/v1.9.1/README.md#修改-v8-数学代码并重新链接-cli--modify-v8-math-code-and-relink-the-cli) 操作。

从 [发布页面](https://github.com/koagaroon/ssaHdrify-tauri/releases) 选择对应版本，下载配套源码包，解压到 Cargo 缓存所在的盘符。以 v1.11.2 为例，源码包名为 `ssahdrify_v1.11.2_source.tar.gz`。`ssahdrify-v1.11.2-source/` 目录包含应用源码 `app/` 和 [Rusty V8 158.1.0](https://github.com/denoland/rusty_v8/tree/f7258fb721d8c52a96ea366a94f67c17c846fbfe) 源码 `rusty_v8/`，包括[固定版本的 V8](https://github.com/denoland/v8/tree/297f7771e10071f09a77a53b3d1955957e4ceca5)、`tools/win` 和其他子模块。仅下载 crates.io 的包不足以重建 V8。

在 `rusty_v8/third_party/llvm-libc/src/` 中修改数学实现，保持 V8 接口和构建特性不变。除上述 Windows 构建环境外，还需要 Python 3、`curl`、网络连接和足够的磁盘空间。构建脚本会下载所需的工具，包括 libclang。若使用自定义 LLVM，请使用 libclang 21.1 或更高版本，并将 `LIBCLANG_PATH` 指向 `libclang.dll` 所在目录。

在新的 PowerShell 7.4 或更高版本会话中，将 `<extracted-source-root>` 替换为包含这两个目录的路径。命令会创建独立的输出目录，编译修改后的 V8，再将静态库及配套绑定用于 CLI 构建。每一步失败时会停止。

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

生成的 CLI 位于独立的应用构建目录中。`RUSTY_V8_ARCHIVE` 和 `RUSTY_V8_SRC_BINDING_PATH` 分别指定同一次构建生成的静态库和绑定。已对照[固定版本的构建脚本](https://github.com/denoland/rusty_v8/blob/f7258fb721d8c52a96ea366a94f67c17c846fbfe/build.rs)核对这些设置。完整的 V8 源码重建尚未在本项目中验证。

<a name="testing"></a><a name="测试--testing"></a>

### 测试

**运行前端单元测试**

```text
npm run test:run
```

**检查 TypeScript 7 发布构建和 TypeScript 6 接口兼容性**

```text
npm run typecheck:all
```

**审计全部依赖，不排除已知漏洞**

```text
npm run audit:dependencies
```

**构建命令行版内嵌引擎及许可声明，完成后再运行 Rust 测试**

```text
npm run build:engine
```

**运行 Rust 测试**

```text
cargo test --manifest-path src-tauri/Cargo.toml
```

> `npm test` 默认进入 watch 模式（开发用）。`npm run test:run` 是单次运行。
>
> 发布构建使用原生 TypeScript 7 类型检查。ESLint 和 `typescript-eslint` 通过官方 `@typescript/typescript6` 兼容包继续使用 TypeScript 6 的程序化 API。CI 会检查两个工具链。请使用上面的 `npm run typecheck:*` 脚本。不要依赖裸 `tsc` / `npx tsc` 的解析顺序。
>
> `Dependency Watch` 是只读的每周检查。它按 Windows x64 构建图监视直接 npm 和 Cargo 依赖、关键 Windows 运行时间接 crate（`wry`、`tao`、`webview2-com`）、TypeScript 别名工具链、Node.js LTS 与锁定的 npm / Rust 构建工具、实际内置的 SQLite 源码，以及锁定到完整提交哈希的 GitHub Actions，并标注每一项是进入 `.exe` 的运行时代码、构建产物工具，还是仅限开发 / CI。发现更新或需要人工评估的新版本时，它会将工作流运行标红并写入汇总。不会创建分支或拉取请求。其余间接依赖的普通更新不在监视范围内。依赖安全漏洞由 GitHub Dependabot Alerts 单独监视。
>
> 报告另行比较当前源码与最新稳定发布标签中的依赖和构建输入，按解析后的依赖闭包区分进入 `.exe` 的运行时依赖变更、打包 / 编译工具变更与仅涉及开发 / CI 的变更。差异仅供发布决策参考，不代表已检查可执行文件内容或必须立即发布。发布标签、历史记录或网络数据无法核实时，监视结果会标为不完整。成功确认尚无稳定发布则会明确显示没有比较基线。

安装依赖前，先直接运行 `node scripts/check-npm-install.mjs`，它不依赖 `node_modules`，会拒绝未经评估的项目安装脚本、工作区和隐式原生安装入口。CI 也会在每次 `npm ci` 前执行这项检查。

`npm run audit:dependencies` 会审计完整的 npm 依赖图，包括开发、可选和对等依赖。任何级别的漏洞都会使检查失败，不接受例外。审计无法完成、报告不完整或结果与退出状态不一致时也会失败。直接运行 `npm audit` 可查看原始报告。

---

<a name="architecture"></a><a name="架构--architecture"></a>

## 架构

桌面端与命令行版共用 TypeScript 字幕处理引擎和 Rust 库。桌面端直接引入引擎模块，命令行版则通过 V8 运行打包后的引擎。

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

<a name="credits"></a><a name="致谢--credits"></a>

## 致谢

- 原项目由 [ying](https://github.com/ying)（2021 年）创建，后由 [gky99/ssaHdrify](https://github.com/gky99/ssaHdrify)（2024–2025 年）维护。
- 应用图标是为本项目制作的 H-transition 图形，源文件见 [`src-tauri/icons/source.svg`](src-tauri/icons/source.svg)。
- 部分界面图标来自 [Feather Icons](https://github.com/feathericons/feather)（MIT）。

---

<a name="license"></a><a name="许可证--license"></a>

## 许可证

Copyright (C) 2021 ying<br />
Copyright (C) 2024-2025 gky99<br />
Copyright (C) 2026 koagaroon

本项目采用 [GNU 通用公共许可证 v3.0 或更高版本](LICENSE) 授权。

<a name="origin-and-derivative-work"></a><a name="来源与衍生作品--origin-and-derivative-work"></a>

### 来源与衍生作品

本项目是 [ssaHdrify](https://github.com/gky99/ssaHdrify) 的 Tauri 桌面重写版，原项目由 ying (2021) 创建，后由 gky99 (2024-2025) 维护。原项目同样采用 GPL-3.0 授权。

HDR 色彩转换算法用 TypeScript（基于 [Color.js](https://colorjs.io/)）重新实现，方案参考了 Python 原版（使用 [colour-science](https://www.colour-science.org/)）。实现代码重新编写，未原样照搬。但出于许可证考量，本项目仍按衍生作品处理。

<a name="algorithm-attribution"></a><a name="算法归属--algorithm-attribution"></a>

### 算法归属

`src/features/font-embed/font-collector.ts` 中的字体收集算法受 [Aegisub](https://github.com/Aegisub/Aegisub) 的 FontCollector 设计（BSD-3-Clause）启发。未复制 Aegisub 代码。TypeScript 实现由本项目独立编写。

本软件的部分功能基于 FreeType 团队的工作。Skrifa 使用了移植自 FreeType 的向量归一化算法。完整的 [FreeType 许可](src/assets/licenses/native-sources/FreeType-FTL.txt) 以及 HarfBuzz、FontTools 和 Rust Font Tools 的相关声明可在「许可证」文档中查看。

<a name="third-party-dependencies"></a><a name="第三方依赖--third-party-dependencies"></a>

### 第三方依赖

下表列出主要直接依赖和随应用分发的资产。完整的传递依赖链请分别参见 `package-lock.json` 和 `src-tauri/Cargo.lock`。

<a name="runtime-shipped-with-the-application"></a><a name="运行时依赖随应用分发-runtime-shipped-with-the-application"></a>

#### 运行时依赖（随应用分发）

| 组件                                                                         | 许可证                                                                                                                                                            | 用途                                                                                                                      |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [Tauri](https://tauri.app/)                                                  | Apache-2.0 OR MIT                                                                                                                                                 | 桌面应用框架                                                                                                              |
| [Tauri plugins](https://v2.tauri.app/plugin/)                                | Apache-2.0 OR MIT                                                                                                                                                 | 对话框、文件访问、日志和单实例启动保护                                                                                    |
| [React](https://react.dev/) / React DOM                                      | MIT                                                                                                                                                               | UI 框架                                                                                                                   |
| [React Window](https://github.com/bvaughn/react-window)                      | MIT                                                                                                                                                               | 大列表虚拟滚动                                                                                                            |
| [Color.js](https://colorjs.io/)                                              | MIT                                                                                                                                                               | HDR 色彩空间转换 (PQ/HLG)                                                                                                 |
| [entities](https://github.com/fb55/entities)                                 | BSD-2-Clause                                                                                                                                                      | WebVTT 文本字符引用解码（GUI 与 CLI）                                                                                     |
| [windows-rs](https://github.com/microsoft/windows-rs)                        | MIT OR Apache-2.0                                                                                                                                                 | 通过 Windows 自带的 [DirectWrite](https://learn.microsoft.com/windows/win32/directwrite/direct-write-portal) 查找系统字体 |
| [Fontations](https://github.com/googlefonts/fontations)                      | MIT OR Apache-2.0                                                                                                                                                 | 使用 Skera、Skrifa、read-fonts 和 write-fonts 进行字体子集化及字体数据读写                                                |
| [chardetng](https://github.com/hsivonen/chardetng)                           | MIT OR Apache-2.0                                                                                                                                                 | 编码检测 (Firefox 引擎)                                                                                                   |
| [encoding_rs](https://github.com/hsivonen/encoding_rs)                       | (Apache-2.0 OR MIT) AND BSD-3-Clause                                                                                                                              | 编码转换                                                                                                                  |
| [rusqlite / libsqlite3-sys](https://github.com/rusqlite/rusqlite)            | [MIT](src/assets/licenses/native-notices.txt)                                                                                                                     | 字体缓存和本地字体索引的 Rust 绑定                                                                                        |
| [SQLite](https://sqlite.org/)                                                | [公有领域](https://sqlite.org/copyright.html)                                                                                                                     | 随可执行文件静态编译的缓存数据库                                                                                          |
| [serde](https://serde.rs/) / serde_json                                      | MIT OR Apache-2.0                                                                                                                                                 | Rust 序列化                                                                                                               |
| [deno_core](https://github.com/denoland/deno)                                | MIT                                                                                                                                                               | 嵌入式 V8 JS 运行时（CLI）                                                                                                |
| [V8](https://v8.dev/)                                                        | BSD-3-Clause + [第三方许可证](src/assets/licenses/native-notices.txt)                                                                                             | JavaScript 引擎（经 deno_core 嵌入，CLI）                                                                                 |
| [LLVM libc](https://libc.llvm.org/)                                          | [Apache-2.0 WITH LLVM-exception](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt)                                                                      | V8 数学函数（CLI）                                                                                                        |
| [clap](https://github.com/clap-rs/clap)                                      | MIT OR Apache-2.0                                                                                                                                                 | CLI 参数解析（CLI）                                                                                                       |
| [env_logger](https://github.com/rust-cli/env_logger)                         | MIT OR Apache-2.0                                                                                                                                                 | CLI 日志后端（输出到 stderr）                                                                                             |
| [sys-locale](https://github.com/1Password/sys-locale)                        | MIT OR Apache-2.0                                                                                                                                                 | 省略 `--lang` 时检测系统区域设置（CLI）                                                                                   |
| [base64](https://github.com/marshallpierce/rust-base64)                      | MIT OR Apache-2.0                                                                                                                                                 | Rust 侧字体载荷 base64 编码                                                                                               |
| [unicode-normalization](https://github.com/unicode-rs/unicode-normalization) | ([MIT](src/assets/licenses/unicode-normalization-LICENSE-MIT.txt) OR Apache-2.0) AND [Unicode-3.0](src/assets/licenses/unicode-normalization-LICENSE-UNICODE.txt) | Unicode 路径与输出键规范化                                                                                                |
| [sha2](https://github.com/RustCrypto/hashes)                                 | MIT OR Apache-2.0                                                                                                                                                 | 样式编辑源文件 SHA-256 修订指纹                                                                                           |
| [rfd](https://github.com/PolyMeilex/rfd)                                     | MIT                                                                                                                                                               | 启动失败时的原生错误对话框                                                                                                |
| [Feather Icons](https://github.com/feathericons/feather)                     | [MIT](src/assets/licenses/feather-LICENSE.txt)                                                                                                                    | 主题切换等内联界面图标                                                                                                    |

构建使用锁定的 `libsqlite3-sys` 发布包，将 SQLite 静态编译进两个可执行文件。无需单独安装 SQLite。[SQLite 来源记录](src-tauri/sqlite-bundle.json) 将包的校验值与实际内置的 SQLite 源码及绑定关联起来。两个可执行文件的离线许可声明均包含 Rust 绑定的完整 MIT 许可文本和 SQLite 的公有领域说明。

<a name="bundled-fonts-shipped-with-the-application"></a><a name="捆绑字体随应用分发-bundled-fonts-shipped-with-the-application"></a>

#### 捆绑字体（随应用分发）

| 字体                                                                                                                          | 许可证                                                                          | 用途                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| [Inter](https://rsms.me/inter/) · © The Inter Project Authors                                                                 | [SIL Open Font License 1.1](src/assets/fonts/inter/LICENSE.txt) · OFL-1.1       | 拉丁字符界面正文与各语言一致的产品字标     |
| [Smiley Sans 得意黑](https://github.com/atelier-anchor/smiley-sans) · © 2022–2024 [atelierAnchor](https://atelier-anchor.com) | [SIL Open Font License 1.1](src/assets/fonts/smiley-sans/LICENSE.txt) · OFL-1.1 | 中文界面副标题展示字体（仅用于中文副标题） |

> OFL-1.1 允许这些字体与任何软件一起捆绑、嵌入和再分发，包括 GPL-3.0 项目。字体及其衍生作品必须继续以 OFL 授权，不得单独销售，且修改版本不得使用相应许可证声明的保留字体名称。随附的 Smiley Sans 许可证声明了 `Smiley` 和 `得意黑`。随附的 Inter 许可证未声明保留字体名称。

点击桌面版底部的「许可证」，即可在独立窗口中打开只读文档。按 **Ctrl+F** 可搜索组件名称或正文。文档已内置于程序中，离线也能查看。

文档包含项目的 GPL 全文，以及 JavaScript 依赖、捆绑字体与图标、SQLite 和锁定的 Windows x64 原生依赖的许可声明。原生部分包括 Rust crate、V8 及其第三方组件、WebView2 SDK 加载器和 Rust 标准库的许可文本与来源。外部安装的 WebView2 Runtime 不随 exe 捆绑。

命令行版运行 `.\ssahdrify-cli.exe licenses` 可离线查看同一份声明。前端与引擎构建均生成相同的 `third-party-notices.txt` 并将其嵌入各自应用。共享清单保守地包含仅由一个可执行文件使用的组件和部分构建工具，并非逐个二进制文件的链接内容清单。MPL 组件的未修改源码可通过各条目的精确版本来源链接获取，并继续遵循 MPL。其他操作系统的构建需要另行核查原生许可。

原生声明及来源记录保存在 [`src/assets/licenses/native-notices.json`](src/assets/licenses/native-notices.json) 和 [`scripts/native-notice-sources.json`](scripts/native-notice-sources.json)。更新 Cargo 依赖或 Rust 工具链后，先复核新增及内嵌组件的许可证，再运行 `node scripts/native-notices.mjs --write` 并提交生成文件。`--check` 从锁定源码重现清单，CI 会运行该检查。普通前端构建只验证随仓库保存的清单，无需 Cargo 或网络。许可文本不能替代发布时的源码提供义务。

<a name="source-and-modification-of-v8-math-code"></a><a name="v8-数学代码的源码与修改--source-and-modification-of-v8-math-code"></a>

#### V8 数学代码的源码与修改

当前锁定的 [V8 源码](https://github.com/denoland/v8/blob/297f7771e10071f09a77a53b3d1955957e4ceca5/src/base/ieee754.cc)通过 [LLVM libc](https://chromium.googlesource.com/external/github.com/llvm/llvm-project/libc/+/631cc29c6dde5bafcf4b22674af6ecad67147977/shared/math.h) 实现正弦、余弦等函数。离线声明包含 [LLVM 许可证及例外条款](src/assets/licenses/native-sources/V8-libc-LICENSE.TXT.txt)。已发布的 v1.9.1 使用 [glibc 数学代码](https://github.com/denoland/v8/tree/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc)，遵循 [GNU 宽通用公共许可证（LGPL）2.1 或更高版本](https://github.com/denoland/v8/blob/ac1e23989121713ca642f6650b34deff7b686896/third_party/glibc/LICENSE)。

上文的[修改与重新链接步骤](#修改-v8-数学代码并重新链接-cli)说明如何将自己的数学实现编译进 CLI。该步骤通过环境变量选择自建库。应用的依赖锁文件仍描述原有 Rust 包。许可生成器检查清单和锁文件，不能识别自建静态库的内容。若再分发修改后的程序，应记录源码修改，更新相应来源与声明，并提供适用许可证要求的修改版源码及重新构建材料。修改 Cargo 清单、锁文件或声明来源记录后，还需重新生成原生声明，前端与引擎构建才会接受新的输入指纹。

<a name="build-tools"></a><a name="构建工具--build-tools"></a>

#### 构建工具

Vite 和 Rolldown 生成的运行时辅助代码会进入 GUI 前端，esbuild 生成的辅助代码会进入 CLI 引擎。离线许可声明包含这三个工具及 Rolldown 所附第三方代码的完整许可文本。下表说明各工具的用途。

| 组件                                                      | 许可证            | 用途                                              |
| --------------------------------------------------------- | ----------------- | ------------------------------------------------- |
| [ass-compiler](https://github.com/weizhenye/ass-compiler) | MIT               | 仅用于类型和测试对照。应用使用内部 ASS 字体收集器 |
| [Tailwind CSS](https://tailwindcss.com/)                  | MIT               | CSS 工具框架                                      |
| [TypeScript](https://www.typescriptlang.org/)             | Apache-2.0        | TypeScript 7 发布检查 + TypeScript 6 API 兼容层   |
| [Vite](https://vite.dev/)                                 | MIT               | 构建工具                                          |
| [Rolldown](https://rolldown.rs/)                          | MIT               | 前端打包与运行时辅助代码                          |
| [Tauri CLI](https://tauri.app/)                           | MIT OR Apache-2.0 | Tauri 构建入口                                    |
| [ESLint](https://eslint.org/)                             | MIT               | 代码检查                                          |
| [Stylelint](https://stylelint.io/)                        | MIT               | CSS 代码检查                                      |
| [Prettier](https://prettier.io/)                          | MIT               | 代码格式化                                        |
| [Vitest](https://vitest.dev/)                             | MIT               | 单元测试                                          |
| [js-base64](https://github.com/dankogai/js-base64)        | BSD-3-Clause      | 测试侧 base64 wire-format 编码                    |
| [esbuild](https://esbuild.github.io/)                     | MIT               | 为 CLI 嵌入打包 engine.js                         |
| [GitHub Actions](https://github.com/actions)              | MIT               | CI 检出、Node 配置、缓存和依赖审查                |
