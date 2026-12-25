/**
 * Theme hook — interface scale, palette and appearance mode:
 *   "auto"  — follow the system preference via prefers-color-scheme
 *   "light" — force light
 *   "dark"  — force dark
 *
 * Context exposes both the user's mode choice and the resolved appearance.
 */
import { createContext, useContext } from "react";

/** What the user chose */
export type ThemeMode = "auto" | "light" | "dark";
/** What actually renders */
export type ThemeAppearance = "light" | "dark";
export type ThemePalette = "cool" | "warm";
export const MIN_SCALE = 90;
export const MAX_SCALE = 150;
export const DEFAULT_SCALE = 100;
export const SCALE_STEP = 10;

export interface ThemeContextValue {
  mode: ThemeMode;
  appearance: ThemeAppearance;
  palette: ThemePalette;
  scale: number;
  setScale: (scale: number) => void;
  setMode: (mode: ThemeMode) => void;
  setPalette: (palette: ThemePalette) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  appearance: "light",
  palette: "cool",
  scale: DEFAULT_SCALE,
  setScale: () => {},
  setMode: () => {},
  setPalette: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}
