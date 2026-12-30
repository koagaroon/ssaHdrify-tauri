import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handleAppKeyDown,
  handleSelectEnter,
  handleSelectLeave,
  handleSelectWheel,
} from "./app-input";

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
  const doc: { activeElement: Select | { closest: () => boolean } | null } = {
    activeElement: null,
  };
  class Select extends EventTarget {
    options = [{ matches: () => false }, { matches: () => true }, { matches: () => false }];
    selectedIndex = 0;
    matches = vi.fn(() => false);
    multiple = false;
    size = 1;
    closest = () => false;
    focus = vi.fn(() => {
      doc.activeElement = this;
    });
    blur = vi.fn(() => {
      doc.activeElement = null;
      super.dispatchEvent(new Event("blur"));
    });
    override dispatchEvent = vi.fn(() => true);
  }
  const select = new Select();
  vi.stubGlobal("HTMLSelectElement", Select);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("Node", Select);
  const pointer = { target: select, pointerType: "mouse", buttons: 0 } as unknown as PointerEvent;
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
  return { select, wheel, doc, pointer };
}

describe("wheel selection", () => {
  it("focuses on hover without moving the page and releases only hover focus", () => {
    const { select, doc, pointer } = dropdown();
    handleSelectEnter(pointer);
    expect(select.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(select);
    handleSelectLeave(pointer);
    expect(doc.activeElement).toBeNull();
    doc.activeElement = select;
    handleSelectEnter(pointer);
    handleSelectLeave(pointer);
    expect(doc.activeElement).toBe(select);
    expect(select.blur).toHaveBeenCalledTimes(1);
  });

  it("does not steal typing focus, react to touch or dragging, or blur after a manual refocus", () => {
    const { select, doc, pointer } = dropdown();
    doc.activeElement = { closest: () => true };
    handleSelectEnter(pointer);
    doc.activeElement = null;
    handleSelectEnter({ ...pointer, pointerType: "touch" } as PointerEvent);
    handleSelectEnter({ ...pointer, buttons: 1 } as PointerEvent);
    expect(select.focus).not.toHaveBeenCalled();
    handleSelectEnter(pointer);
    select.blur();
    doc.activeElement = select;
    handleSelectLeave(pointer);
    expect(doc.activeElement).toBe(select);
  });

  it("skips unavailable options and consumes both ends without wrapping or emitting extra changes", () => {
    const { select, wheel } = dropdown();
    expect(wheel(-100)).toHaveBeenCalledOnce();
    expect(wheel(100)).toHaveBeenCalledOnce();
    expect(select.selectedIndex).toBe(2);
    expect(wheel(100)).toHaveBeenCalledOnce();
    expect(wheel(-100)).toHaveBeenCalledOnce();
    expect(select.selectedIndex).toBe(0);
    expect(select.dispatchEvent).toHaveBeenCalledTimes(2);
    expect(select.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "change", bubbles: true })
    );
  });

  it("preserves normal scrolling outside dropdowns and on disabled controls, listboxes and multiple selection", () => {
    const { select, wheel } = dropdown();
    select.matches.mockReturnValueOnce(true);
    expect(wheel(100)).not.toHaveBeenCalled();
    select.multiple = true;
    expect(wheel(100)).not.toHaveBeenCalled();
    select.multiple = false;
    select.size = 2;
    expect(wheel(100)).not.toHaveBeenCalled();
    select.size = 1;
    expect(wheel(100, { target: new EventTarget() })).not.toHaveBeenCalled();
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
