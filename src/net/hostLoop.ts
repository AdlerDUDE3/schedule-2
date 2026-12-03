/** Starts calling `cb` periodically; returns a function that stops it. */
export type Ticker = (cb: () => void) => () => void;

const TICK_MS = 50;
const MAX_DT = 5;

/**
 * Ticks from a dedicated worker: unlike requestAnimationFrame (paused) or main-thread timers
 * (throttled to 1/s, then 1/min) it keeps a steady beat while the host's tab is hidden.
 */
export const workerTicker: Ticker = (cb) => {
  try {
    const src = `setInterval(() => postMessage(0), ${TICK_MS});`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = () => cb();
    return () => w.terminate();
  } catch {
    const id = setInterval(cb, TICK_MS);
    return () => clearInterval(id);
  }
};

/**
 * Drives the host's world independently of rendering, with real elapsed time, so the game keeps
 * running for everyone while the host alt-tabs or renders slowly.
 */
export function startHostLoop(update: (dt: number) => void, opts: { now?: () => number; ticker?: Ticker } = {}): () => void {
  const now = opts.now ?? (() => performance.now());
  let last = now();
  return (opts.ticker ?? workerTicker)(() => {
    const t = now();
    const dt = Math.min(MAX_DT, Math.max(0, (t - last) / 1000));
    last = t;
    update(dt);
  });
}
