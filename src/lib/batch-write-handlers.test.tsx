/// <reference types="node" />
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TimingShift from "../features/timing-shift/TimingShift";
import HdrConvert from "../features/hdr-convert/HdrConvert";
import FontEmbed from "../features/font-embed/FontEmbed";
import FontSourceModal from "../features/font-embed/FontSourceModal";
import BatchRename from "../features/batch-rename/BatchRename";
import { SubtitleEncodingControls } from "./SubtitleEncodingControls";
import StyleEdit from "../features/style-edit/StyleEdit";
import { AdvancedStyle } from "../features/style-edit/AdvancedStyle";
import { ExistingStyleDialog } from "../features/style-edit/ExistingStyleDialog";
import type { StylePreviewRow } from "../features/style-edit/useStyleEditController";
import { PreviewTable, type PreviewTableProps } from "./PreviewTable";
import { EXAMPLE_STYLE } from "../features/style-edit/ass-style";
import type { Status, StatusTab } from "./StatusContext";
import {
  useFileContext,
  type FontsFilesState,
  type BatchRenameFilesState,
  type HdrFileState,
  type TimingFilesState,
  type StyleFilesState,
} from "./FileContext";
import { SELECTED_INPUT_CONFLICT_BATCH_LIMIT, type ReadTextResult } from "./tauri-api";

const state = vi.hoisted(() => ({
  values: [] as unknown[],
  cursor: 0,
  paths: [] as string[],
  files: new Map<string, string>(),
  attempts: [] as { path: string; overwrite: boolean }[],
  probe: undefined as undefined | ((path: string) => Promise<boolean>),
  conflictProbe: undefined as undefined | (() => Promise<string[]>),
  aliasConflicts: [] as string[],
  aliases: new Map<string, string>(),
  conflictCalls: [] as { inputPaths: string[]; outputPaths: string[] }[],
  readProbe: undefined as undefined | ((path: string) => Promise<void>),
  readMetadata: {} as Partial<ReadTextResult>,
  lastReadEncoding: undefined as unknown,
  lastWriteOptions: undefined as unknown,
  sourceProbe: undefined as undefined | (() => Promise<void>),
  subsetProbe: undefined as undefined | (() => Promise<void>),
  sourceEnabled: false,
  sourceMutations: 0,
  subsetPaths: [] as string[],
  translations: [] as { key: string; args: unknown[] }[],
  onRead: undefined as undefined | ((path: string) => void),
  onWrite: undefined as undefined | ((path: string) => void),
  onDrop: undefined as undefined | ((paths: string[]) => Promise<void>),
  effects: [] as (() => unknown)[],
  fontsFiles: null as FontsFilesState | null,
  renameFiles: null as BatchRenameFilesState | null,
  hdrFiles: undefined as HdrFileState | null | undefined,
  timingFiles: undefined as TimingFilesState | null | undefined,
  styleFiles: null as StyleFilesState | null,
  statuses: {} as Partial<Record<StatusTab, Status>>,
  setHdrFiles: vi.fn(),
  setTimingFiles: vi.fn(),
  setStyleFiles: vi.fn(),
  ask: vi.fn(),
  open: vi.fn(),
  log: vi.fn(),
}));

// Run the real component handlers and file adapters with explicit rerenders.
// Browser effects/layout and the native filesystem are separate test boundaries.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => {
    const slot = state.cursor++;
    if (!(slot in state.values))
      state.values[slot] = typeof initial === "function" ? initial() : initial;
    return [
      state.values[slot],
      (next: unknown) => {
        state.values[slot] = typeof next === "function" ? next(state.values[slot]) : next;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const slot = state.cursor++;
    if (!(slot in state.values)) state.values[slot] = { current: initial };
    return state.values[slot];
  },
  useMemo: (compute: () => unknown) => compute(),
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => unknown) => {
    state.effects.push(effect);
  },
}));
vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {},
  invoke: async (command: string, args: Record<string, unknown>) => {
    const path = String(args.path);
    if (command === "safe_find_selected_input_conflicts") {
      const inputPaths = args.inputPaths as string[];
      const outputPaths = args.outputPaths as string[];
      state.conflictCalls.push({ inputPaths, outputPaths });
      if (inputPaths.length > 5000 || outputPaths.length > 5000)
        throw new Error("Native batch limit");
      if (state.conflictProbe) return state.conflictProbe();
      const canonical = (value: string) => state.aliases.get(value) ?? value;
      const selected = new Set(inputPaths.map(canonical));
      return outputPaths.filter(
        (output) => selected.has(canonical(output)) || state.aliasConflicts.includes(output)
      );
    }
    if (command === "safe_output_path_exists") {
      return state.probe ? state.probe(path) : state.files.has(path);
    }
    if (command === "read_text_detect_encoding") {
      state.lastReadEncoding = args.inputEncoding;
      await state.readProbe?.(path);
      state.onRead?.(path);
      const text = state.files.get(path);
      if (text === undefined) throw new Error("Missing input");
      return {
        text,
        encoding: "UTF-8",
        encodingId: "utf-8",
        inferredWithoutBom: false,
        ambiguousGuess: false,
        lossy: false,
        sourceByteLength: Buffer.byteLength(text, "utf8"),
        sourceRevision: `rev:${path}`,
        ...state.readMetadata,
      };
    }
    if (command === "safe_write_style_edit_output") {
      state.lastWriteOptions = args.encodingOptions;
      const destination = String(args.outputPath);
      const source = String(args.sourcePath);
      state.onWrite?.(destination);
      const replacement = args.replacement;
      state.attempts.push({ path: destination, overwrite: replacement !== undefined });
      if (!state.files.has(source)) throw new Error("Missing input");
      if (args.expectedRevision !== `rev:${source}`) throw new Error("Source changed");
      if (replacement === "withBackup" || replacement === "withoutBackup") {
        if (source !== destination) throw new Error("Unsafe replacement");
        if (replacement === "withBackup") {
          if (state.files.has(source + ".bak")) throw new Error("Backup exists");
          state.files.set(source + ".bak", state.files.get(source)!);
        }
      } else if (state.files.has(destination)) throw new Error("Destination already exists");
      state.files.set(destination, String(args.content));
      return;
    }
    if (command === "read_timing_map_file") {
      await state.readProbe?.(path);
      state.onRead?.(path);
      const text = state.files.get(path);
      if (text === undefined) throw new Error("Missing timing map");
      return text;
    }
    if (command === "safe_write_text_file") {
      state.onWrite?.(path);
      state.attempts.push({ path, overwrite: args.overwrite === true });
      if (state.files.has(path) && !args.overwrite) throw new Error("Destination already exists");
      state.files.set(path, String(args.content));
      return;
    }
    if (command === "safe_copy_file" || command === "safe_rename_file") {
      const destination = String(args.dst);
      state.onWrite?.(destination);
      state.attempts.push({ path: destination, overwrite: args.overwrite === true });
      if (state.files.has(destination) && !args.overwrite)
        throw new Error("Destination already exists");
      const source = String(args.src);
      const content = state.files.get(source);
      if (content === undefined) throw new Error("Missing input");
      state.files.set(destination, content);
      if (command === "safe_rename_file") state.files.delete(source);
      return;
    }
    if (command === "remove_font_source" || command === "clear_font_sources") {
      state.sourceMutations++;
      await state.sourceProbe?.();
      state.sourceEnabled = false;
      return;
    }
    if (command === "resolve_user_font")
      return state.sourceEnabled ? { path: "/fonts/local.ttf", index: 0 } : null;
    if (command === "lookup_font_family") return null;
    if (command === "find_system_font") return { path: "/fonts/fixture.ttf", index: 0 };
    if (command === "subset_font_bytes") {
      state.subsetPaths.push(String(args.fontPath));
      await state.subsetProbe?.();
      return new Uint8Array([1, 2, 3]).buffer;
    }
    throw new Error(`Unexpected native command: ${command}`);
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  ask: (...args: unknown[]) => state.ask(...args),
  open: (...args: unknown[]) => state.open(...args),
}));
vi.mock("./confirm-file-change", () => ({
  confirmFileChange: (...args: unknown[]) => state.ask(...args),
}));
vi.mock("../i18n/useI18n", () => ({
  useI18n: () => ({
    t: (key: string, ...args: unknown[]) => {
      state.translations.push({ key, args });
      return key;
    },
  }),
}));
vi.mock("./FileContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./FileContext")>();
  return {
    ...actual,
    useFileContext: () => {
      const selection = {
        filePaths: state.paths,
        fileNames: state.paths.map((path) => path.split("/").at(-1)!),
        firstFileContent: "",
      };
      // Exercise the real provider's ownership snapshot and batching method;
      // isolate its hook slots from the feature component being rendered.
      const savedValues = state.values;
      const savedCursor = state.cursor;
      let context: ReturnType<typeof actual.useFileContext>;
      try {
        state.values = [
          state.hdrFiles === undefined ? selection : state.hdrFiles,
          state.timingFiles === undefined ? selection : state.timingFiles,
          state.fontsFiles,
          state.renameFiles,
          state.styleFiles,
        ];
        state.cursor = 0;
        context = actual.FileProvider({ children: null }).props.value;
      } finally {
        state.values = savedValues;
        state.cursor = savedCursor;
      }
      return {
        ...context,
        setFontsFiles: (value: FontsFilesState | null) => {
          state.fontsFiles = value;
        },
        setRenameFiles: (value: BatchRenameFilesState | null) => {
          state.renameFiles = value;
        },
        clearFile: vi.fn(),
        setTimingFiles: state.setTimingFiles,
        setHdrFiles: state.setHdrFiles,
        setStyleFiles: (value: StyleFilesState | null) => {
          state.styleFiles = value;
          state.setStyleFiles(value);
        },
      };
    },
  };
});
vi.mock("./useFolderDrop", () => ({
  useFolderDrop: (options: { onPaths: typeof state.onDrop }) => {
    state.onDrop = options.onPaths;
  },
}));
vi.mock("./useClickOutside", () => ({ useClickOutside: () => {} }));
vi.mock("./useTabStatus", () => ({
  useTabStatus: (tab: StatusTab, status: Status) => {
    state.statuses[tab] = status;
  },
}));
vi.mock("./useLogPanel", () => ({
  useLogPanel: () => ({
    logs: [],
    addLog: state.log,
    clearLogs: vi.fn(),
    logScrollRef: { current: null },
  }),
}));

type Props = {
  id?: string;
  type?: string;
  children?: ReactNode;
  title?: string;
  disabled?: boolean;
  checked?: boolean;
  value?: string;
  onClick?: () => unknown;
  onChange?: (event?: unknown) => unknown;
};
function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Props>(node)) return [];
  return [node, ...elements(node.props.children)];
}
function encodingControls(nodes: ReactElement<Props>[]) {
  return nodes.find((entry) => entry.type === SubtitleEncodingControls)!
    .props as unknown as ComponentProps<typeof SubtitleEncodingControls>;
}

const subtitle = "1\n00:00:01,000 --> 00:00:02,000\nhello\n";
const inputPath = (name: string) => resolve("handler-fixtures", name).replaceAll("\\", "/");

beforeEach(() => {
  state.values = [];
  state.cursor = 0;
  state.paths = [inputPath("episode.srt")];
  state.files = new Map([[state.paths[0]!, subtitle]]);
  state.attempts = [];
  state.probe = undefined;
  state.conflictProbe = undefined;
  state.aliasConflicts = [];
  state.onRead = undefined;
  state.readProbe = undefined;
  state.readMetadata = {};
  state.lastReadEncoding = undefined;
  state.lastWriteOptions = undefined;
  state.sourceProbe = undefined;
  state.subsetProbe = undefined;
  state.sourceEnabled = false;
  state.sourceMutations = 0;
  state.subsetPaths = [];
  state.translations = [];
  state.aliases = new Map();
  state.conflictCalls = [];
  state.onWrite = undefined;
  state.onDrop = undefined;
  state.effects = [];
  state.fontsFiles = null;
  state.renameFiles = null;
  state.hdrFiles = undefined;
  state.timingFiles = undefined;
  state.styleFiles = null;
  state.statuses = {};
  state.setHdrFiles.mockReset().mockImplementation((value: HdrFileState | null) => {
    state.hdrFiles = value;
  });
  state.setTimingFiles.mockReset().mockImplementation((value: TimingFilesState | null) => {
    state.timingFiles = value;
  });
  state.setStyleFiles.mockReset();
  state.ask.mockReset().mockResolvedValue(true);
  state.open.mockReset().mockResolvedValue(null);
  state.log.mockReset();
});

const assSubtitle = `[Script Info]
ScriptType: v4.00+
[V4+ Styles]
Format: Name, Fontname, Fontsize, Bold, Italic
Style: Default,Fixture,20,0,0
[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:01.00,0:00:02.00,Default,Hello
`;

describe("loaded subtitle protection", () => {
  it("keeps the shared IPC chunk limit equal to the native limit", () => {
    const source = readFileSync(resolve("src-tauri/src/dropzone.rs"), "utf8");
    const nativeLimit = Number(source.match(/MAX_RESULT_FILES: usize = (\d+);/)?.[1]);
    expect(SELECTED_INPUT_CONFLICT_BATCH_LIMIT).toBe(nativeLimit);
  });

  it("includes every tab's subtitle paths and excludes rename videos", async () => {
    const names = ["hdr.srt", "timing.vtt", "fonts.ass", "sidecar.sup", "style.ssa"];
    const paths = names.map(inputPath);
    state.hdrFiles = { filePaths: [paths[0]!], fileNames: [names[0]!] };
    state.timingFiles = { filePaths: [paths[1]!], fileNames: [names[1]!], firstFileContent: "" };
    state.fontsFiles = { filePaths: [paths[2]!], fileNames: [names[2]!], firstFileContent: "" };
    state.renameFiles = {
      subtitlePaths: [paths[3]!],
      subtitleNames: [names[3]!],
      videoPaths: [inputPath("video.mkv")],
      videoNames: ["video.mkv"],
    };
    state.styleFiles = { filePaths: [paths[4]!], fileNames: [names[4]!] };
    await useFileContext().findLoadedInputConflictKeys(paths);
    expect(state.conflictCalls).toEqual([{ inputPaths: paths, outputPaths: paths }]);
  });

  it("deduplicates and batches more than 5000 combined inputs and outputs without dropping the last source", async () => {
    const paths = Array.from({ length: 5001 }, (_, index) => inputPath(`source-${index}.ass`));
    state.hdrFiles = { filePaths: paths.slice(0, 5000), fileNames: [] };
    state.timingFiles = {
      filePaths: [paths[0]!, paths[5000]!],
      fileNames: [],
      firstFileContent: "",
    };
    const result = await useFileContext().findLoadedInputConflictKeys([...paths, paths[0]!]);
    expect(result.size).toBe(5001);
    expect(
      state.conflictCalls.map((call) => [call.inputPaths.length, call.outputPaths.length])
    ).toEqual([
      [5000, 5000],
      [1, 5000],
      [5000, 1],
      [1, 1],
    ]);
  });

  it("stops checking further chunks after cancellation", async () => {
    state.hdrFiles = {
      filePaths: Array.from({ length: 5001 }, (_, index) => inputPath(`source-${index}.ass`)),
      fileNames: [],
    };
    state.timingFiles = null;
    const controller = new AbortController();
    state.conflictProbe = async () => {
      controller.abort();
      return [];
    };
    await useFileContext().findLoadedInputConflictKeys(
      [inputPath("output.ass")],
      controller.signal
    );
    expect(state.conflictCalls).toHaveLength(1);
  });
});

describe.each(["Font Embed", "Batch Copy", "Batch Rename"] as const)(
  "%s write preparation",
  (kind) => {
    const isFont = kind === "Font Embed";
    const isRename = kind === "Batch Rename";
    const button = isFont ? "btn_embed" : "btn_rename_run";
    const source = (number = 1) => inputPath(`sub EP${number.toString().padStart(2, "0")}.ass`);
    const output = (number = 1) =>
      inputPath(
        isFont
          ? `sub EP${number.toString().padStart(2, "0")}.embedded.ass`
          : `video EP${number.toString().padStart(2, "0")}.ass`
      );

    function render() {
      state.cursor = 0;
      state.effects = [];
      return elements(
        isFont
          ? FontEmbed({ active: true, cacheReviewOpen: false, onCacheReviewChange: vi.fn() })
          : BatchRename()
      );
    }
    function labeled(label: string) {
      const match = render().find(
        (entry) => entry.type === "button" && entry.props.children === label
      );
      expect(match, label).toBeDefined();
      return match!.props;
    }
    async function prepare(count = 1, extraInput?: string) {
      const paths = Array.from({ length: count }, (_, index) => source(index + 1));
      if (extraInput) paths.push(extraInput);
      for (const path of paths) state.files.set(path, assSubtitle);
      if (isFont) {
        render();
        await state.onDrop!(paths);
      } else {
        state.renameFiles = {
          subtitlePaths: paths,
          subtitleNames: paths.map((path) => path.split("/").at(-1)!),
          videoPaths: Array.from({ length: count }, (_, index) =>
            inputPath(`video EP${(index + 1).toString().padStart(2, "0")}.mkv`)
          ),
          videoNames: Array.from(
            { length: count },
            (_, index) => `video EP${(index + 1).toString().padStart(2, "0")}.mkv`
          ),
        };
        render();
        // Seed the real pairing state with its mount effects; subsequent renders
        // keep the manual state, as React does while the selection is unchanged.
        for (const effect of state.effects) effect();
        if (isRename)
          render().find((entry) => entry.type === "input" && entry.props.value === "rename")!.props
            .onChange!();
      }
      expect(labeled(button).disabled).toBe(false);
    }

    it("creates the predicted output and preserves or moves the source as selected", async () => {
      await prepare();
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
      expect(state.files.get(output())).toContain("Hello");
      expect(state.files.get(source())).toBe(isRename ? undefined : assSubtitle);
      expect(state.ask).toHaveBeenCalledTimes(isRename ? 1 : 0);
    });

    if (isFont) {
      const sourceModal = () =>
        render().find((entry) => entry.type === FontSourceModal)!
          .props as unknown as ComponentProps<typeof FontSourceModal>;

      it("invalidates the previous font selection when a changed encoding would lose text", async () => {
        await prepare();
        state.readMetadata = { lossy: true };
        await encodingControls(render()).onChange("GBK");
        expect(state.lastReadEncoding).toBe("GBK");
        expect(
          render().some(
            (entry) =>
              entry.type === "button" && entry.props.children === button && !entry.props.disabled
          )
        ).toBe(false);
        expect(state.fontsFiles?.filePaths).toEqual([source()]);
        expect(state.attempts).toEqual([]);
        state.readMetadata = {};
        await encodingControls(render()).onChange("UTF-8");
        expect(labeled(button).disabled).toBe(false);
        await labeled(button).onClick!();
        expect(state.attempts).toHaveLength(1);
      });

      it.each(["ambiguousGuess", "inferredWithoutBom"] as const)(
        "keeps %s through source reanalysis",
        async (reason) => {
          state.readMetadata = { [reason]: true };
          await prepare();
          sourceModal().onRemoveSource("fixture");
          await vi.waitFor(() => expect(labeled(button).disabled).toBe(false));
          state.log.mockClear();
          await labeled(button).onClick!();
          expect(state.log).toHaveBeenCalledWith(
            reason === "ambiguousGuess" ? "msg_encoding_guess" : "msg_inferred_utf16",
            "warn"
          );
          expect(state.translations).toContainEqual({
            key: "msg_fonts_complete_partial",
            args: [1, 1, 1],
          });
          expect(state.log).not.toHaveBeenCalledWith("msg_fonts_complete", "success");
          expect(state.attempts).toHaveLength(1);
        }
      );

      it("blocks embedding immediately during removal, then embeds using the refreshed source index", async () => {
        state.sourceEnabled = true;
        await prepare(2);
        let finishSource!: () => void;
        state.sourceProbe = () =>
          new Promise<void>((done) => {
            finishSource = done;
          });
        const staleEmbed = labeled(button).onClick!;
        const staleRemove = sourceModal().onRemoveSource;
        staleRemove("fixture");
        staleRemove("fixture");
        await staleEmbed();
        expect(state.sourceMutations).toBe(1);
        expect(state.attempts).toEqual([]);
        expect(labeled(button).disabled).toBe(true);
        finishSource();
        await vi.waitFor(() => expect(labeled(button).disabled).toBe(false));
        await labeled(button).onClick!();
        expect(state.subsetPaths).toEqual(["/fonts/fixture.ttf", "/fonts/fixture.ttf"]);
        expect(state.attempts).toHaveLength(2);
      });

      it("keeps the same font sources for the whole embed batch and blocks stale source handlers", async () => {
        state.sourceEnabled = true;
        await prepare(2);
        const staleRemove = sourceModal().onRemoveSource;
        let finishSubset!: () => void;
        state.subsetProbe = () =>
          new Promise<void>((done) => {
            finishSubset = done;
          });
        const embedding = labeled(button).onClick!();
        await vi.waitFor(() => expect(finishSubset).toBeTypeOf("function"));
        staleRemove("fixture");
        expect(state.sourceMutations).toBe(0);
        state.subsetProbe = undefined;
        finishSubset();
        await embedding;
        expect(state.subsetPaths).toEqual(["/fonts/local.ttf", "/fonts/local.ttf"]);
        expect(state.attempts).toHaveLength(2);
        expect(labeled(button).disabled).toBe(false);
      });

      it("locks embedding during the modal picker or scan and releases it on cancellation", async () => {
        await prepare();
        const staleEmbed = labeled(button).onClick!;
        const modal = sourceModal();
        expect(modal.canStartMutation()).toBe(true);
        modal.onScanStateChange!(true);
        expect(modal.canStartMutation()).toBe(false);
        await staleEmbed();
        expect(state.attempts).toEqual([]);
        expect(labeled(button).disabled).toBe(true);
        modal.onScanStateChange!(false);
        expect(labeled(button).disabled).toBe(false);
        await labeled(button).onClick!();
        expect(state.attempts).toHaveLength(1);
      });

      it("releases the source lock after a native removal error", async () => {
        await prepare();
        state.sourceProbe = async () => {
          throw new Error("Removal failed");
        };
        sourceModal().onRemoveSource("fixture");
        await vi.waitFor(() => expect(state.log).toHaveBeenCalledWith("error_prefix", "error"));
        expect(labeled(button).disabled).toBe(false);
        expect(sourceModal().canStartMutation()).toBe(true);
        await labeled(button).onClick!();
        expect(state.attempts).toHaveLength(1);
      });

      it("keeps source mutations locked until an embedding cancellation settles", async () => {
        await prepare();
        const staleModal = sourceModal();
        let finishSubset!: () => void;
        state.subsetProbe = () =>
          new Promise<void>((done) => {
            finishSubset = done;
          });
        const embedding = labeled(button).onClick!();
        await vi.waitFor(() => expect(finishSubset).toBeTypeOf("function"));
        expect(staleModal.canStartMutation()).toBe(false);
        labeled("btn_cancel").onClick!();
        staleModal.onRemoveSource("fixture");
        expect(state.sourceMutations).toBe(0);
        finishSubset();
        await embedding;
        expect(state.attempts).toEqual([]);
        expect(sourceModal().canStartMutation()).toBe(true);
      });
    }

    it("only grants replacement to the existing output covered by acceptance", async () => {
      await prepare(2);
      state.files.set(output(), "approved old output");
      state.onWrite = (path) => {
        if (path === output()) state.files.set(output(2), "late file");
      };
      await labeled(button).onClick!();
      expect(state.ask).toHaveBeenCalledTimes(isRename ? 2 : 1);
      expect(state.ask.mock.calls.map(([, options]) => options.action)).toEqual(
        isRename ? ["rename", "overwrite"] : ["overwrite"]
      );
      expect(state.attempts).toEqual([
        { path: output(), overwrite: true },
        { path: output(2), overwrite: false },
      ]);
      expect(state.files.get(output())).toContain("Hello");
      expect(state.files.get(output(2))).toBe("late file");
      expect(state.files.get(source(2))).toBe(assSubtitle);
    });

    it.each([false, true])(
      "protects a source loaded in Style Edit (directory alias=%s)",
      async (alias) => {
        await prepare();
        const name = output().split("/").at(-1)!;
        const selected = alias ? inputPath(`style-alias/${name}`) : output();
        if (alias) state.aliases.set(output(), selected);
        state.styleFiles = { filePaths: [selected], fileNames: [name] };
        state.files.set(output(), assSubtitle);
        await labeled(button).onClick!();
        expect(state.attempts).toEqual([]);
        expect(state.files.get(output())).toBe(assSubtitle);
        expect(state.files.get(source())).toBe(assSubtitle);
        expect(state.ask).not.toHaveBeenCalled();
        state.styleFiles = null;
        await labeled(button).onClick!();
        expect(state.attempts).toEqual([{ path: output(), overwrite: true }]);
      }
    );

    it("keeps selected source bytes even when they match a projected destination", async () => {
      await prepare(1, output());
      await labeled(button).onClick!();
      expect(state.files.get(source())).toBe(assSubtitle);
      expect(state.files.get(output())).toBe(assSubtitle);
      expect(
        state.attempts.some((attempt) => attempt.path === source() || attempt.path === output())
      ).toBe(false);
      expect(state.ask).not.toHaveBeenCalled();
    });

    it("declining overwrite preserves the destination and returns to idle", async () => {
      await prepare();
      state.files.set(output(), "previous output");
      if (isRename) state.ask.mockResolvedValueOnce(true);
      state.ask.mockResolvedValue(false);
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([]);
      expect(state.files.get(output())).toBe("previous output");
      expect(state.files.get(source())).toBe(assSubtitle);
      expect(labeled(button).disabled).toBe(false);
    });

    it("blocks an existing alias of a selected source before asking about overwrite", async () => {
      await prepare();
      state.files.set(output(), assSubtitle);
      state.aliasConflicts = [output()];
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([]);
      expect(state.ask).not.toHaveBeenCalled();
      expect(state.files.get(source())).toBe(assSubtitle);
      expect(state.files.get(output())).toBe(assSubtitle);
      expect(labeled(button).disabled).toBe(false);
    });

    it("keeps unrelated batch outputs when one output aliases a selected source", async () => {
      await prepare(2);
      state.files.set(output(), assSubtitle);
      state.aliasConflicts = [output()];
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([{ path: output(2), overwrite: false }]);
      expect(state.ask).toHaveBeenCalledTimes(isRename ? 1 : 0);
      expect(state.files.get(source())).toBe(assSubtitle);
      expect(state.files.get(output())).toBe(assSubtitle);
      expect(state.files.get(output(2))).toContain("Hello");
    });

    it("shows busy controls before delayed preparation and cancels without a write", async () => {
      await prepare();
      let finishProbe!: () => void;
      state.conflictProbe = () =>
        new Promise<string[]>((resolveProbe) => {
          finishProbe = () => resolveProbe([]);
        });
      const pending = labeled(button).onClick!();
      expect(render().find((entry) => entry.props.title === "btn_clear_file")?.props.disabled).toBe(
        true
      );
      labeled("btn_cancel").onClick!();
      finishProbe();
      await pending;
      expect(state.attempts).toEqual([]);
      expect(state.ask).not.toHaveBeenCalled();
      expect(labeled(button).disabled).toBe(false);
    });

    it("honors Cancel while confirmation is pending even if the dialog later accepts", async () => {
      await prepare();
      state.files.set(output(), "previous output");
      let finishAsk: undefined | (() => void);
      state.ask.mockImplementation(
        () =>
          new Promise<boolean>((resolveAsk) => {
            finishAsk = () => resolveAsk(true);
          })
      );
      const pending = labeled(button).onClick!();
      await vi.waitFor(() => expect(finishAsk).toBeTypeOf("function"));
      expect(render().find((entry) => entry.props.title === "btn_clear_file")?.props.disabled).toBe(
        true
      );
      labeled("btn_cancel").onClick!();
      finishAsk!();
      await pending;
      expect(state.attempts).toEqual([]);
      expect(state.files.get(output())).toBe("previous output");
      expect(state.files.get(source())).toBe(assSubtitle);
      expect(labeled(button).disabled).toBe(false);
    });

    it("ignores a file picker that completes after the current batch starts", async () => {
      await prepare();
      const originalSelection = isFont ? state.fontsFiles : state.renameFiles;
      let finishPick!: (paths: string[]) => void;
      state.open.mockImplementation(
        () =>
          new Promise<string[]>((resolvePick) => {
            finishPick = resolvePick;
          })
      );
      const pendingPick = labeled(isFont ? "btn_select_files" : "btn_select_rename_inputs")
        .onClick!();
      await labeled(button).onClick!();
      finishPick([inputPath("later EP09.ass")]);
      await pendingPick;
      if (isFont) expect(state.fontsFiles).toBe(originalSelection);
      else expect(state.renameFiles?.subtitlePaths).toEqual([isRename ? output() : source()]);
      expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
    });

    it("ignores a pending output-directory pick after starting with the accepted directory", async () => {
      await prepare();
      const initialDirectory = inputPath("accepted-output");
      render().find(
        (entry) =>
          entry.type === "input" && entry.props.value === (isFont ? "chosen_dir" : "copy_to_chosen")
      )!.props.onChange!();
      state.open.mockResolvedValueOnce(initialDirectory);
      await labeled("btn_pick_chosen_dir").onClick!();
      let finishPick!: (path: string) => void;
      state.open.mockImplementation(
        () =>
          new Promise<string>((resolvePick) => {
            finishPick = resolvePick;
          })
      );
      const pendingPick = labeled("btn_pick_chosen_dir").onClick!();
      await labeled(button).onClick!();
      finishPick(inputPath("later-output"));
      await pendingPick;
      await labeled(button).onClick!();
      const expectedPath = `${initialDirectory}/${output().split("/").at(-1)!}`;
      expect(state.attempts).toEqual([
        { path: expectedPath, overwrite: false },
        { path: expectedPath, overwrite: true },
      ]);
      expect(state.files.get(source())).toBe(assSubtitle);
    });
  }
);

describe.each([
  {
    name: "Time Shift",
    component: TimingShift,
    button: "btn_save",
    batchButton: "btn_save_all",
    suffix: ".shifted.srt",
  },
  {
    name: "HDR Convert",
    component: HdrConvert,
    button: "btn_convert",
    batchButton: "btn_convert",
    suffix: ".hdr.ass",
  },
])("$name write preparation", ({ component, button, batchButton, suffix }) => {
  function render() {
    state.cursor = 0;
    return elements(component());
  }
  function labeled(label: string) {
    const match = render().find(
      (entry) => entry.type === "button" && entry.props.children === label
    );
    expect(match, label).toBeDefined();
    return match!.props;
  }
  const output = (stem = "episode") => inputPath(stem + suffix);

  it("refuses to overwrite a destination when input decoding loses text", async () => {
    state.files.set(output(), "previous output");
    state.readMetadata = { lossy: true };
    await labeled(button).onClick!();
    expect(state.attempts).toEqual([]);
    expect(state.files.get(output())).toBe("previous output");
    expect(state.translations.some((item) => item.key === "msg_encoding_refused")).toBe(true);
  });

  if (component === TimingShift) {
    it("keeps the old timing preview and decoder together if a new choice fails", async () => {
      state.hdrFiles = null;
      state.readProbe = async () => {
        throw new Error("Conflicting byte-order mark");
      };
      await encodingControls(render()).onChange("GBK");
      expect(encodingControls(render()).value).toBe("auto");
      expect(state.setTimingFiles).not.toHaveBeenCalled();
      expect(state.log).toHaveBeenCalledWith("error_prefix", "error");
      expect(state.attempts).toEqual([]);
    });
  }

  it("uses the selected encoding for export", async () => {
    // A real file belongs to only one tab. The shared fixture defaults to both.
    if (component === TimingShift) state.hdrFiles = null;
    else state.timingFiles = null;
    await encodingControls(render()).onChange("GBK");
    expect(encodingControls(render()).value).toBe("GBK");
    state.lastReadEncoding = undefined;
    await labeled(button).onClick!();
    expect(state.lastReadEncoding).toBe("GBK");
    expect(state.attempts).toHaveLength(1);
  });

  it.each(["ambiguousGuess", "inferredWithoutBom"] as const)(
    "reports %s once per written file",
    async (reason) => {
      state.readMetadata = { [reason]: true };
      await labeled(button).onClick!();
      expect(state.log).toHaveBeenCalledWith(
        reason === "ambiguousGuess" ? "msg_encoding_guess" : "msg_inferred_utf16",
        "warn"
      );
      expect(state.translations).toContainEqual({ key: "msg_complete_warnings", args: [1, 1, 1] });
      expect(state.attempts).toHaveLength(1);
    }
  );

  it("writes a new output exclusively and preserves its input", async () => {
    await labeled(button).onClick!();
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
    expect(state.files.get(output())).not.toBe(subtitle);
    expect(state.files.get(state.paths[0]!)).toBe(subtitle);
    expect(state.ask).not.toHaveBeenCalled();
  });

  it("allows replacement of an ordinary output only after acceptance", async () => {
    state.files.set(output(), "previous output");
    await labeled(button).onClick!();
    expect(state.ask).toHaveBeenCalledOnce();
    expect(state.ask).toHaveBeenCalledWith(
      "msg_overwrite_confirm",
      expect.objectContaining({ action: "overwrite", signal: expect.any(AbortSignal) })
    );
    expect(state.attempts).toEqual([{ path: output(), overwrite: true }]);
    expect(state.files.get(output())).not.toBe("previous output");
  });

  it.each([false, true])(
    "protects a source loaded in Batch Rename (directory alias=%s)",
    async (alias) => {
      const name = output().split("/").at(-1)!;
      const selected = alias ? inputPath(`rename-alias/${name}`) : output();
      if (alias) state.aliases.set(output(), selected);
      state.renameFiles = {
        subtitlePaths: [selected],
        subtitleNames: [name],
        videoPaths: [],
        videoNames: [],
      };
      state.files.set(output(), subtitle);
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([]);
      expect(state.files.get(output())).toBe(subtitle);
      expect(state.files.get(state.paths[0]!)).toBe(subtitle);
      expect(state.ask).not.toHaveBeenCalled();
      state.renameFiles = null;
      await labeled(button).onClick!();
      expect(state.attempts).toEqual([{ path: output(), overwrite: true }]);
    }
  );

  it("preserves every selected source even with overwrite accepted", async () => {
    state.paths.push(output());
    state.files.set(output(), subtitle);
    await labeled(batchButton).onClick!();
    for (const path of state.paths) expect(state.files.get(path)).toBe(subtitle);
    expect(state.attempts.some((attempt) => state.paths.includes(attempt.path))).toBe(false);
    expect(state.ask).not.toHaveBeenCalled();
  });

  it("does not grant a late destination permission when another output was approved", async () => {
    const secondInput = inputPath("second.srt");
    state.paths.push(secondInput);
    state.files.set(secondInput, subtitle);
    state.files.set(output(), "approved old output");
    state.onRead = (path) => {
      if (path === secondInput) state.files.set(output("second"), "late file");
    };
    await labeled(batchButton).onClick!();
    expect(state.ask).toHaveBeenCalledOnce();
    expect(state.attempts).toEqual([
      { path: output(), overwrite: true },
      { path: output("second"), overwrite: false },
    ]);
    expect(state.files.get(output("second"))).toBe("late file");
  });

  it("declining overwrite preserves the destination and restores the idle controls", async () => {
    state.files.set(output(), "previous output");
    state.ask.mockResolvedValue(false);
    await labeled(button).onClick!();
    expect(state.attempts).toEqual([]);
    expect(state.files.get(output())).toBe("previous output");
    expect(labeled(button).disabled).toBe(false);
  });

  it("ignores a file picker that returns after the current batch begins", async () => {
    let finishPick!: (paths: string[]) => void;
    state.open.mockImplementation(
      () =>
        new Promise<string[]>((resolvePick) => {
          finishPick = resolvePick;
        })
    );
    const pendingPick = labeled("btn_select_files").onClick!();
    await labeled(button).onClick!();
    finishPick([inputPath("later.srt")]);
    await pendingPick;
    expect(state.setHdrFiles).not.toHaveBeenCalled();
    expect(state.setTimingFiles).not.toHaveBeenCalled();
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
  });

  it("disables Clear during delayed preparation and allows Cancel to stop the accepted operation", async () => {
    let finishProbe!: () => void;
    state.conflictProbe = () =>
      new Promise<string[]>((resolveProbe) => {
        finishProbe = () => resolveProbe([]);
      });
    const pending = labeled(button).onClick!();
    const clear = render().find((entry) => entry.props.title === "btn_clear_file");
    expect(clear?.props.disabled).toBe(true);
    labeled("btn_cancel").onClick!();
    finishProbe();
    await pending;
    expect(state.attempts).toEqual([]);
    expect(state.ask).not.toHaveBeenCalled();
    expect(labeled(button).disabled).toBe(false);
  });
});

it("ignores Timing's initial file read if saving starts before that read returns", async () => {
  const later = inputPath("later.srt");
  state.files.set(later, subtitle);
  state.open.mockResolvedValueOnce([later]);
  let finishRead!: () => void;
  let markReadStarted!: () => void;
  const readStarted = new Promise<void>((resolveRead) => {
    markReadStarted = resolveRead;
  });
  state.readProbe = (path) =>
    path === later
      ? new Promise<void>((resolveRead) => {
          finishRead = resolveRead;
          markReadStarted();
        })
      : Promise.resolve();
  function labeled(label: string) {
    state.cursor = 0;
    const match = elements(TimingShift()).find(
      (entry) => entry.type === "button" && entry.props.children === label
    );
    expect(match, label).toBeDefined();
    return match!.props;
  }
  const pendingPick = labeled("btn_select_files").onClick!();
  await readStarted;
  await labeled("btn_save").onClick!();
  finishRead();
  await pendingPick;
  expect(state.setTimingFiles).not.toHaveBeenCalled();
  expect(state.attempts).toEqual([{ path: inputPath("episode.shifted.srt"), overwrite: false }]);
});

it("loads a JSON timing map in TimingShift and exports shifted batch outputs", async () => {
  const mapPath = inputPath("rules.json");
  state.files.set(
    mapPath,
    JSON.stringify({
      rules: [{ start: "00:00:00.000", end: "00:00:05.000", offset: "+1.5s", label: "opening" }],
    })
  );
  function renderTiming() {
    state.cursor = 0;
    state.effects = [];
    return elements(TimingShift());
  }
  function labeled(label: string) {
    const match = renderTiming().find(
      (entry) => entry.type === "button" && entry.props.children === label
    );
    expect(match, label).toBeDefined();
    return match!.props;
  }

  renderTiming().find((entry) => entry.type === "input" && entry.props.value === "map")!.props
    .onChange!();
  expect(labeled("btn_save").disabled).toBe(true);

  state.open.mockResolvedValueOnce(mapPath);
  await labeled("btn_select_timing_map").onClick!();
  expect(labeled("btn_save").disabled).toBe(false);

  await labeled("btn_save").onClick!();
  expect(state.attempts).toEqual([{ path: inputPath("episode.shifted.srt"), overwrite: false }]);
  expect(state.files.get(inputPath("episode.shifted.srt"))).toContain(
    "00:00:02,500 --> 00:00:03,500"
  );
});

describe("partial batch failure status and style controls", () => {
  it.each([
    {
      tab: "hdr" as const,
      component: HdrConvert,
      button: "btn_convert",
      partialKey: "status_hdr_partial",
      outSuffix: ".hdr.ass",
    },
    {
      tab: "timing" as const,
      component: TimingShift,
      button: "btn_save_all",
      partialKey: "status_timing_partial",
      outSuffix: ".shifted.srt",
    },
  ])(
    "reports partial status instead of false done when one file in $tab batch fails",
    async ({ tab, component, button, partialKey, outSuffix }) => {
      const okPath = inputPath("ok.srt");
      const missingPath = inputPath("missing.srt");
      state.paths = [okPath, missingPath];
      state.files = new Map([[okPath, subtitle]]);
      function renderTab() {
        state.cursor = 0;
        state.effects = [];
        return elements(component());
      }
      const runBtn = renderTab().find(
        (entry) => entry.type === "button" && entry.props.children === button
      )!;
      await runBtn.props.onClick!();
      renderTab();
      expect(state.attempts).toEqual([{ path: inputPath(`ok${outSuffix}`), overwrite: false }]);
      expect(state.statuses[tab]).toEqual({ kind: "pending", message: partialKey });
      expect(state.translations).toContainEqual({
        key: "msg_complete_warnings",
        args: [1, 2, 1],
      });
    }
  );

  it("blocks an over-peak HLG conversion and keeps the original PQ choice on switching back", async () => {
    function control(id: string) {
      state.cursor = 0;
      return elements(HdrConvert()).find(
        (entry) => entry.props.id === id || entry.props.children === id
      )!.props;
    }
    control("hdr-brightness-input").onChange!("4000");
    expect(control("btn_convert").disabled).toBe(false);
    control("hdr-eotf-select").onChange!({ target: { value: "HLG" } });
    expect(control("hdr-brightness-input").value).toBe("4000");
    expect(control("hdr-brightness-hint").children).toBe("msg_invalid_brightness");
    expect(control("btn_convert").disabled).toBe(true);
    await control("btn_convert").onClick!();
    expect(state.attempts).toEqual([]);
    control("hdr-eotf-select").onChange!({ target: { value: "PQ" } });
    expect(control("hdr-brightness-input").value).toBe("4000");
    expect(control("btn_convert").disabled).toBe(false);
    control("hdr-eotf-select").onChange!({ target: { value: "HLG" } });
    control("hdr-brightness-input").onChange!("1001");
    expect(control("btn_convert").disabled).toBe(true);
    control("hdr-brightness-input").onChange!("1000");
    await control("btn_convert").onClick!();
    expect(state.attempts).toHaveLength(1);
  });

  it("keeps the HDR custom font input mounted when typing a preset prefix like Arial", () => {
    function renderHdr() {
      state.cursor = 0;
      state.effects = [];
      return elements(HdrConvert());
    }
    // Expand Style Settings panel
    const styleToggle = renderHdr().find(
      (entry) =>
        entry.type === "button" &&
        Array.isArray(entry.props.children) &&
        entry.props.children.includes("style_settings")
    )!;
    styleToggle.props.onClick!();

    const fontSelect = renderHdr().find(
      (entry) => entry.type === "select" && entry.props.id === "hdr-style-font"
    )!;
    fontSelect.props.onChange!({ target: { value: "__custom" } });

    const customInput = renderHdr().find(
      (entry) => entry.type === "input" && entry.props.id === "hdr-style-custom-font"
    );
    expect(customInput).toBeDefined();
    // Typing "Arial" (an exact preset name) on the way to "Arial Narrow" must not unmount the input!
    customInput!.props.onChange!({ target: { value: "Arial" } });
    const afterPresetPrefix = renderHdr().find(
      (entry) => entry.type === "input" && entry.props.id === "hdr-style-custom-font"
    );
    expect(afterPresetPrefix).toBeDefined();
    expect(afterPresetPrefix!.props.value).toBe("Arial");
  });
});

describe("Style Edit write preparation", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    return () => {
      vi.unstubAllGlobals();
    };
  });

  const source = (n = 1) => inputPath(`style-ep${n}.ass`);
  const output = (n = 1) => inputPath(`style-ep${n}.styled.ass`);

  function renderStyle() {
    state.cursor = 0;
    state.effects = [];
    const tree = elements(StyleEdit());
    const previews = tree.filter((entry) => entry.type === PreviewTable);
    return [...tree, ...previews.flatMap((preview) => elements(preview.props.title))];
  }

  function labeled(label: string) {
    const match = renderStyle().find(
      (entry) =>
        entry.type === "button" &&
        (entry.props.children === label ||
          (Array.isArray(entry.props.children) && entry.props.children.includes(label)))
    );
    expect(match, label).toBeDefined();
    return match!.props;
  }

  async function prepareStyle(count = 1) {
    const paths = Array.from({ length: count }, (_, idx) => source(idx + 1));
    for (const p of paths) state.files.set(p, assSubtitle);
    renderStyle();
    await state.onDrop!(paths);
    // Enable "Change font family" and enter "Microsoft YaHei"
    const checkboxes = renderStyle().filter(
      (entry) => entry.type === "input" && entry.props.type === "checkbox"
    );
    checkboxes[0]!.props.onChange!({ target: { checked: true } });
    const targetInput = renderStyle().find(
      (entry) => entry.type === "input" && entry.props.id === "style-target-family"
    )!;
    targetInput.props.onChange!({ target: { value: "Microsoft YaHei" } });
    renderStyle();
    for (const effect of state.effects) effect();
    expect(labeled("style_apply").disabled).toBe(false);
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
  }

  function applySelection() {
    expect(labeled("style_apply").disabled).toBe(false);
    labeled("style_apply").onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
    expect(labeled("style_apply").disabled).toBe(true);
  }

  function replaceOriginals() {
    renderStyle().find((entry) => entry.props.id === "style-replace")!.props.onChange!({
      target: { checked: true },
    });
  }

  function backupCheckbox() {
    return renderStyle().find((entry) => entry.props.id === "style-backup")?.props;
  }

  function setBackup(checked: boolean) {
    backupCheckbox()!.onChange!({ target: { checked } });
  }

  const originalA = assSubtitle
    .replace("Bold, Italic", "OutlineColour, Outline")
    .replace("Fixture,20,0,0", "Fixture,20,&H7F001122,1");
  const originalB = originalA.replace("Fixture,20,&H7F001122,1", "Other,42,&HFF123456,3");

  async function openExisting(second = originalB) {
    state.files.set(source(), originalA);
    state.files.set(source(2), second);
    renderStyle();
    await state.onDrop!([source(), source(2)]);
    labeled("style_edit_existing").onClick!();
  }

  function existingProps() {
    return renderStyle().find((entry) => entry.type === ExistingStyleDialog)!
      .props as unknown as ComponentProps<typeof ExistingStyleDialog>;
  }

  function dialogControls() {
    const nodes = elements(ExistingStyleDialog(existingProps()));
    return {
      input: (id: string) => nodes.find((entry) => entry.props.id === id)!.props,
      apply: nodes.find(
        (entry) => entry.type === "button" && entry.props.children === "style_apply"
      )!.props,
      all: nodes.find((entry) => entry.props.type === "checkbox")?.props,
      color: nodes.find((entry) => entry.props.type === "color")?.props,
      cancel: nodes.find(
        (entry) => entry.type === "button" && entry.props.children === "btn_cancel"
      )!.props,
      reset: nodes.find(
        (entry) => entry.type === "button" && entry.props.children === "style_existing_reset"
      )!.props,
    };
  }

  it("opens the exact style clicked directly in the preview before choosing any operation", async () => {
    state.files.set(source(), originalA);
    state.files.set(source(2), originalB);
    renderStyle();
    await state.onDrop!([source(), source(2)]);
    const preview = renderStyle().find((entry) => entry.type === PreviewTable)!
      .props as unknown as PreviewTableProps<StylePreviewRow>;
    expect(preview.rows.map((row) => row.willChange)).toEqual([false, false]);
    const column = preview.columns.find((column) => column.key === "style")!;
    const button = elements(column.render(preview.rows[1]!, 1)).find(
      (entry) => entry.type === "button"
    )!;
    button.props.onClick!();
    expect(dialogControls().input("existing-Fontname").value).toBe("Other");
    expect(dialogControls().input("existing-Outline").value).toBe("3");
    expect(dialogControls().apply.disabled).toBe(true);
    expect(state.attempts).toEqual([]);
  });

  it("loads the chosen row without a preset, guards the draft and saves only that row by default", async () => {
    await openExisting();
    expect(dialogControls().input("existing-Fontname").value).toBe("Fixture");
    expect(dialogControls().apply.disabled).toBe(true);
    dialogControls().input("existing-source").onChange!({ target: { selectedIndex: 1 } });
    expect(dialogControls().input("existing-Fontname").value).toBe("Other");
    expect(dialogControls().all?.checked).toBe(false);
    dialogControls().input("existing-Fontname").onChange!({ target: { value: "Bad,Name" } });
    expect(dialogControls().apply.disabled).toBe(true);
    expect(dialogControls().input("existing-source").disabled).toBe(true);
    dialogControls().reset.onClick!();
    expect(dialogControls().input("existing-Fontname").value).toBe("Other");
    const width = (value: string) =>
      dialogControls().input("existing-Outline").onChange!({ target: { value } });
    width("5");
    expect(dialogControls().apply.disabled).toBe(false);
    width("3");
    expect(dialogControls().apply.disabled).toBe(true);
    width("2.5");
    dialogControls().apply.onClick!();
    expect(state.attempts).toEqual([]);
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.has(output())).toBe(false);
    expect(state.files.get(output(2))).toBe(originalB.replace("&HFF123456,3", "&HFF123456,2.5"));
  });

  it("uses the picker in RGB order, keeps the starting alpha and applies only changed fields to same-name rows", async () => {
    await openExisting();
    expect(dialogControls().color?.value).toBe("#221100");
    dialogControls().color!.onChange!({ target: { value: "#abcdef" } });
    expect(dialogControls().input("existing-OutlineColour").value).toBe("&H7FEFCDAB");
    dialogControls().all!.onChange!({ target: { checked: true } });
    dialogControls().apply.onClick!();
    expect(state.attempts).toEqual([]);
    expect(labeled("style_undo").disabled).toBe(false);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(output())).toBe(originalA.replace("&H7F001122", "&H7FEFCDAB"));
    expect(state.files.get(output(2))).toBe(originalB.replace("&HFF123456", "&H7FEFCDAB"));
    expect(state.files.get(source())).toBe(originalA);
    expect(state.files.get(source(2))).toBe(originalB);
  });

  it("keeps all files unstaged on a missing target property and can retry on just the source", async () => {
    await openExisting(assSubtitle);
    dialogControls().input("existing-Outline").onChange!({ target: { value: "3" } });
    dialogControls().all!.onChange!({ target: { checked: true } });
    dialogControls().apply.onClick!();
    expect(state.translations.some((item) => item.key === "style_existing_missing")).toBe(true);
    expect(existingProps().style.sources[0]!.read().Outline).toBe("1");
    dialogControls().all!.onChange!({ target: { checked: false } });
    dialogControls().apply.onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
    labeled("style_undo").onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
    expect(state.attempts).toEqual([]);
  });

  it("cancels the single-row dialog without changing earlier staged edits", async () => {
    await prepareStyle();
    applySelection();
    labeled("style_edit_existing").onClick!();
    expect(dialogControls().all).toBeUndefined();
    expect(dialogControls().input("existing-Fontname").value).toBe("Microsoft YaHei");
    dialogControls().input("existing-Fontname").onChange!({ target: { value: "Discarded" } });
    dialogControls().cancel.onClick!();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(output())).toBe(assSubtitle.replace("Fixture", "Microsoft YaHei"));
  });

  it("previews and writes only checked ASS properties without leaking quick edits", async () => {
    const input = assSubtitle.replace("Bold, Italic", "Outline, Italic");
    state.files.set(source(), input);
    renderStyle();
    await state.onDrop!([source()]);
    renderStyle().find((entry) => entry.type === "input" && entry.props.type === "checkbox")!.props
      .onChange!({ target: { checked: true } });
    renderStyle().find((entry) => entry.props.id === "style-target-family")!.props.onChange!({
      target: { value: "Quick only" },
    });
    labeled("style_advanced").onClick!();
    const controls = () =>
      renderStyle().find((entry) => entry.type === AdvancedStyle)!
        .props as unknown as ComponentProps<typeof AdvancedStyle>;
    controls().onChange({ line: "Style: invalid", fields: ["Outline"] });
    expect(labeled("style_apply").disabled).toBe(true);
    controls().onChange({ line: EXAMPLE_STYLE, fields: ["Outline"] });
    renderStyle();
    for (const effect of state.effects) effect();
    expect(labeled("style_apply").disabled).toBe(false);
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
    expect(state.files.get(output())).toBe(input.replace("Fixture,20,0,0", "Fixture,20,2,0"));
    expect(state.files.get(source())).toBe(input);
  });

  it("keeps excluded rows unchecked across matching and incompatible previews", async () => {
    state.files.set(source(), assSubtitle.replace("Bold, Italic", "Outline, Italic"));
    renderStyle();
    await state.onDrop!([source()]);
    labeled("style_advanced").onClick!();
    function setWidth(value: string, field: "Outline" | "Shadow" = "Outline") {
      const props = renderStyle().find((entry) => entry.type === AdvancedStyle)!
        .props as unknown as ComponentProps<typeof AdvancedStyle>;
      const line = EXAMPLE_STYLE.split(",").with(16, value).join(",");
      props.onChange({ line, fields: [field] });
      renderStyle();
      for (const effect of state.effects) effect();
    }
    setWidth("3");
    expect(labeled("style_apply").disabled).toBe(false);
    labeled("style_clear_selection").onClick!();
    setWidth("0");
    setWidth("4");
    expect(labeled("style_apply").disabled).toBe(true);
    setWidth("4", "Shadow");
    setWidth("4");
    expect(labeled("style_apply").disabled).toBe(true);
    labeled("style_select_all").onClick!();
    expect(labeled("style_apply").disabled).toBe(false);
  });

  it("blocks a stale write callback while rebuilding the style preview", async () => {
    await prepareStyle();
    applySelection();
    const staleWrite = labeled("btn_write_style_edits").onClick!;
    labeled("style_undo").onClick!();
    let finish!: () => void;
    state.readProbe = () =>
      new Promise<void>((resolveRead) => {
        finish = resolveRead;
      });
    const pending = encodingControls(renderStyle()).onChange("GBK");
    await staleWrite();
    expect(state.attempts).toEqual([]);
    finish();
    await pending;
    expect(encodingControls(renderStyle()).value).toBe("GBK");
  });

  it("keeps a failed encoding change from writing the old style preview", async () => {
    await prepareStyle();
    state.readMetadata = { lossy: true };
    await encodingControls(renderStyle()).onChange("UTF-8");
    expect(state.lastReadEncoding).toBe("UTF-8");
    expect(labeled("style_apply").disabled).toBe(true);
    expect(state.styleFiles?.filePaths).toEqual([source()]);
    expect(state.attempts).toEqual([]);
  });

  it("re-reads the style preview and forwards input and output choices to the protected writer", async () => {
    await prepareStyle();
    await encodingControls(renderStyle()).onChange("GBK");
    expect(state.lastReadEncoding).toBe("GBK");
    encodingControls(renderStyle()).onUtf8OutputChange!(true);
    renderStyle();
    for (const effect of state.effects) effect();
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.lastWriteOptions).toEqual({ inputEncoding: "GBK", utf8Output: true });
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
  });

  it("writes a .styled.ass sibling exclusively and preserves the source", async () => {
    await prepareStyle();
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
    expect(state.files.get(output())).toContain("Microsoft YaHei");
    expect(state.files.get(source())).toBe(assSubtitle);
    renderStyle();
    expect(state.statuses.style).toEqual({ kind: "done", message: "status_style_done" });
  });

  it("refuses to write when a .styled output already exists without prompting to overwrite", async () => {
    await prepareStyle();
    state.files.set(output(), "existing styled file");
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.attempts).toEqual([]);
    expect(state.ask).not.toHaveBeenCalled();
    expect(state.files.get(output())).toBe("existing styled file");
  });

  it.each([false, true])(
    "blocks writing when .styled output conflicts with a loaded input in another tab (alias=%s)",
    async (alias) => {
      await prepareStyle();
      const outName = output().split("/").at(-1)!;
      const loadedOther = alias ? inputPath(`fonts-alias/${outName}`) : output();
      if (alias) state.aliases.set(output(), loadedOther);
      state.fontsFiles = { filePaths: [loadedOther], fileNames: [outName], firstFileContent: "" };
      applySelection();
      await labeled("btn_write_style_edits").onClick!();
      expect(state.attempts).toEqual([]);
      expect(state.translations.some((item) => item.key === "msg_style_input_conflict")).toBe(true);
    }
  );

  it("ignores an open file picker that resolves after writing starts", async () => {
    await prepareStyle();
    const originalStyleFiles = state.styleFiles;
    let finishPick!: (paths: string[]) => void;
    state.open.mockImplementation(
      () =>
        new Promise<string[]>((resolvePick) => {
          finishPick = resolvePick;
        })
    );
    const pendingPick = labeled("btn_select_files").onClick!();
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    finishPick([inputPath("late.ass")]);
    await pendingPick;
    expect(state.styleFiles).toBe(originalStyleFiles);
    expect(state.attempts).toEqual([{ path: output(), overwrite: false }]);
  });

  it("disables Clear during delayed conflict probing and honors Cancel before writing", async () => {
    await prepareStyle();
    let finishProbe!: () => void;
    state.conflictProbe = () =>
      new Promise<string[]>((resolveProbe) => {
        finishProbe = () => resolveProbe([]);
      });
    applySelection();
    const pending = labeled("btn_write_style_edits").onClick!();
    expect(
      renderStyle().find((entry) => entry.props.title === "btn_clear_file")?.props.disabled
    ).toBe(true);
    labeled("btn_cancel").onClick!();
    finishProbe();
    await pending;
    expect(state.attempts).toEqual([]);
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
  });

  it("applies two different presets across 24 bilingual episodes, with one write per episode", async () => {
    const paths = Array.from({ length: 24 }, (_, i) => source(i + 1));
    const input = assSubtitle
      .replace(
        "Style: Default,Fixture,20,0,0",
        ["OP", "中文", "English", "ED", "english"]
          .map((name) => `Style: ${name},Fixture,20,0,0`)
          .join("\n")
      )
      .replace("Default,Hello", "中文,{\\fnFixture}Hello");
    for (const path of paths) state.files.set(path, input);
    renderStyle();
    await state.onDrop!(paths);
    const only = (index: number) =>
      renderStyle().filter(
        (entry) => entry.type === "button" && entry.props.children === "style_only"
      )[index]!.props.onClick!();
    only(1);
    labeled("style_advanced").onClick!();
    const preset = (family: string) => {
      const controls = renderStyle().find((entry) => entry.type === AdvancedStyle)!
        .props as unknown as ComponentProps<typeof AdvancedStyle>;
      controls.onChange({
        line: EXAMPLE_STYLE.split(",").with(1, family).join(","),
        fields: ["Fontname"],
      });
    };
    preset("Chinese face");
    applySelection();
    expect(encodingControls(renderStyle()).inputLocked).toBe(true);
    expect(encodingControls(renderStyle()).disabled).toBe(false);
    preset("English face");
    only(2);
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
    applySelection();
    expect(state.attempts).toEqual([]);
    const review = renderStyle().filter((entry) => entry.type === PreviewTable)[1]!.props as {
      rows: unknown[];
    };
    expect(review.rows).toHaveLength(48);
    labeled("style_undo").onClick!();
    const afterUndo = renderStyle().filter((entry) => entry.type === PreviewTable)[1]!.props as {
      rows: unknown[];
    };
    expect(afterUndo.rows).toHaveLength(24);
    only(2);
    applySelection();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.attempts).toHaveLength(24);
    for (let i = 1; i <= 24; i++) {
      expect(state.files.get(source(i))).toBe(input);
      expect(state.files.get(output(i))).toBe(
        input
          .replace("中文,Fixture", "中文,Chinese face")
          .replace("English,Fixture", "English,English face")
      );
    }
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
  });

  it("can uncheck and recheck all instances, and keeps edits until discard is confirmed", async () => {
    await prepareStyle(2);
    const group = () =>
      renderStyle().find(
        (entry) =>
          entry.type === "input" &&
          (entry.props as { "aria-label"?: string })["aria-label"] === "style_group_check"
      )!.props;
    group().onChange!({ target: { checked: false } });
    expect(labeled("style_apply").disabled).toBe(true);
    group().onChange!({ target: { checked: true } });
    applySelection();
    state.ask.mockResolvedValueOnce(false);
    await labeled("style_discard").onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
    await labeled("style_discard").onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
    expect(labeled("style_undo").disabled).toBe(true);
    expect(state.attempts).toEqual([]);
  });

  it("blocks writing earlier edits while a newly selected group has an invalid preset", async () => {
    await prepareStyle();
    applySelection();
    labeled("style_select_all").onClick!();
    labeled("style_advanced").onClick!();
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.attempts).toEqual([]);
    labeled("style_clear_selection").onClick!();
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(output())).toContain("Microsoft YaHei");
  });

  it("keeps only the last 20 undo steps without dropping earlier applied edits", async () => {
    await prepareStyle();
    applySelection();
    for (let i = 0; i < 20; i++) {
      renderStyle().find((entry) => entry.props.id === "style-target-family")!.props.onChange!({
        target: { value: `Font ${i}` },
      });
      labeled("style_select_all").onClick!();
      applySelection();
    }
    for (let i = 0; i < 20; i++) {
      expect(labeled("style_undo").disabled).toBe(false);
      labeled("style_undo").onClick!();
    }
    expect(labeled("style_undo").disabled).toBe(true);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(output())).toBe(assSubtitle.replace("Fixture", "Microsoft YaHei"));
  });

  it("confirms replacement without backups by default and never probes or touches old backups", async () => {
    await prepareStyle(2);
    applySelection();
    expect(backupCheckbox()).toBeUndefined();
    replaceOriginals();
    expect(backupCheckbox()?.checked).toBe(false);
    state.files.set(source(2) + ".bak", "older backup");
    const probe = vi.fn(async () => true);
    state.probe = probe;
    state.ask.mockResolvedValueOnce(false);
    const pending = labeled("btn_write_style_edits").onClick!();
    expect(backupCheckbox()?.disabled).toBe(true);
    await pending;
    expect(state.ask).toHaveBeenCalledWith(
      ["style_confirm_replace_without_backup", "", source(), source(2)].join("\n"),
      expect.objectContaining({ action: "overwrite" })
    );
    expect(state.attempts).toEqual([]);
    expect(state.files.get(source())).toBe(assSubtitle);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.ask).toHaveBeenCalledTimes(2);
    expect(probe).not.toHaveBeenCalled();
    expect(state.files.get(source())).toContain("Microsoft YaHei");
    expect(state.files.get(source(2))).toContain("Microsoft YaHei");
    expect(state.files.has(source() + ".bak")).toBe(false);
    expect(state.files.get(source(2) + ".bak")).toBe("older backup");
    expect(state.log).not.toHaveBeenCalledWith("style_backup_created", "info");
    expect(state.styleFiles).toBeNull();
  });

  it("remembers the backup preference across restarts but never remembers overwrite consent", async () => {
    await prepareStyle();
    for (const enabled of [true, false]) {
      replaceOriginals();
      setBackup(enabled);
      state.values = [];
      state.styleFiles = null;
      await prepareStyle();
      expect(renderStyle().find((entry) => entry.props.id === "style-replace")!.props.checked).toBe(
        false
      );
      expect(backupCheckbox()).toBeUndefined();
      replaceOriginals();
      expect(backupCheckbox()?.checked).toBe(enabled);
    }
  });

  it("keeps the selected backup option for the session if preferences are unavailable", async () => {
    vi.stubGlobal("localStorage", undefined);
    await prepareStyle();
    applySelection();
    replaceOriginals();
    expect(backupCheckbox()?.checked).toBe(false);
    setBackup(true);
    expect(state.log).toHaveBeenCalledWith("style_backup_session_only", "warn");
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(source() + ".bak")).toBe(assSubtitle);
  });

  it("refuses the entire backup batch before confirmation when even one backup exists", async () => {
    await prepareStyle(2);
    applySelection();
    replaceOriginals();
    setBackup(true);
    state.files.set(source(2) + ".bak", "older backup");
    await labeled("btn_write_style_edits").onClick!();
    expect(state.ask).not.toHaveBeenCalled();
    expect(state.attempts).toEqual([]);
    expect(state.files.get(source(2) + ".bak")).toBe("older backup");
  });

  it("protects another tab's alias of a replacement target before confirming", async () => {
    await prepareStyle();
    applySelection();
    replaceOriginals();
    const alias = inputPath("alias/input.ass");
    state.aliases.set(alias, source());
    state.fontsFiles = { filePaths: [alias], fileNames: ["input.ass"], firstFileContent: "" };
    await labeled("btn_write_style_edits").onClick!();
    expect(state.ask).not.toHaveBeenCalled();
    expect(state.attempts).toEqual([]);
    expect(state.translations.some((item) => item.key === "msg_style_input_conflict")).toBe(true);
  });

  it("requires confirmation to replace, saves originals, then drops stale revisions", async () => {
    await prepareStyle(2);
    applySelection();
    replaceOriginals();
    setBackup(true);
    state.ask.mockResolvedValueOnce(false);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.ask).toHaveBeenCalledWith(
      ["style_confirm_replace", "", source(), source(2)].join("\n"),
      expect.objectContaining({ action: "overwrite" })
    );
    expect(state.attempts).toEqual([]);
    expect(state.files.has(source() + ".bak")).toBe(false);
    await labeled("btn_write_style_edits").onClick!();
    expect(state.ask).toHaveBeenCalledTimes(2);
    expect(state.files.get(source() + ".bak")).toBe(assSubtitle);
    expect(state.log).toHaveBeenCalledWith("style_backup_created", "info");
    expect(state.files.get(source(2))).toContain("Microsoft YaHei");
    expect(state.styleFiles).toBeNull();
    expect(labeled("style_undo").disabled).toBe(true);
    expect(labeled("btn_write_style_edits").disabled).toBe(true);
  });

  it("retries only unfinished replacements if a backup appears after confirmation", async () => {
    await prepareStyle(2);
    applySelection();
    replaceOriginals();
    setBackup(true);
    state.ask.mockImplementationOnce(async () => {
      state.files.set(source(2) + ".bak", "another backup");
      return true;
    });
    await labeled("btn_write_style_edits").onClick!();
    expect(state.styleFiles?.filePaths).toEqual([source(2)]);
    expect(state.files.get(source(2))).toBe(assSubtitle);
    expect(state.files.get(source(2) + ".bak")).toBe("another backup");
    expect(labeled("btn_write_style_edits").disabled).toBe(false);
    renderStyle().find((entry) => entry.props.id === "style-replace")!.props.onChange!({
      target: { checked: false },
    });
    await labeled("btn_write_style_edits").onClick!();
    expect(state.files.get(output(2))).toContain("Microsoft YaHei");
    expect(state.files.has(output())).toBe(false);
  });
});
