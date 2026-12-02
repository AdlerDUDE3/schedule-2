import { COLORS } from '../character/appearance';
import { formatClock } from '../core/clock';
import type { Intent } from '../core/intents';
import { currentObjective } from '../core/missions';
import type { PhoneMessage, Pose, WorldState } from '../core/state';
import { missionDef } from '../data/missions';
import { buildingFootprint, LAYOUT, type Layout } from '../world/layout';
import type { SettingsPanel } from './settings';

export type PhoneApp = 'home' | 'messages' | 'map' | 'missions' | 'settings';

/** Projects a world position (x east, z south) onto a map image of size w×h covering `bounds`. */
export function worldToMap(x: number, z: number, bounds: Layout['bounds'], w: number, h: number): [number, number] {
  return [((x - bounds.min[0]) / (bounds.max[0] - bounds.min[0])) * w, ((z - bounds.min[1]) / (bounds.max[1] - bounds.min[1])) * h];
}

export interface PhoneCtx {
  state(): WorldState;
  me: string;
  submit(i: Intent): void;
  settings: SettingsPanel;
  /** Latest pose of every player (for the map). */
  poses(): Record<string, Pose>;
}

const APPS: { id: Exclude<PhoneApp, 'home'>; name: string; icon: string; color: string }[] = [
  { id: 'messages', name: 'Messages', icon: '💬', color: 'linear-gradient(160deg,#5fd38d,#2f9a5d)' },
  { id: 'map', name: 'Map', icon: '🗺️', color: 'linear-gradient(160deg,#6cb6ff,#2f6fb8)' },
  { id: 'missions', name: 'Missions', icon: '📋', color: 'linear-gradient(160deg,#ffc36b,#e48a2e)' },
  { id: 'settings', name: 'Settings', icon: '⚙️', color: 'linear-gradient(160deg,#9aa3ad,#5f6b75)' },
];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
};

/** The largest rectangle with the map's proportions that fits in w×h, centred. */
function mapRect(w: number, h: number): { ox: number; oy: number; mw: number; mh: number } {
  const bw = LAYOUT.bounds.max[0] - LAYOUT.bounds.min[0];
  const bh = LAYOUT.bounds.max[1] - LAYOUT.bounds.min[1];
  const k = Math.min(w / bw, h / bh);
  return { ox: (w - bw * k) / 2, oy: (h - bh * k) / 2, mw: bw * k, mh: bh * k };
}

const fmtTime = (m: PhoneMessage): string => `Day ${m.day} · ${formatClock({ day: m.day, minutes: m.minutes })}`;

/**
 * The player's phone: slides up from the bottom right (TAB), with Messages, Map, Missions and
 * Settings. The map app turns the phone sideways for a wide view.
 */
export class Phone {
  /** Called when a new message arrives (the buzz sound). */
  onBuzz: () => void = () => undefined;
  /** Called when the phone opens or closes (to free / recapture the mouse). */
  onOpenChange: (open: boolean) => void = () => undefined;
  private root: HTMLDivElement;
  private screen: HTMLDivElement;
  private body: HTMLDivElement;
  private clock: HTMLSpanElement;
  private banner: HTMLDivElement;
  private app: PhoneApp = 'home';
  private thread: string | null = null;
  private open = false;
  private seen = new Set<string>();
  private drawnKey = '';
  private mapCanvas: HTMLCanvasElement | null = null;
  private mapStatic: HTMLCanvasElement | null = null;
  private bannerTimer = 0;
  private t = 0;

  constructor(
    parent: HTMLElement,
    private ctx: PhoneCtx,
  ) {
    this.root = el('div', 'phone', parent);
    this.root.dataset.testid = 'phone';
    const frame = el('div', 'phone-frame', this.root);
    this.screen = el('div', 'phone-screen', frame);
    const status = el('div', 'phone-status', this.screen);
    this.clock = el('span', 'phone-clock', status);
    const right = el('span', 'phone-icons', status);
    right.innerHTML = '<span class="phone-signal"><i></i><i></i><i></i><i></i></span><span class="phone-battery"><i></i></span>';
    this.body = el('div', 'phone-body', this.screen);
    const home = el('button', 'phone-homebar', this.screen);
    home.title = 'Home';
    home.onclick = () => this.show('home');
    this.banner = el('div', 'phone-banner', parent);
    this.banner.onclick = () => {
      this.banner.classList.remove('on');
      if (this.ctx.state().org.flags.has_phone) this.toggle('messages');
    };
  }

  isOpen(): boolean {
    return this.open;
  }

  /** Opens the phone (on `app`, or where it was), or closes it if it is open on that app. */
  toggle(app?: PhoneApp): void {
    if (this.open && (!app || app === this.app)) {
      this.close();
      return;
    }
    this.open = true;
    this.root.classList.add('open');
    this.banner.classList.remove('on');
    this.show(app ?? (this.app === 'map' ? 'home' : this.app));
    this.onOpenChange(true);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.classList.remove('open', 'wide');
    this.onOpenChange(false);
  }

  /** A banner at the edge of the screen (when the phone is closed) plus the buzz. */
  notify(text: string): void {
    this.onBuzz();
    if (this.open && this.app === 'messages') return;
    this.banner.innerHTML = '';
    el('div', 'phone-banner-app', this.banner, '💬 Messages');
    el('div', 'phone-banner-text', this.banner, text);
    this.banner.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('on'), 4500);
  }

  private show(app: PhoneApp): void {
    this.app = app;
    if (app !== 'messages') this.thread = null;
    this.root.classList.toggle('wide', app === 'map');
    this.drawnKey = '';
    this.render();
  }

  /** Per frame: clock, new-message buzz, live redraws of the open app. */
  update(dt: number): void {
    this.t += dt;
    const s = this.ctx.state();
    const clock = formatClock(s.time);
    if (this.clock.textContent !== clock) this.clock.textContent = clock;
    for (const m of s.org.messages) {
      if (this.seen.has(m.id)) continue;
      this.seen.add(m.id);
      if (m.read) continue;
      if (s.org.flags.has_phone) this.notify(`${m.from}: ${m.text}`);
      else this.onBuzz(); // still on the table — it just buzzes
    }
    if (!this.open) return;
    if (this.app === 'map') this.drawMap();
    else this.render();
  }

  private header(title: string, back: () => void): void {
    const h = el('div', 'phone-header', this.body);
    const b = el('button', 'phone-back', h, '‹');
    b.onclick = back;
    el('div', 'phone-title', h, title);
  }

  private render(): void {
    const s = this.ctx.state();
    const key = JSON.stringify([this.app, this.thread, this.app === 'home' || this.app === 'messages' ? s.org.messages : null, this.app === 'missions' ? [s.org.missions, s.time.day] : null]);
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    this.body.innerHTML = '';
    this.body.className = `phone-body app-${this.app}`;
    this.mapCanvas = null;
    if (this.app === 'home') this.renderHome(s);
    else if (this.app === 'messages') this.renderMessages(s);
    else if (this.app === 'map') this.renderMap();
    else if (this.app === 'missions') this.renderMissions(s);
    else this.renderSettings();
  }

  private renderHome(s: WorldState): void {
    const wall = el('div', 'phone-wall', this.body);
    el('div', 'phone-wall-time', wall, formatClock(s.time).replace(/ (AM|PM)/, ''));
    el('div', 'phone-wall-day', wall, `Day ${s.time.day} · Blackwater Bay`);
    const grid = el('div', 'phone-apps', this.body);
    const unread = s.org.messages.filter((m) => !m.read).length;
    for (const a of APPS) {
      const b = el('button', 'phone-app', grid);
      b.dataset.testid = `app-${a.id}`;
      const ic = el('span', 'phone-app-icon', b, a.icon);
      ic.style.background = a.color;
      if (a.id === 'messages' && unread > 0) el('span', 'phone-badge', ic, String(unread));
      el('span', 'phone-app-name', b, a.name);
      b.onclick = () => this.show(a.id);
    }
  }

  private renderMessages(s: WorldState): void {
    const threads = new Map<string, PhoneMessage[]>();
    for (const m of s.org.messages) {
      const list = threads.get(m.from);
      if (list) list.push(m);
      else threads.set(m.from, [m]);
    }
    if (this.thread && threads.has(this.thread)) {
      const from = this.thread;
      this.header(from, () => {
        this.thread = null;
        this.render();
      });
      const list = el('div', 'phone-thread', this.body);
      for (const m of threads.get(from)!) {
        const bub = el('div', 'phone-bubble', list);
        el('div', 'phone-bubble-text', bub, m.text);
        el('div', 'phone-bubble-time', bub, fmtTime(m));
        if (!m.read) this.ctx.submit({ k: 'readMessage', id: m.id });
      }
      requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
      return;
    }
    this.header('Messages', () => this.show('home'));
    if (threads.size === 0) {
      el('div', 'phone-empty', this.body, 'No messages yet.');
      return;
    }
    const list = el('div', 'phone-list', this.body);
    const ordered = [...threads.entries()].sort((a, b) => {
      const la = a[1][a[1].length - 1]!;
      const lb = b[1][b[1].length - 1]!;
      return lb.day * 1440 + lb.minutes - (la.day * 1440 + la.minutes);
    });
    for (const [from, msgs] of ordered) {
      const last = msgs[msgs.length - 1]!;
      const unread = msgs.some((m) => !m.read);
      const row = el('button', `phone-row${unread ? ' unread' : ''}`, list);
      row.dataset.testid = `thread-${from}`;
      const av = el('span', 'phone-avatar', row, from.replace(/^Uncle /, '')[0] ?? '?');
      av.style.background = from.includes('Dez') ? '#e48a2e' : '#2f6fb8';
      const mid = el('span', 'phone-row-mid', row);
      el('span', 'phone-row-name', mid, from);
      el('span', 'phone-row-text', mid, last.text);
      if (unread) el('span', 'phone-dot', row);
      row.onclick = () => {
        this.thread = from;
        this.drawnKey = '';
        this.render();
      };
    }
  }

  private renderMissions(s: WorldState): void {
    this.header('Missions', () => this.show('home'));
    const list = el('div', 'phone-list', this.body);
    const obj = currentObjective(s);
    const { active, completed } = s.org.missions;
    if (active.length === 0 && completed.length === 0) el('div', 'phone-empty', list, 'Nothing to do yet.');
    for (const id of active) {
      const card = el('div', 'phone-mission', list);
      el('div', 'phone-mission-title', card, missionDef(id)?.title ?? id);
      const def = missionDef(id);
      const idx = s.org.missions.objectiveIndex[id] ?? 0;
      if (def) {
        def.objectives.forEach((o, i) => {
          const row = el('div', `phone-obj${i < idx ? ' done' : i === idx ? ' now' : ''}`, card);
          row.textContent = `${i < idx ? '✓' : i === idx ? '▸' : '·'} ${o.text}`;
        });
      } else if (obj) el('div', 'phone-obj now', card, `▸ ${obj.text}`);
    }
    for (const id of [...completed].reverse()) {
      const card = el('div', 'phone-mission done', list);
      el('div', 'phone-mission-title', card, `✓ ${missionDef(id)?.title ?? id}`);
    }
  }

  private renderSettings(): void {
    this.header('Settings', () => this.show('home'));
    const box = el('div', 'phone-settings', this.body);
    this.ctx.settings.mount(box);
  }

  private renderMap(): void {
    this.header('Map', () => this.show('home'));
    const wrap = el('div', 'phone-map', this.body);
    const c = el('canvas', 'phone-map-canvas', wrap);
    c.dataset.testid = 'map';
    this.mapCanvas = c;
    const legend = el('div', 'phone-map-legend', wrap);
    legend.innerHTML = '<span><b class="lg-you"></b>You</span><span><b class="lg-obj"></b>Objective</span><span>M / TAB to close</span>';
    this.drawMap();
  }

  /** Static layer (ground, water, roads, buildings, POIs) drawn once per size. */
  private staticMap(w: number, h: number, dpr: number): HTMLCanvasElement {
    if (this.mapStatic && this.mapStatic.width === Math.round(w * dpr) && this.mapStatic.height === Math.round(h * dpr)) return this.mapStatic;
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const L = LAYOUT;
    const { ox, oy, mw, mh } = mapRect(w, h);
    const P = (x: number, z: number): [number, number] => {
      const [mx, my] = worldToMap(x, z, L.bounds, mw, mh);
      return [ox + mx, oy + my];
    };
    const sx = mw / (L.bounds.max[0] - L.bounds.min[0]);
    g.fillStyle = '#6f9a5c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#8fbf73';
    g.fillRect(ox, oy, mw, mh);
    // water
    const [wx0, wz0] = P(L.water.min[0], L.water.min[1]);
    const [wx1, wz1] = P(L.water.max[0], L.water.max[1]);
    g.fillStyle = '#5b97c4';
    g.fillRect(wx0, wz0, wx1 - wx0, wz1 - wz0);
    // trees as soft dots
    g.fillStyle = 'rgba(46,96,52,.55)';
    for (const [tx, tz] of L.trees) {
      const [x, y] = P(tx, tz);
      g.beginPath();
      g.arc(x, y, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    // lots
    for (const lot of L.lots) {
      const [x0, y0] = P(lot.min[0], lot.min[1]);
      const [x1, y1] = P(lot.max[0], lot.max[1]);
      g.fillStyle = lot.surface === 'asphalt' ? '#8b8d93' : lot.surface === 'gravel' ? '#cbbf9f' : '#b89a6e';
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    // roads
    g.lineCap = 'butt';
    for (const pass of [0, 1]) {
      for (const r of L.roads) {
        const [x0, y0] = P(r.from[0], r.from[1]);
        const [x1, y1] = P(r.to[0], r.to[1]);
        g.strokeStyle = pass === 0 ? (r.surface === 'asphalt' ? '#f4f1e8' : '#d8c9a3') : r.surface === 'asphalt' ? '#55585f' : '#c2ad80';
        g.lineWidth = Math.max(2, r.width * sx) + (pass === 0 ? 2 : 0);
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
    }
    // buildings
    for (const b of L.buildings) {
      const f = buildingFootprint(b);
      const [x0, y0] = P(f.min[0], f.min[1]);
      const [x1, y1] = P(f.max[0], f.max[1]);
      g.fillStyle = b.color;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = 'rgba(0,0,0,.45)';
      g.lineWidth = 1;
      g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    }
    // points of interest
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of L.pois) {
      const [x, y] = P(p.x, p.z);
      g.font = '15px system-ui, sans-serif';
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.beginPath();
      g.arc(x, y, 11, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#000';
      g.fillText(p.icon, x, y + 1);
      g.font = '700 11px "Trebuchet MS", system-ui, sans-serif';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(20,24,30,.85)';
      g.strokeText(p.name, x, y + 20);
      g.fillStyle = '#fff';
      g.fillText(p.name, x, y + 20);
    }
    this.mapStatic = c;
    return c;
  }

  private drawMap(): void {
    const c = this.mapCanvas;
    if (!c) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w === 0 || h === 0) {
      requestAnimationFrame(() => this.drawMap());
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.staticMap(w, h, dpr), 0, 0);
    g.scale(dpr, dpr);
    const s = this.ctx.state();
    const { ox, oy, mw, mh } = mapRect(w, h);
    const P = (x: number, z: number): [number, number] => {
      const [mx, my] = worldToMap(x, z, LAYOUT.bounds, mw, mh);
      return [ox + mx, oy + my];
    };
    // objective marker
    const obj = currentObjective(s);
    if (obj?.marker) {
      const [x, y] = P(obj.marker[0], obj.marker[1]);
      const k = (this.t * 1.2) % 1;
      g.strokeStyle = `rgba(242,165,65,${1 - k})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 6 + k * 16, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#f2a541';
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.stroke();
    }
    // players (the local player drawn last, on top)
    const poses = this.ctx.poses();
    const ids = Object.keys(s.players).filter((id) => poses[id] || id === this.ctx.me);
    ids.sort((a) => (a === this.ctx.me ? 1 : -1));
    for (const id of ids) {
      const rec = s.players[id]!;
      const pose = poses[id] ?? rec.pose;
      let [px, pz] = [pose.p[0], pose.p[2]];
      if (px > 500) [px, pz] = [LAYOUT.places.rv?.[0] ?? -262, LAYOUT.places.rv?.[2] ?? 14]; // inside the RV
      const [x, y] = P(px, pz);
      const mine = id === this.ctx.me;
      const r = mine ? 9 : 7;
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(-Math.cos(pose.yaw), -Math.sin(pose.yaw)));
      g.beginPath();
      g.moveTo(r, 0);
      g.lineTo(-r * 0.75, r * 0.7);
      g.lineTo(-r * 0.35, 0);
      g.lineTo(-r * 0.75, -r * 0.7);
      g.closePath();
      g.fillStyle = COLORS[rec.appearance.topColor] ?? '#fff';
      g.fill();
      g.lineWidth = mine ? 2.5 : 2;
      g.strokeStyle = mine ? '#fff' : 'rgba(255,255,255,.8)';
      g.stroke();
      g.restore();
      if (!mine) {
        g.font = '700 10px "Trebuchet MS", system-ui, sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(0,0,0,.7)';
        g.strokeText(rec.name, x, y - 13);
        g.fillStyle = '#fff';
        g.fillText(rec.name, x, y - 13);
      }
    }
  }

  dispose(): void {
    clearTimeout(this.bannerTimer);
    this.root.remove();
    this.banner.remove();
  }
}
