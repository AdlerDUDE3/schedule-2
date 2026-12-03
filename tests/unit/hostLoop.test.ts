import { describe, expect, test } from 'vitest';
import { startHostLoop } from '../../src/net/hostLoop';

function fakeClock() {
  let t = 0;
  let cb: (() => void) | null = null;
  let stopped = false;
  return {
    now: () => t,
    ticker: (f: () => void) => {
      cb = f;
      return () => (stopped = true);
    },
    advance(ms: number) {
      t += ms;
      cb?.();
    },
    get stopped() {
      return stopped;
    },
  };
}

describe('startHostLoop', () => {
  test('passes real elapsed seconds, not a per-frame cap', () => {
    const c = fakeClock();
    const dts: number[] = [];
    startHostLoop((dt) => dts.push(dt), { now: c.now, ticker: c.ticker });
    c.advance(50);
    c.advance(300); // a slow tick still counts fully
    c.advance(1000); // a throttled background tick
    expect(dts).toEqual([0.05, 0.3, 1]);
  });

  test('clamps a huge gap (laptop asleep) to 5 s', () => {
    const c = fakeClock();
    const dts: number[] = [];
    startHostLoop((dt) => dts.push(dt), { now: c.now, ticker: c.ticker });
    c.advance(3_600_000);
    expect(dts).toEqual([5]);
  });

  test('stop() stops the ticker', () => {
    const c = fakeClock();
    const stop = startHostLoop(() => undefined, { now: c.now, ticker: c.ticker });
    stop();
    expect(c.stopped).toBe(true);
  });
});
