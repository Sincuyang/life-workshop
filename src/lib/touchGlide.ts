/** Screen pixels and milliseconds. Only feed single-finger viewport drags. */
export function createTouchGlide() {
  let x = 0, y = 0, stamp = 0, vx = 0, vy = 0;
  let frame: number | undefined;
  let finish: (() => void) | undefined;
  function stop() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    const done = finish;
    finish = undefined;
    vx = vy = 0;
    done?.();
  }
  function begin(left: number, top: number, time = performance.now()) {
    stop();
    x = left; y = top; stamp = time;
  }
  function sample(left: number, top: number, time = performance.now()) {
    const elapsed = time - stamp;
    if (elapsed <= 0) return;
    const weight = 1 - Math.exp(-elapsed / 29);
    vx += ((left - x) / elapsed - vx) * weight;
    vy += ((top - y) / elapsed - vy) * weight;
    x = left; y = top; stamp = time;
  }
  function release(step: (dx: number, dy: number) => boolean, done?: () => void) {
    let last = performance.now();
    const speed = Math.hypot(vx, vy);
    if (speed < .18 || last - stamp > 77 || document.hidden ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stop();
      return false;
    }
    const scale = Math.min(1, 2.6 / speed);
    vx *= scale; vy *= scale;
    finish = done;
    const decay = 210;
    function tick(time: number) {
      const dt = time - last;
      if (dt > 120 || document.hidden) return stop();
      if (dt > 0) {
        last = time;
        // Integrate the decay over the frame, independent of refresh rate.
        const factor = Math.exp(-dt / decay);
        const distance = decay * (1 - factor);
        if (!step(vx * distance, vy * distance) || frame === undefined) return stop();
        vx *= factor; vy *= factor;
        if (Math.hypot(vx, vy) < .025) return stop();
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return true;
  }
  return { begin, sample, release, stop };
}
