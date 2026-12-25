interface FileChangeOptions {
  action: "overwrite" | "rename" | "discard";
  t: (key: string) => string;
  signal: AbortSignal | undefined;
}

// The native Yes/No dialog cannot request a safe default. A modal HTML
// dialog keeps the rest of the app inert and restores focus on close.
export async function confirmFileChange(
  message: string,
  { action, t, signal }: FileChangeOptions
): Promise<boolean> {
  if (!signal || signal.aborted || document.querySelector("dialog.file-confirm")) return false;

  const dialog = document.createElement("dialog");
  dialog.className = "modal file-confirm";
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "file-confirm-title");
  dialog.setAttribute("aria-describedby", "file-confirm-message");

  const title = document.createElement("h2");
  title.id = "file-confirm-title";
  title.className = "modal-head modal-title";
  title.textContent = t(
    action === "discard"
      ? "style_discard"
      : action === "rename"
        ? "dialog_rename_inplace_title"
        : "dialog_overwrite_title"
  );
  const body = document.createElement("p");
  body.id = "file-confirm-message";
  body.className = "modal-body";
  body.textContent = message;

  const buttons = document.createElement("div");
  buttons.className = "file-confirm-buttons";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.autofocus = true;
  cancel.textContent = t("btn_cancel");
  const accept = document.createElement("button");
  accept.type = "button";
  accept.textContent = t(
    action === "discard"
      ? "style_discard"
      : action === "rename"
        ? "btn_confirm_rename"
        : "btn_confirm_overwrite"
  );
  buttons.append(cancel, accept);
  dialog.append(title, body, buttons);

  const decline = () => dialog.close();
  cancel.onclick = decline;
  accept.onclick = () => dialog.close("confirmed");
  dialog.oncancel = (event) => {
    event.preventDefault();
    decline();
  };
  const closed = new Promise<void>((resolve) => {
    dialog.onclose = () => resolve();
  });
  document.body.append(dialog);
  signal.addEventListener("abort", decline);
  try {
    dialog.showModal();
    await closed;
    return !signal.aborted && dialog.returnValue === "confirmed";
  } finally {
    signal.removeEventListener("abort", decline);
    dialog.remove();
  }
}
