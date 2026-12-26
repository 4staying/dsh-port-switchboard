/** Clipboard write with async Clipboard API and execCommand fallback (restores focus). */

export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback.
  }
  const focused = document.activeElement;
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  el.style.position = "fixed";
  el.style.left = "-9999px";
  el.style.top = "0";
  try {
    document.body.appendChild(el);
    el.select();
    return typeof document.execCommand === "function" ? document.execCommand("copy") : false;
  } catch {
    return false;
  } finally {
    el.remove();
    if (focused instanceof HTMLElement) {
      try {
        focused.focus({ preventScroll: true });
      } catch {
        // Ignore focus restore errors.
      }
    }
  }
}
