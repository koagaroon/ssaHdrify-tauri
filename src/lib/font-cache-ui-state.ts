import {
  clearFontCache,
  detectFontCacheDrift,
  openFontCache,
  rescanFontCacheDrift,
  type FontCacheDriftReport,
  type FontCacheRescanResult,
} from "./tauri-api";

export type FontCacheIssue =
  { kind: "incompatible" } | { kind: "changed"; drift: FontCacheDriftReport };

export type FontCacheResult =
  { kind: "cleared" } | { kind: "rescanned"; result: FontCacheRescanResult };

export type FontCacheState =
  | FontCacheIssue
  | { kind: "ready" }
  | { kind: "unavailable" }
  | { kind: "checkFailed" }
  | { kind: "complete"; outcome: FontCacheResult; available: boolean };

export async function checkFontCache(): Promise<FontCacheState> {
  const status = await openFontCache().catch(() => null);
  if (status?.schemaMismatch) return { kind: "incompatible" };
  if (!status?.available) return { kind: "unavailable" };

  try {
    const drift = await detectFontCacheDrift();
    return drift.modified.length || drift.removed.length
      ? { kind: "changed", drift }
      : { kind: "ready" };
  } catch {
    return { kind: "checkFailed" };
  }
}

export async function updateFontCache(action: "clear" | "rescan"): Promise<FontCacheResult> {
  if (action === "clear") {
    await clearFontCache();
    return { kind: "cleared" };
  }
  return { kind: "rescanned", result: await rescanFontCacheDrift() };
}
