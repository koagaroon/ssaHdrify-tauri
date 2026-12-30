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

function isDropdown(target: EventTarget | null): target is HTMLSelectElement {
  return (
    target instanceof HTMLSelectElement &&
    !target.multiple &&
    target.size <= 1 &&
    !target.matches(':disabled, [inert] *, [aria-hidden="true"] *')
  );
}

// Only release focus we acquired. Tab navigation must survive the mouse leaving.
const hoverFocus = new WeakSet<HTMLSelectElement>();

function focusDropdown(select: HTMLSelectElement) {
  if (document.activeElement === select) return;
  select.focus({ preventScroll: true });
  if (document.activeElement === select) {
    hoverFocus.add(select);
    select.addEventListener("blur", () => hoverFocus.delete(select), { once: true });
  }
}

export function handleSelectEnter(event: PointerEvent) {
  if (event.pointerType !== "mouse" || event.buttons || !isDropdown(event.target)) return;
  if (document.activeElement?.closest('input, textarea, [contenteditable], [role="textbox"]'))
    return;
  focusDropdown(event.target);
}

export function handleSelectLeave(event: PointerEvent) {
  const select = event.target;
  if (event.pointerType !== "mouse" || !(select instanceof HTMLSelectElement)) return;
  if (event.relatedTarget instanceof Node && select.contains(event.relatedTarget)) return;
  if (hoverFocus.delete(select) && document.activeElement === select) select.blur();
}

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
    !isDropdown(select)
  )
    return;

  // Consume the gesture even at the ends. The rename picker populates on focus.
  event.preventDefault();
  focusDropdown(select);
  const step = event.deltaY > 0 ? 1 : -1;
  for (let i = select.selectedIndex + step; i >= 0 && i < select.options.length; i += step) {
    const option = select.options[i]!;
    if (option.matches(":disabled, [hidden], optgroup[hidden] option")) continue;
    select.selectedIndex = i;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    break;
  }
}
