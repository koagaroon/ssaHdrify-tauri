import { DEFAULT_SCALE, SCALE_STEP } from "../theme/useTheme";

interface AppShortcuts {
  scale: number;
  setScale: (next: number) => void;
  busy: boolean;
  switchTab: (index: number) => void;
  openFiles: () => void;
}

export function handleAppKeyDown(event: KeyboardEvent, actions: AppShortcuts) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    !event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    (event.shiftKey && event.key !== "+") ||
    document.querySelector('dialog[open], [aria-modal="true"]')
  )
    return;

  // Zoom remains available from inside Appearance, including its radio buttons.
  const key = event.key.toLowerCase();
  if (key === "+" || key === "=" || key === "-" || key === "0") {
    event.preventDefault();
    actions.setScale(
      key === "0" ? DEFAULT_SCALE : actions.scale + (key === "-" ? -SCALE_STEP : SCALE_STEP)
    );
    return;
  }

  if (key !== "o" && !/^[1-5]$/u.test(key)) return;
  if (
    actions.busy ||
    document.querySelector('[role="dialog"], [role="listbox"]') ||
    document.activeElement?.closest('input, textarea, select, [contenteditable], [role="textbox"]')
  )
    return;

  event.preventDefault();
  if (key === "o") actions.openFiles();
  else actions.switchTab(Number(key) - 1);
}

// React's wheel listener is passive. Only claim the gesture when it actually
// changes a focused dropdown, leaving scrolling elsewhere and at either end.
export function handleSelectWheel(event: WheelEvent) {
  const select = event.target;
  if (
    event.defaultPrevented ||
    !event.cancelable ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
    !(select instanceof HTMLSelectElement) ||
    select !== document.activeElement ||
    select.multiple ||
    select.size > 1 ||
    select.matches(":disabled, [inert] *")
  )
    return;

  const step = event.deltaY > 0 ? 1 : -1;
  for (let i = select.selectedIndex + step; i >= 0 && i < select.options.length; i += step) {
    const option = select.options[i]!;
    if (option.matches(":disabled, [hidden], optgroup[hidden] option")) continue;
    event.preventDefault();
    select.selectedIndex = i;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    break;
  }
}
