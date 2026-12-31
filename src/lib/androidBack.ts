// Ordered by layer. Invoke the same actions as the visible controls to retain
// their validation, cleanup and focus restoration.
const closeControls = [
  "[data-mobile-close]",
  '[data-dock-toggle][aria-expanded="true"]',
  '[data-mobile-timeline-tools] [aria-label="关闭时间线设置"]',
  "[data-close-card-library]",
  '[data-arrange-toolbox] [aria-label="关闭素材箱"]',
  "[data-close-event-inspector]",
  "[data-close-asset-detail]",
  "[data-mode-exit]",
  ".studio.editor > aside > header > button",
  "[data-focus-back]",
  "[data-calendar-cancel]",
];

function escape(target: EventTarget) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
}

export function installAndroidBack(goHome: () => void) {
  function back(event: Event) {
    const dialog = document.querySelector('[role="dialog"][data-state="open"]:not([aria-hidden="true"])');
    if (dialog) {
      event.preventDefault();
      if (dialog.querySelector(".event-entry-form") && !window.confirm("放弃本次事件编辑并返回？")) return;
      // Radix handles Escape at document capture, including nested dialogs.
      escape(document);
      return;
    }
    // Consume the first Back in content-only mode before any route navigation.
    if (document.querySelector(".app-shell[data-content-only]")) {
      event.preventDefault();
      escape(document);
      return;
    }
    for (const selector of closeControls) {
      const control = document.querySelector<HTMLElement>(selector);
      if (control?.getClientRects().length) {
        event.preventDefault();
        control.click();
        return;
      }
    }
    const quick = document.querySelector<HTMLInputElement>("[data-quick-create] input");
    if (quick) {
      event.preventDefault();
      if (!quick.value || window.confirm("放弃快速记录并返回？")) {
        quick.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }
      return;
    }
    // BrowserRouter counts only app entries, unlike the WebView history length.
    if (window.history.state?.idx > 0) {
      event.preventDefault();
      window.history.back();
    } else if (location.pathname !== "/" || location.search || location.hash) {
      event.preventDefault();
      goHome();
    }
  }
  window.addEventListener("lifeworkshop:back", back);
  return () => window.removeEventListener("lifeworkshop:back", back);
}
