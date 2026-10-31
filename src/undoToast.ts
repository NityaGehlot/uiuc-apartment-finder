const UNDO_SECONDS = 8;

/**
 * Shows "Removed Seven07. Undo" at the bottom of the screen for a few seconds. Only one shows at a
 * time: a new removal replaces the message, and the earlier removal simply stays removed.
 */
export function showUndoToast(message: string, onUndo: () => Promise<void>): void {
  const toast = document.querySelector<HTMLElement>("#undo-toast")!;
  const text = document.createElement("span");
  text.textContent = message;
  const undo = document.createElement("button");
  undo.type = "button";
  undo.textContent = "Undo";

  const hideTimer = setTimeout(hide, UNDO_SECONDS * 1000);
  function hide(): void {
    toast.hidden = true;
  }

  undo.addEventListener("click", async () => {
    clearTimeout(hideTimer);
    undo.disabled = true;
    try {
      await onUndo();
      hide();
    } catch {
      text.textContent = "Couldn't undo that. Save the apartment again from the map.";
      undo.remove();
      setTimeout(hide, UNDO_SECONDS * 1000);
    }
  });

  toast.replaceChildren(text, undo);
  toast.hidden = false;
}
