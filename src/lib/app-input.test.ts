import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAppKeyDown, handleSelectWheel } from "./app-input";

afterEach(() => vi.unstubAllGlobals());

function shortcuts() {
  const closest = vi.fn();
  const querySelector = vi.fn();
  vi.stubGlobal("document", { activeElement: { closest }, querySelector });
  const actions = {
    busy: false,
    scale: 120,
    setScale: vi.fn(),
    switchTab: vi.fn(),
    openFiles: vi.fn(),
  };
  function press(key: string, options: Partial<KeyboardEvent> = {}) {
    const preventDefault = vi.fn();
    handleAppKeyDown({ key, ctrlKey: true, preventDefault, ...options } as KeyboardEvent, actions);
    return preventDefault;
  }
  return { closest, querySelector, actions, press };
}

describe("desktop shortcuts", () => {
  it("dispatches only the five tab positions and the active file picker", () => {
    const { actions, press } = shortcuts();
    for (const key of ["1", "2", "3", "4", "5", "6"]) press(key);
    expect(actions.switchTab.mock.calls).toEqual([[0], [1], [2], [3], [4]]);
    expect(press("o")).toHaveBeenCalledOnce();
    expect(actions.openFiles).toHaveBeenCalledOnce();
    expect(press("Enter")).not.toHaveBeenCalled();
    expect(press("z")).not.toHaveBeenCalled();
  });

  it("supports both plus keyboard layouts and a direct reset", () => {
    const { actions, press } = shortcuts();
    press("+", { shiftKey: true });
    press("=");
    press("-");
    press("0");
    expect(actions.setScale.mock.calls).toEqual([[130], [130], [110], [100]]);
  });

  it("allows zoom in the appearance popup but keeps navigation in the background inactive", () => {
    const { actions, press, querySelector } = shortcuts();
    querySelector.mockImplementation((selector: string) => selector.includes('[role="dialog"]'));
    press("o");
    press("2");
    press("-");
    expect(actions.setScale).toHaveBeenCalledWith(110);
    expect(actions.openFiles).not.toHaveBeenCalled();
    expect(actions.switchTab).not.toHaveBeenCalled();
  });

  it("leaves editing, in-progress work and modal dialogs alone", () => {
    const { actions, press, querySelector, closest } = shortcuts();
    closest.mockReturnValue(true);
    press("o");
    press("5");
    closest.mockReturnValue(null);
    actions.busy = true;
    press("o");
    press("5");
    actions.busy = false;
    querySelector.mockReturnValue(true);
    press("o");
    press("5");
    press("0");
    expect(actions.setScale).not.toHaveBeenCalled();
    expect(actions.openFiles).not.toHaveBeenCalled();
    expect(actions.switchTab).not.toHaveBeenCalled();
  });

  it.each([
    { ctrlKey: false },
    { metaKey: true },
    { altKey: true },
    { shiftKey: true },
    { repeat: true },
    { defaultPrevented: true },
    { isComposing: true },
  ])("does not consume unrelated keystrokes %j", (options) => {
    const { actions, press } = shortcuts();
    expect(press("o", options)).not.toHaveBeenCalled();
    expect(actions.openFiles).not.toHaveBeenCalled();
  });
});

function dropdown() {
  class Select {
    options = [{ matches: () => false }, { matches: () => true }, { matches: () => false }];
    selectedIndex = 0;
    matches = vi.fn(() => false);
    multiple = false;
    size = 1;
    dispatchEvent = vi.fn();
  }
  const select = new Select();
  vi.stubGlobal("HTMLSelectElement", Select);
  vi.stubGlobal("document", { activeElement: select });
  function wheel(deltaY: number, options: Partial<WheelEvent> = {}) {
    const preventDefault = vi.fn();
    handleSelectWheel({
      target: select,
      cancelable: true,
      deltaX: 0,
      deltaY,
      preventDefault,
      ...options,
    } as unknown as WheelEvent);
    return preventDefault;
  }
  return { select, wheel };
}

describe("wheel selection", () => {
  it("skips unavailable options without wrapping and emits one bubbling change per step", () => {
    const { select, wheel } = dropdown();
    expect(wheel(-100)).not.toHaveBeenCalled();
    expect(wheel(100)).toHaveBeenCalledOnce();
    expect(select.selectedIndex).toBe(2);
    expect(wheel(100)).not.toHaveBeenCalled();
    expect(wheel(-100)).toHaveBeenCalledOnce();
    expect(select.selectedIndex).toBe(0);
    expect(select.dispatchEvent).toHaveBeenCalledTimes(2);
    expect(select.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "change", bubbles: true })
    );
  });

  it("preserves normal scrolling on hover, disabled controls, listboxes and multiple selection", () => {
    const { select, wheel } = dropdown();
    select.matches.mockReturnValueOnce(true);
    wheel(100);
    select.multiple = true;
    wheel(100);
    select.multiple = false;
    select.size = 2;
    wheel(100);
    select.size = 1;
    vi.stubGlobal("document", { activeElement: null });
    wheel(100);
    expect(select.selectedIndex).toBe(0);
    expect(select.dispatchEvent).not.toHaveBeenCalled();
  });

  it.each([
    { deltaX: 120 },
    { ctrlKey: true },
    { shiftKey: true },
    { altKey: true },
    { metaKey: true },
    { defaultPrevented: true },
    { cancelable: false },
  ])("ignores modified or horizontal wheel gestures %j", (options) => {
    const { select, wheel } = dropdown();
    expect(wheel(100, options)).not.toHaveBeenCalled();
    expect(select.dispatchEvent).not.toHaveBeenCalled();
  });
});
