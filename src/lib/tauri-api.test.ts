/**
 * Tests for runStreamingScan (via the public scanFontDirectory wrapper).
 *
 * Mocks @tauri-apps/api/core to simulate Tauri's Channel<ScanProgress>:
 * the test drives the channel's onmessage handler manually, then resolves
 * the invoke promise. This pins the v1.3.1 streaming contract from the
 * frontend side — the integration test on the Rust side covers the
 * complementary half (channel-actually-streamed assertion).
 *
 * Two delivery patterns are exercised:
 *   1. Sync — batches fire synchronously while invoke is still running
 *      (small-payload `webview.eval` direct path). Progress counts arrive
 *      before invoke resolves.
 *   2. Async-after-resolve — batches fire AFTER invoke resolves
 *      (large-payload `plugin:__TAURI_CHANNEL__|fetch` async path).
 *      runStreamingScan must still return final counts, because the
 *      Done sentinel arrives after every Batch and donePromise gates
 *      the return. This pins the async-after-resolve regression.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { normalizeOutputKey } from "./dedup-helpers";

interface MockChannel {
  onmessage: ((msg: unknown) => void) | null;
}

const channelInstances: MockChannel[] = [];
const invokeMock = vi.fn();
const openMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: (...args: unknown[]) => invokeMock(...args),
  Channel: class {
    onmessage: ((msg: unknown) => void) | null = null;
    constructor() {
      channelInstances.push(this);
    }
  },
}));

// Dialog plugin is the only top-level @tauri-apps/* import remaining in
// tauri-api.ts after the symlink-safety refactor moved write/copy/rename
// off plugin-fs onto Rust-side `safe_io` commands. The plugin-fs mock
// previously needed here is gone with that import.
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: (...args: unknown[]) => openMock(...args) }));

// Import AFTER vi.mock so the mocked Channel is picked up.
import {
  fileNameFromPath,
  openLicenseDocument,
  pickAssFiles,
  pickFontFiles,
  outputPathExists,
  findSelectedInputConflictKeys,
  pickRenameInputs,
  preflightFontDirectory,
  preflightFontFiles,
  removeFontSource,
  scanFontDirectory,
  scanFontFiles,
  subsetFont,
  writeStyleEditOutput,
  writeText,
  copyPath,
  renamePath,
} from "./tauri-api";

beforeEach(() => {
  channelInstances.length = 0;
  invokeMock.mockReset();
  openMock.mockReset();
});
describe("openLicenseDocument", () => {
  it("passes only the language preference to the built-in reader", async () => {
    await openLicenseDocument(true);
    expect(invokeMock).toHaveBeenCalledWith("open_license_document", { chinese: true });
  });

  it("propagates a reader failure so the footer can offer a retry", async () => {
    invokeMock.mockRejectedValueOnce(new Error("Reader unavailable"));
    await expect(openLicenseDocument(false)).rejects.toThrow("Reader unavailable");
  });
});

describe("outputPathExists", () => {
  it("routes overwrite preflight through the Rust safe_io command", async () => {
    invokeMock.mockResolvedValueOnce(true);

    await expect(outputPathExists("D:/Anime/out.ass")).resolves.toBe(true);
    expect(invokeMock).toHaveBeenCalledWith("safe_output_path_exists", {
      path: "D:/Anime/out.ass",
    });
  });
});

describe("selected-input aliases", () => {
  it("checks the whole batch once and returns normalized conflicting output keys", async () => {
    const inputs = ["D:/Subtitles/source.ass"];
    const outputs = ["D:/Alias/source.ass", "D:/Subtitles/new.ass"];
    invokeMock.mockResolvedValueOnce([outputs[0], outputs[0]]);
    const keys = await findSelectedInputConflictKeys(inputs, outputs);
    expect(invokeMock).toHaveBeenCalledExactlyOnceWith("safe_find_selected_input_conflicts", {
      inputPaths: inputs,
      outputPaths: outputs,
    });
    expect([...keys]).toEqual([normalizeOutputKey(outputs[0]!)]);
  });

  it("propagates unresolved-input failures rather than approving the outputs", async () => {
    invokeMock.mockRejectedValueOnce(new Error("Failed to resolve selected input"));
    await expect(findSelectedInputConflictKeys(["D:/missing.ass"], ["D:/out.ass"])).rejects.toThrow(
      "Failed to resolve selected input"
    );
  });
});

describe("per-destination overwrite permission", () => {
  it.each([false, true])(
    "passes explicit overwrite=%s through every ordinary write operation",
    async (overwrite) => {
      await writeText("D:/Subtitles/output.ass", "subtitle", overwrite);
      await copyPath("D:/Subtitles/input.ass", "D:/Subtitles/output.ass", overwrite);
      await renamePath("D:/Subtitles/input.ass", "D:/Subtitles/output.ass", overwrite);
      expect(invokeMock.mock.calls.map((call) => call[1].overwrite)).toEqual([
        overwrite,
        overwrite,
        overwrite,
      ]);
    }
  );

  it("defaults all ordinary writes to exclusive creation", async () => {
    await writeText("D:/Subtitles/output.ass", "subtitle");
    await copyPath("D:/Subtitles/input.ass", "D:/Subtitles/output.ass");
    await renamePath("D:/Subtitles/input.ass", "D:/Subtitles/output.ass");
    expect(invokeMock.mock.calls.map((call) => call[1].overwrite)).toEqual([false, false, false]);
  });
});

describe("writeStyleEditOutput", () => {
  it("passes the source revision and create-new output plan to Rust", async () => {
    invokeMock.mockResolvedValueOnce(undefined);

    await writeStyleEditOutput({
      sourcePath: "D:/Anime/episode.ass",
      expectedRevision: "a".repeat(64),
      outputPath: "D:/Anime/episode.styled.ass",
      content: "[V4+ Styles]",
    });

    expect(invokeMock).toHaveBeenCalledWith("safe_write_style_edit_output", {
      sourcePath: "D:/Anime/episode.ass",
      expectedRevision: "a".repeat(64),
      outputPath: "D:/Anime/episode.styled.ass",
      content: "[V4+ Styles]",
    });
  });
});

describe("subsetFont", () => {
  it("accepts Tauri's raw byte response", async () => {
    const rawBytes = new Uint8Array([0, 1, 127, 255]);
    invokeMock.mockResolvedValueOnce(rawBytes.buffer);

    await expect(subsetFont("D:/Fonts/example.ttf", 2, [65, 0x4e2d])).resolves.toEqual(rawBytes);
    expect(invokeMock).toHaveBeenCalledWith("subset_font_bytes", {
      fontPath: "D:/Fonts/example.ttf",
      fontIndex: 2,
      codepoints: [65, 0x4e2d],
    });
  });
});

describe("runStreamingScan — sync delivery (batches arrive during invoke)", () => {
  it("invokes onBatch per batch with monotonically increasing totals", async () => {
    invokeMock.mockImplementation(async () => {
      const channel = channelInstances[0]!;
      channel.onmessage?.({ kind: "batch", total: 2 });
      channel.onmessage?.({ kind: "batch", total: 3 });
      channel.onmessage?.({
        kind: "done",
        reason: "natural",
        added: 3,
        duplicated: 1,
      });
    });

    const seenTotals: number[] = [];
    const result = await scanFontDirectory("/fake/dir", "shallow", "source-a", 101, (total) => {
      seenTotals.push(total);
    });

    // Pin every field of FontScanResult — including `reason`. toEqual
    // accepts missing keys silently, so omitting reason from either
    // the mocked Done OR this assertion would let a regression where
    // runStreamingScan dropped the field assignment slip past.
    expect(result).toEqual({ added: 3, duplicated: 1, reason: "natural" });
    expect(seenTotals).toEqual([2, 3]);
    expect(invokeMock).toHaveBeenCalledWith(
      "scan_font_directory",
      expect.objectContaining({
        dir: "/fake/dir",
        scope: "shallow",
        sourceId: "source-a",
        scanId: 101,
      })
    );
  });

  it("returns zero counts when no batches arrive (Done only)", async () => {
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "natural",
        added: 0,
        duplicated: 0,
      });
    });

    const result = await scanFontDirectory("/empty/dir", "shallow", "source-empty", 102);
    expect(result).toEqual({ added: 0, duplicated: 0, reason: "natural" });
  });

  it("propagates reason='ceilingHit' on MAX_FONTS_PER_SCAN stop", async () => {
    // Documented Rust wire contract: a defense-ceiling stop produces
    // `reason: "ceilingHit"` (single state, no flag-pair impossible-
    // combination foot-gun). Pin this so a future Rust-side rename of
    // the variant or a runStreamingScan field-drop is caught.
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "ceilingHit",
        added: 100_000,
        duplicated: 0,
      });
    });

    const result = await scanFontDirectory("/huge/dir", "recursive", "source-huge", 105);
    expect(result).toEqual({
      added: 100_000,
      duplicated: 0,
      reason: "ceilingHit",
    });
  });

  it("propagates incomplete-I/O and session-only cache status", async () => {
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "incompleteIo",
        added: 18,
        duplicated: 2,
      });
      return { cacheDisposition: "sessionOnly" };
    });

    const result = await scanFontDirectory(
      "/changing/library",
      "recursive",
      "source-incomplete",
      106
    );
    expect(result).toEqual({
      added: 18,
      duplicated: 2,
      reason: "incompleteIo",
      cacheDisposition: "sessionOnly",
    });
    expect(invokeMock).toHaveBeenCalledWith("scan_font_directory", {
      dir: "/changing/library",
      scope: "recursive",
      sourceId: "source-incomplete",
      scanId: 106,
      progress: channelInstances[0],
    });
  });

  it("accepts a bare cache-disposition response while remaining compatible with void", async () => {
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "natural",
        added: 1,
        duplicated: 0,
      });
      return "cached";
    });

    await expect(scanFontDirectory("/library", "recursive", "source-cached", 107)).resolves.toEqual(
      {
        added: 1,
        duplicated: 0,
        reason: "natural",
        cacheDisposition: "cached",
      }
    );
  });
});

describe("runStreamingScan via scanFontFiles", () => {
  it("forwards the path list and resolves with batched counts", async () => {
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({ kind: "batch", total: 1 });
      channelInstances[0]!.onmessage?.({ kind: "batch", total: 2 });
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "natural",
        added: 2,
        duplicated: 0,
      });
    });

    const seen: number[] = [];
    const result = await scanFontFiles(["D:/A.ttf", "D:/B.otf"], "source-files", 201, (total) =>
      seen.push(total)
    );

    expect(result).toEqual({ added: 2, duplicated: 0, reason: "natural" });
    expect(seen).toEqual([1, 2]);
    // Pin the exact arg shape so a future runStreamingScan refactor
    // that drops or renames a field is caught (matches the dual cap
    // boundary covered on the Rust side in test_scan).
    expect(invokeMock).toHaveBeenCalledWith("scan_font_files", {
      paths: ["D:/A.ttf", "D:/B.otf"],
      sourceId: "source-files",
      scanId: 201,
      progress: channelInstances[0],
    });
  });

  it("forwards a 1000-element path list at the boundary", async () => {
    const paths = Array.from({ length: 1000 }, (_, i) => `D:/dummy-${i}.ttf`);
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({
        kind: "done",
        reason: "natural",
        added: 0,
        duplicated: 0,
      });
    });
    const result = await scanFontFiles(paths, "source-boundary", 202);
    expect(result.added).toBe(0);
    // The frontend passes the slice through unchanged; the MAX_INPUT_PATHS
    // gate lives on the Rust side. Pin that we don't truncate or re-sort.
    expect(invokeMock).toHaveBeenCalledWith(
      "scan_font_files",
      expect.objectContaining({ paths, sourceId: "source-boundary", scanId: 202 })
    );
  });

  it("clears the batch count when invoke rejects", async () => {
    invokeMock.mockImplementation(async () => {
      channelInstances[0]!.onmessage?.({ kind: "batch", total: 5 });
      throw new Error("SQLite BUSY: database is locked");
    });

    const seen: number[] = [];
    await expect(
      scanFontFiles(["D:/A.ttf"], "source-rollback", 203, (total) => seen.push(total))
    ).rejects.toThrow(/SQLite BUSY/);
    // Provisional 5 first, then reset to 0 in the catch path. The reset
    // is what keeps "Scanned 5 fonts" out of a UI panel that's about to
    // surface the rollback error.
    expect(seen).toEqual([5, 0]);
  });
});

describe("runStreamingScan — Channel state-machine defenses", () => {
  it("ignores a duplicate Done (counts not overwritten last-wins)", async () => {
    invokeMock.mockImplementation(async () => {
      const ch = channelInstances[0]!;
      ch.onmessage?.({ kind: "batch", total: 3 });
      ch.onmessage?.({ kind: "done", reason: "natural", added: 3, duplicated: 1 });
      // The Rust contract emits exactly one Done; a second must be dropped,
      // not overwrite the first's counts.
      ch.onmessage?.({ kind: "done", reason: "ceilingHit", added: 999, duplicated: 999 });
    });

    const result = await scanFontDirectory("/dir", "shallow", "src-dupdone", 301);
    expect(result).toEqual({ added: 3, duplicated: 1, reason: "natural" });
  });

  it("detaches onmessage after Done so a late Batch can't regress the count", async () => {
    const seen: number[] = [];
    invokeMock.mockImplementation(async () => {
      const ch = channelInstances[0]!;
      ch.onmessage?.({ kind: "batch", total: 2 });
      ch.onmessage?.({ kind: "done", reason: "natural", added: 5, duplicated: 0 });
      // Late Batch after Done (a lifecycle / async-fetch quirk): must be a
      // no-op because the handler detached on Done.
      ch.onmessage?.({ kind: "batch", total: 99 });
    });

    const result = await scanFontDirectory("/dir", "shallow", "src-latebatch", 302, (t) =>
      seen.push(t)
    );
    expect(result.added).toBe(5);
    expect(seen).toEqual([2]); // the post-Done 99 never reached onBatch
  });

  it("settles and detaches on an unknown payload kind (no forward-compat hang)", async () => {
    const seen: number[] = [];
    invokeMock.mockImplementation(async () => {
      const ch = channelInstances[0]!;
      ch.onmessage?.({ kind: "batch", total: 1 });
      // A future Rust variant emitted WITHOUT a trailing Done. If
      // settle-on-unknown regressed, the await below would hang and time
      // out. The unknown payload is treated as terminal with the default
      // (pre-any-Done) counts, and the handler detaches…
      ch.onmessage?.({ kind: "skipped", folder: "X" });
      // …so this later real Done can't mutate the already-settled result,
      // and the late Batch can't fire onBatch.
      ch.onmessage?.({ kind: "done", reason: "natural", added: 42, duplicated: 7 });
      ch.onmessage?.({ kind: "batch", total: 99 });
    });

    const result = await scanFontDirectory("/dir", "shallow", "src-unknown", 303, (t) =>
      seen.push(t)
    );
    expect(result).toEqual({ added: 0, duplicated: 0, reason: "natural" });
    expect(seen).toEqual([1]); // only the pre-unknown batch reached onBatch
  });
});

describe("font scan preflight wrappers", () => {
  it("invokes the directory and file-list preflight commands with stable args", async () => {
    invokeMock.mockResolvedValueOnce({ fontFiles: 12, totalBytes: 34, reason: "natural" });
    await expect(preflightFontDirectory("D:/example-fonts", "recursive", 401)).resolves.toEqual({
      fontFiles: 12,
      totalBytes: 34,
      reason: "natural",
    });
    expect(invokeMock).toHaveBeenLastCalledWith("preflight_font_directory", {
      dir: "D:/example-fonts",
      scope: "recursive",
      scanId: 401,
    });

    invokeMock.mockResolvedValueOnce({ fontFiles: 2, totalBytes: 56 });
    await expect(preflightFontFiles(["D:/A.ttf", "D:/B.otf"])).resolves.toEqual({
      fontFiles: 2,
      totalBytes: 56,
    });
    expect(invokeMock).toHaveBeenLastCalledWith("preflight_font_files", {
      paths: ["D:/A.ttf", "D:/B.otf"],
    });
  });

  it("preserves a targeted recursive-inspection cancellation result", async () => {
    invokeMock.mockResolvedValueOnce({ fontFiles: 0, totalBytes: 0, reason: "userCancel" });

    await expect(preflightFontDirectory("D:/library", "recursive", 402)).resolves.toEqual({
      fontFiles: 0,
      totalBytes: 0,
      reason: "userCancel",
    });
    expect(invokeMock).toHaveBeenLastCalledWith("preflight_font_directory", {
      dir: "D:/library",
      scope: "recursive",
      scanId: 402,
    });
  });
});

describe("font source removal", () => {
  it("sends only the source id so Rust owns cache-eviction metadata", async () => {
    invokeMock.mockResolvedValueOnce(undefined);

    await removeFontSource("source-owned-by-rust");

    expect(invokeMock).toHaveBeenLastCalledWith("remove_font_source", {
      sourceId: "source-owned-by-rust",
    });
  });
});

describe("localized native file dialogs", () => {
  const zh = (key: string): string =>
    ({
      dialog_filter_all_files: "所有文件",
      dialog_filter_ass_ssa_subtitles: "ASS/SSA 字幕",
      dialog_filter_font_files: "字体文件",
      dialog_filter_subtitle_files: "字幕文件",
      dialog_filter_video_files: "视频文件",
      dialog_filter_video_subtitle_files: "视频和字幕文件",
      dialog_pick_ass_files_title: "选择 ASS/SSA 文件",
      dialog_pick_font_files_title: "选择字体文件",
      dialog_pick_rename_inputs_title: "选择视频和字幕",
    })[key] ?? key;

  it("uses translated titles and filters for font files", async () => {
    openMock.mockResolvedValue(["D:/example-fonts/A.ttf"]);
    await pickFontFiles(zh);

    expect(openMock).toHaveBeenCalledWith({
      multiple: true,
      title: "选择字体文件",
      filters: [
        { name: "字体文件", extensions: ["ttf", "otf", "ttc", "otc"] },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
  });

  it("uses ASS/SSA wording for ASS picker title and filter", async () => {
    openMock.mockResolvedValue(["D:/Subs/A.ass"]);
    await pickAssFiles(zh);

    expect(openMock).toHaveBeenCalledWith({
      multiple: true,
      title: "选择 ASS/SSA 文件",
      filters: [
        { name: "ASS/SSA 字幕", extensions: ["ass", "ssa"] },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
  });

  it("keeps ASS/SSA wording in fallback picker labels", async () => {
    openMock.mockResolvedValue(["D:/Subs/A.ssa"]);
    await pickAssFiles();

    expect(openMock).toHaveBeenCalledWith({
      multiple: true,
      title: "Select ASS/SSA files",
      filters: [
        { name: "ASS/SSA Subtitles", extensions: ["ass", "ssa"] },
        { name: "All Files", extensions: ["*"] },
      ],
    });
  });

  it("uses translated titles and filters for mixed rename inputs", async () => {
    openMock.mockResolvedValue(["D:/Show.mkv", "D:/Show.ass"]);
    await pickRenameInputs(zh);

    // Exact toHaveBeenCalledWith rather than objectContaining +
    // arrayContaining: partial match would pass an extra unintended
    // filter, missing filter order, or wrong extension list inside
    // any filter; the other picker tests in this suite already use
    // exact matching so partial here was a coverage gap, not a
    // deliberate looser contract. Filter shape
    // tracks `videoAndSubtitleFilters` in tauri-api.ts — any change
    // there must update this fixture (the test pins both the
    // i18n-resolved names AND the per-filter extension set).
    expect(openMock).toHaveBeenCalledWith({
      multiple: true,
      title: "选择视频和字幕",
      filters: [
        {
          name: "视频和字幕文件",
          extensions: [
            "mp4",
            "mkv",
            "avi",
            "mov",
            "ts",
            "m2ts",
            "webm",
            "flv",
            "wmv",
            "mpg",
            "mpeg",
            "m4v",
            "ogv",
            "rmvb",
            "ass",
            "ssa",
            "srt",
            "sub",
            "vtt",
            "sup",
          ],
        },
        {
          name: "视频文件",
          extensions: [
            "mp4",
            "mkv",
            "avi",
            "mov",
            "ts",
            "m2ts",
            "webm",
            "flv",
            "wmv",
            "mpg",
            "mpeg",
            "m4v",
            "ogv",
            "rmvb",
          ],
        },
        {
          name: "字幕文件",
          extensions: ["ass", "ssa", "srt", "sub", "vtt", "sup"],
        },
        { name: "所有文件", extensions: ["*"] },
      ],
    });
  });
});

describe("runStreamingScan — async-after-resolve regression", () => {
  it("waits for Done before returning, even when batches fire after invoke resolves", async () => {
    // Simulate Tauri's large-payload fetch path: invoke promise resolves
    // BEFORE any batch lands. Without the Done-sentinel guard,
    // runStreamingScan would return zero counts here.
    invokeMock.mockImplementation(async () => {
      // Schedule batches + Done as separate microtasks AFTER this returns.
      queueMicrotask(() => {
        channelInstances[0]!.onmessage?.({ kind: "batch", total: 2 });
      });
      queueMicrotask(() => {
        channelInstances[0]!.onmessage?.({ kind: "batch", total: 3 });
      });
      queueMicrotask(() => {
        channelInstances[0]!.onmessage?.({
          kind: "done",
          reason: "natural",
          added: 3,
          duplicated: 0,
        });
      });
    });

    const result = await scanFontDirectory("/large/dir", "recursive", "source-large", 103);
    // If runStreamingScan returned at `await invoke`, this would still be 0.
    // The Done sentinel + donePromise guarantee we wait for the full set.
    expect(result.added).toBe(3);
    expect(result.reason).toBe("natural");
  });

  it("returns the Rust-reported cancellation outcome after async Done", async () => {
    invokeMock.mockImplementation(async () => {
      queueMicrotask(() => {
        channelInstances[0]!.onmessage?.({ kind: "batch", total: 40 });
      });
      queueMicrotask(() => {
        channelInstances[0]!.onmessage?.({
          kind: "done",
          reason: "userCancel",
          added: 40,
          duplicated: 0,
        });
      });
    });

    const result = await scanFontDirectory("/cancelled/dir", "recursive", "source-cancelled", 104);
    expect(result).toEqual({ added: 40, duplicated: 0, reason: "userCancel" });
  });
});

describe("fileNameFromPath — edge case shapes", () => {
  it("returns the full path when the input has a trailing separator", () => {
    // `String.prototype.split` always returns a non-empty array;
    // `pop()` returns `""` for trailing-separator input. The earlier
    // `?? path` fallback was unreachable (`""` is not nullish), so
    // consumers received empty strings to interpolate into log
    // messages. Logical OR catches the empty-string case and falls
    // back to the input path — meaningful display in either edge.
    expect(fileNameFromPath("C:/Users/")).toBe("C:/Users/");
    expect(fileNameFromPath("/home/u/")).toBe("/home/u/");
  });

  it("returns the full path when the input is empty", () => {
    // Sibling edge: empty input → `split(...).pop()` returns `""` →
    // logical OR falls back to `""` (which IS the path). No useful
    // attribution but at least the contract "returns a string" holds.
    expect(fileNameFromPath("")).toBe("");
  });
});
