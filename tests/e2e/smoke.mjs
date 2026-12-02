// End-to-end smoke test: build output served by `vite preview`, two tabs in one browser talking
// over the in-browser LocalTransport (?net=local). Run with `npm run build && npm run e2e`.
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    // fall back to a globally installed copy
    const root = execSync('npm root -g').toString().trim();
    return require(path.join(root, 'playwright'));
  }
}
const { chromium } = loadPlaywright();

const PORT = 4173;
const ORIGIN = `http://localhost:${PORT}`;
const url = (pid) => `${ORIGIN}/schedule-2/?net=local&pid=${pid}&debug=1`;

const errors = [];
let server;
let browser;

function fail(msg) {
  throw new Error(msg);
}

async function waitFor(fn, ms, what) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  fail(`timed out after ${ms} ms waiting for ${what} (last: ${JSON.stringify(last)})`);
}

async function startServer() {
  const bin = path.resolve('node_modules/.bin/vite');
  server = spawn(bin, ['preview', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  server.stderr.on('data', (d) => process.stderr.write(d));
  await waitFor(async () => (await fetch(`${ORIGIN}/schedule-2/`)).ok, 20000, 'vite preview');
}

async function openPage(ctx, pid) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${pid}: ${e.message}`));
  await p.goto(url(pid));
  // the creator shows only when this browser has no saved character yet
  const first = await p.waitForSelector('[data-testid=creator-continue], [data-testid=menu-host]', { timeout: 30000 });
  if ((await first.getAttribute('data-testid')) === 'creator-continue') {
    await first.click();
    await p.waitForSelector('[data-testid=menu-host]', { timeout: 30000 });
  }
  return p;
}

async function joinRoom(p, code) {
  await p.click('[data-testid=menu-join]');
  await p.fill('[data-testid=join-code]', code);
  await p.click('[data-testid=join-go]');
}

const debug = (p) => p.evaluate(() => window.__supplyx.debug());

async function skipCinematic(p) {
  await p.waitForSelector('[data-testid=cinematic]', { state: 'attached', timeout: 60000 });
  await p.waitForTimeout(500);
  await p.keyboard.press('Space');
  await p.waitForSelector('[data-testid=cinematic]', { state: 'detached', timeout: 30000 });
}

async function main() {
  await startServer();
  browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 } });

  // A: creator → Host → New in slot 1 → room code
  const a = await openPage(ctx, 'a');
  await a.click('[data-testid=menu-host]');
  await a.click('[data-testid=slot-1-new]');
  const code = (await a.textContent('[data-testid=room-code]', { timeout: 30000 }))?.trim() ?? '';
  if (!/^[A-Z]{5}$/.test(code)) fail(`bad room code ${JSON.stringify(code)}`);
  console.log('room', code);

  // B: Join with the code → lobby
  const b = await openPage(ctx, 'b');
  await joinRoom(b, code);
  await b.waitForSelector('[data-testid=lobby-status]', { timeout: 30000 });
  await waitFor(async () => (await a.$$('[data-testid=lobby-player]')).length === 2, 10000, 'host lobby to list 2 players');

  // A starts; both skip the intro
  await a.click('[data-testid=lobby-start]');
  await Promise.all([skipCinematic(a), skipCinematic(b)]);

  // both worlds see both players, and render the other one
  for (const [name, p] of [['A', a], ['B', b]]) {
    await waitFor(async () => {
      const d = await debug(p);
      return d.inGame && d.players === 2 && d.remoteRendered === 1 && d;
    }, 10000, `${name} to see 2 players with 1 remote rendered`);
  }
  console.log('both in game with 2 players');

  // the shared credit card syncs
  const before = (await debug(b)).card;
  if (before !== 500) fail(`expected B to start with card 500, got ${before}`);
  await a.evaluate(() => window.__supplyx.addCard(100));
  await waitFor(async () => (await debug(b)).card === 600, 2000, 'B to see card 600');
  console.log('card synced to 600');

  // a second tab with B's id is turned away
  const c = await openPage(ctx, 'b');
  await joinRoom(c, code);
  const dup = await waitFor(async () => {
    const t = await c.textContent('[data-testid=join-error]');
    return t && t.trim();
  }, 15000, 'duplicate-tab error');
  if (!/already in this game in another tab/i.test(dup)) fail(`unexpected duplicate-tab error: ${dup}`);
  console.log('duplicate tab rejected:', dup);
  await c.close();

  // the host closes their tab → B is told
  await a.close({ runBeforeUnload: true });
  const notice = await waitFor(async () => {
    const el = await b.$('[data-testid=menu-notice]');
    return el && (await el.textContent());
  }, 5000, 'B to show "Host left"');
  if (!/Host left/.test(notice)) fail(`unexpected notice: ${notice}`);
  console.log('B notice:', notice);

  if (errors.length) fail(`page errors:\n  ${errors.join('\n  ')}`);
}

main()
  .then(() => {
    console.log('SMOKE PASS');
    process.exitCode = 0;
  })
  .catch((e) => {
    console.error('SMOKE FAIL:', e.message);
    if (errors.length) console.error('page errors:', errors);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close().catch(() => undefined);
    server?.kill();
  });
