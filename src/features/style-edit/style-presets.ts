import { parseAssStyle, unsafeStyleText, validSelection, type Appearance } from "./ass-style";

export interface StylePreset extends Appearance {
  name: string;
}

const STORAGE_KEY = "ssahdrify-style-presets-v1";
export const PRESET_LIMIT = 100;
const MAX_STORAGE_LENGTH = 512 * 1024;

export type PresetAction = "save" | "update" | "rename" | "duplicate" | "delete";

export interface PresetLibrary {
  presets: StylePreset[];
  snapshot: string | null;
  error: "storage" | "corrupt" | null;
}

function validName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name !== "" &&
    name === name.trim() &&
    !unsafeStyleText(name) &&
    Array.from(name).length <= 256
  );
}

function nameKey(name: string) {
  return name.normalize("NFC").toLowerCase();
}

function validLibrary(value: unknown): value is StylePreset[] {
  if (!Array.isArray(value) || value.length > PRESET_LIMIT) return false;
  const names = new Set<string>();
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      Object.keys(item).length !== 3 ||
      !Object.hasOwn(item, "name") ||
      !Object.hasOwn(item, "fields") ||
      !Object.hasOwn(item, "line") ||
      !validName(item.name) ||
      !validSelection(item.fields) ||
      typeof item.line !== "string" ||
      parseAssStyle(item.line).error !== null
    )
      return false;
    const key = nameKey(item.name);
    if (names.has(key)) return false;
    names.add(key);
  }
  return true;
}

export function loadStylePresets(): PresetLibrary {
  let snapshot;
  try {
    snapshot = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { presets: [], snapshot: null, error: "storage" };
  }
  try {
    if (snapshot === null) return { presets: [], snapshot, error: null };
    if (snapshot.length <= MAX_STORAGE_LENGTH) {
      const parsed: unknown = JSON.parse(snapshot);
      if (validLibrary(parsed)) return { presets: parsed, snapshot, error: null };
    }
  } catch {
    // Preserve the original data even if another version wrote an unreadable value.
  }
  return { presets: [], snapshot: null, error: "corrupt" };
}

export function changeStylePreset(
  library: PresetLibrary,
  action: PresetAction,
  selected: string,
  newName: string,
  draft: Appearance
) {
  if (library.error) return { error: library.error } as const;
  const current = library.presets.find((p) => p.name === selected);
  if (action !== "save" && !current) return { error: "stale" } as const;

  const adding = action === "save" || action === "duplicate";
  if (adding && library.presets.length >= PRESET_LIMIT) return { error: "limit" } as const;
  const name = action === "update" || action === "delete" ? selected : newName.trim();
  if (!validName(name) || unsafeStyleText(newName)) return { error: "name" } as const;
  if (library.presets.some((p) => (adding || p !== current) && nameKey(p.name) === nameKey(name))) {
    return { error: "exists" } as const;
  }
  const source = action === "duplicate" || action === "rename" ? current! : draft;
  const replacement = { name, line: source.line, fields: source.fields };
  const presets = adding
    ? [...library.presets, replacement]
    : action === "delete"
      ? library.presets.filter((p) => p !== current)
      : library.presets.map((p) => (p === current ? replacement : p));
  if (!validLibrary(presets)) return { error: "invalid" } as const;
  const snapshot = JSON.stringify(presets);
  if (snapshot.length > MAX_STORAGE_LENGTH) return { error: "limit" } as const;
  try {
    if (localStorage.getItem(STORAGE_KEY) !== library.snapshot) return { error: "stale" } as const;
    localStorage.setItem(STORAGE_KEY, snapshot);
  } catch {
    return { error: "storage" } as const;
  }
  return {
    error: null,
    library: { presets, snapshot, error: null },
    selected: action === "delete" ? "" : name,
  } as const;
}
