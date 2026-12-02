import { formatClock } from '../core/clock';
import { HOTBAR_SIZE } from '../core/inventory';
import { itemDef } from '../core/items';
import { currentObjective } from '../core/missions';
import { levelFromXp, type WorldState } from '../core/state';

const AREA_NAMES: Record<string, string> = {
  rv_interior: 'Your RV',
  pinecrest: 'Pinecrest RV Park',
  payphone: 'Pinecrest RV Park',
  pumpngo_lot: "Pump N' Go",
  corner_strip: 'Corner Strip',
  southside: 'Southside',
};

function div(cls: string, parent: HTMLElement, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

/** In-game overlay: money, level, clock, objective, prompt, health, hotbar, sleep overlay. */
export class Hud {
  readonly root: HTMLDivElement;
  selected = 0;
  onWake: (() => void) | null = null;
  private cash: HTMLDivElement;
  private card: HTMLDivElement;
  private level: HTMLDivElement;
  private xpFill: HTMLDivElement;
  private clock: HTMLDivElement;
  private day: HTMLDivElement;
  private area: HTMLDivElement;
  private objBox: HTMLDivElement;
  private objTitle: HTMLDivElement;
  private objText: HTMLDivElement;
  private prompt: HTMLDivElement;
  private crosshair: HTMLDivElement;
  private healthFill: HTMLDivElement;
  private slots: HTMLDivElement[] = [];
  private sleep: HTMLDivElement;
  private sleepText: HTMLDivElement;
  private last = new Map<string, string>();

  constructor(parent: HTMLElement) {
    this.root = div('hud', parent);
    const tl = div('hud-tl', this.root);
    const money = div('hud-money', tl);
    this.cash = div('hud-cash', money);
    this.card = div('hud-card', money);
    const lv = div('hud-level', tl);
    this.level = div('hud-lv', lv);
    const bar = div('hud-xp', lv);
    this.xpFill = div('hud-xp-fill', bar);
    const tr = div('hud-tr', this.root);
    this.clock = div('hud-clock', tr);
    this.day = div('hud-day', tr);
    this.area = div('hud-area', tr);
    this.objBox = div('hud-obj', this.root);
    this.objTitle = div('hud-obj-title', this.objBox);
    this.objText = div('hud-obj-text', this.objBox);
    this.crosshair = div('hud-crosshair', this.root);
    this.prompt = div('hud-prompt', this.root);
    this.prompt.dataset.testid = 'prompt';
    const hb = div('hud-bottom', this.root);
    const health = div('hud-health', hb);
    this.healthFill = div('hud-health-fill', health);
    const hotbar = div('hud-hotbar', hb);
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const s = div('hud-slot', hotbar);
      div('hud-slot-key', s, String(i + 1));
      div('hud-slot-icon', s);
      div('hud-slot-qty', s);
      this.slots.push(s);
    }
    this.sleep = div('hud-sleep', this.root);
    this.sleepText = div('hud-sleep-text', this.sleep);
    const wake = document.createElement('button');
    wake.className = 'btn';
    wake.textContent = 'Get up';
    wake.dataset.testid = 'wake';
    wake.onclick = () => this.onWake?.();
    this.sleep.appendChild(wake);
  }

  private set(key: string, el: HTMLElement, text: string): void {
    if (this.last.get(key) === text) return;
    this.last.set(key, text);
    el.textContent = text;
  }

  update(s: WorldState, me: string, look: string | null, area: string | null, connected = 1): void {
    const p = s.players[me];
    this.set('cash', this.cash, `💵 $${Math.floor(p?.cash ?? 0).toLocaleString()}`);
    this.set('card', this.card, `💳 $${Math.floor(s.org.cardBalance).toLocaleString()}`);
    const lv = levelFromXp(s.org.xp);
    this.set('lv', this.level, `Lv ${lv.level}`);
    const pct = `${Math.round((lv.into / lv.need) * 100)}%`;
    if (this.last.get('xp') !== pct) {
      this.last.set('xp', pct);
      this.xpFill.style.width = pct;
    }
    this.set('clock', this.clock, formatClock(s.time));
    this.set('day', this.day, `Day ${s.time.day}`);
    this.set('area', this.area, area ? (AREA_NAMES[area] ?? '') : '');
    const obj = currentObjective(s);
    this.objBox.style.display = obj ? '' : 'none';
    if (obj) {
      this.set('objT', this.objTitle, obj.mission.title);
      this.set('objX', this.objText, obj.text);
    }
    this.set('prompt', this.prompt, look ? `E — ${look}` : '');
    this.prompt.style.opacity = look ? '1' : '0';
    this.crosshair.classList.toggle('on', !!look);
    const hp = `${Math.max(0, Math.min(100, p?.health ?? 100))}%`;
    if (this.last.get('hp') !== hp) {
      this.last.set('hp', hp);
      this.healthFill.style.width = hp;
    }
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const st = p?.inventory.slots[i] ?? null;
      const key = st ? `${st.itemId}:${st.qty}` : '';
      const slot = this.slots[i]!;
      slot.classList.toggle('sel', i === this.selected);
      if (this.last.get(`s${i}`) === key) continue;
      this.last.set(`s${i}`, key);
      const def = st ? itemDef(st.itemId) : null;
      (slot.children[1] as HTMLElement).textContent = def?.icon ?? '';
      (slot.children[2] as HTMLElement).textContent = st && st.qty > 1 ? String(st.qty) : '';
      slot.title = def?.name ?? '';
    }
    const asleep = s.sleeping.includes(me);
    this.sleep.classList.toggle('on', asleep);
    if (asleep) this.set('sleep', this.sleepText, connected > 1 ? `Waiting for others to sleep (${s.sleeping.length}/${connected})` : 'Sleeping…');
  }

  selectedItem(s: WorldState, me: string): string | null {
    return s.players[me]?.inventory.slots[this.selected]?.itemId ?? null;
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  dispose(): void {
    this.root.remove();
  }
}
