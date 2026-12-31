import "./pressFeedback.css";

// The release timeout only clears the decoration. It never delays the action.
const cleanup = new WeakMap<HTMLElement, number>();
export function pressFeedback(target: HTMLElement) {
  window.clearTimeout(cleanup.get(target));
  cleanup.delete(target);
  target.dataset.lwPress = "active";
}
export function releaseFeedback(target: HTMLElement) {
  if (target.dataset.lwPress !== "active") return;
  target.dataset.lwPress = "release";
  cleanup.set(target, window.setTimeout(() => {
    if (target.dataset.lwPress === "release") delete target.dataset.lwPress;
    cleanup.delete(target);
  }, 240));
}
