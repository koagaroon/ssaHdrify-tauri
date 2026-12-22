import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../i18n/useI18n";
import { confirmFileChange } from "./confirm-file-change";

function setup() {
  const buttons: { autofocus?: boolean; textContent?: string; onclick?: () => void }[] = [];
  const body = { textContent: "" };
  const dialog = {
    append: vi.fn(),
    remove: vi.fn(),
    setAttribute: vi.fn(),
    showModal: vi.fn(),
    returnValue: "",
    onclose: () => {},
    oncancel: vi.fn<(event: Event) => void>(),
    close(value = "") {
      this.returnValue = value;
      this.onclose();
    },
  };
  const querySelector = vi.fn().mockReturnValue(null);
  vi.stubGlobal("document", {
    querySelector,
    body: { append: vi.fn() },
    createElement(name: string) {
      if (name === "dialog") return dialog;
      if (name === "p") return body;
      if (name === "button") {
        const button = {};
        buttons.push(button);
        return button;
      }
      return { append: vi.fn() };
    },
  });
  const controller = new AbortController();
  const options = {
    t: (key: string) => translate("en", key),
    signal: controller.signal,
    action: "overwrite" as const,
  };
  return { buttons, body, dialog, controller, options, querySelector };
}

afterEach(() => vi.unstubAllGlobals());

describe("file change confirmations", () => {
  it("makes Cancel the first and only autofocus target for keyboard activation", async () => {
    const { buttons, body, dialog, options } = setup();
    const decision = confirmFileChange("<b>name.ass</b>\nsecond line", options);
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(body.textContent).toBe("<b>name.ass</b>\nsecond line");
    expect(buttons.map((button) => button.textContent)).toEqual(["Cancel", "Overwrite"]);
    expect(buttons.filter((button) => button.autofocus)).toEqual([buttons[0]]);
    buttons[0]!.onclick!();
    expect(await decision).toBe(false);
    expect(dialog.remove).toHaveBeenCalledOnce();
  });

  it.each(["escape", "close", "abort", "abort-after-click"])("declines on %s", async (reason) => {
    const { buttons, controller, dialog, options } = setup();
    const decision = confirmFileChange("Replace?", options);
    if (reason === "escape") dialog.oncancel(new Event("cancel"));
    if (reason === "close") dialog.close();
    if (reason === "abort-after-click") buttons[1]!.onclick!();
    if (reason.startsWith("abort")) controller.abort();
    expect(await decision).toBe(false);
    expect(dialog.remove).toHaveBeenCalledOnce();
  });

  it("requires the explicit localized action to approve an in-place rename", async () => {
    const { buttons, options } = setup();
    const decision = confirmFileChange("Rename?", {
      ...options,
      t: (key) => translate("zh", key),
      action: "rename",
    });
    expect(buttons.map((button) => button.textContent)).toEqual(["取消", "重命名"]);
    buttons[1]!.onclick!();
    expect(await decision).toBe(true);
  });

  it("does not open a second prompt or prompt after cancellation", async () => {
    const { controller, dialog, options, querySelector } = setup();
    querySelector.mockReturnValueOnce(dialog);
    expect(await confirmFileChange("Replace?", options)).toBe(false);
    controller.abort();
    expect(await confirmFileChange("Replace?", options)).toBe(false);
    expect(dialog.showModal).not.toHaveBeenCalled();
  });
});
