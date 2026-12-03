import { Sfx } from '../audio/sfx';
import { exportFileName, importInto, listSlots, readSlot, type SaveFile, type SaveStore, type SlotId } from '../core/save';
import { SettingsPanel } from './settings';

export const REPO_URL = 'https://github.com/AdlerDUDE3/schedule-2';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
};

function button(parent: HTMLElement, label: string, cls = 'btn', testid?: string): HTMLButtonElement {
  const b = h('button', cls, parent, label);
  if (testid) b.dataset.testid = testid;
  b.addEventListener('click', () => {
    Sfx.init();
    Sfx.play('click');
  });
  return b;
}

/** A full-screen menu page over the Blackwater Bay sunset backdrop. */
export function screen(ui: HTMLElement, cls = ''): { root: HTMLDivElement; panel: HTMLDivElement; close(): void } {
  const root = h('div', `screen ${cls}`, ui);
  h('div', 'screen-sky', root);
  h('div', 'screen-hills', root);
  h('div', 'screen-trees', root);
  h('div', 'screen-rv', root);
  const panel = h('div', 'screen-panel', root);
  return { root, panel, close: () => root.remove() };
}

function logo(parent: HTMLElement): void {
  const l = h('div', 'logo', parent);
  l.innerHTML = '<span class="logo-a">SUPPLY</span><span class="logo-x">X</span>';
  h('div', 'logo-sub', parent, 'Blackwater Bay');
}

export type MenuChoice = 'host' | 'join' | 'edit';

/** The title screen. Resolves with what the player picked (Settings opens in place). */
export function mainMenu(ui: HTMLElement, settings: SettingsPanel, playerName: string, notice?: string): Promise<MenuChoice> {
  return new Promise((resolve) => {
    const s = screen(ui, 'menu');
    logo(s.panel);
    if (notice) h('div', 'menu-notice', s.panel, notice).dataset.testid = 'menu-notice';
    const list = h('div', 'menu-buttons', s.panel);
    const pick = (c: MenuChoice) => () => {
      s.close();
      resolve(c);
    };
    button(list, 'Host Game', 'btn primary big', 'menu-host').onclick = pick('host');
    button(list, 'Join Game', 'btn big', 'menu-join').onclick = pick('join');
    button(list, 'Edit Character', 'btn big', 'menu-edit').onclick = pick('edit');
    button(list, 'Settings', 'btn big', 'menu-settings').onclick = () => settingsModal(ui, settings);
    h('div', 'menu-who', s.panel, `Playing as ${playerName}`);
    const foot = h('div', 'menu-foot', s.root);
    const a = h('a', '', foot, 'Supply X on GitHub');
    a.href = REPO_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    h('span', '', foot, ' · An original game in the open-world crime-business genre. Made in code.');
  });
}

/** Settings in a centred modal (menus) — the phone and pause menu mount the same panel. */
export function settingsModal(ui: HTMLElement, settings: SettingsPanel): void {
  const back = h('div', 'modal', ui);
  const box = h('div', 'modal-box', back);
  h('div', 'modal-title', box, 'Settings');
  const body = h('div', 'modal-body', box);
  settings.mount(body);
  const close = button(box, 'Done', 'btn primary');
  close.onclick = () => back.remove();
  back.addEventListener('mousedown', (e) => {
    if (e.target === back) back.remove();
  });
}

export type SlotChoice = { kind: 'new'; slot: SlotId } | { kind: 'continue'; slot: SlotId; file: SaveFile } | { kind: 'back' };

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Exports a save as a downloadable JSON file. */
export function exportSave(file: SaveFile): void {
  download(exportFileName(file), JSON.stringify(file));
}

function ago(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Host → pick a save slot: New / Continue / Import / Export. */
export function slotScreen(ui: HTMLElement, store: SaveStore): Promise<SlotChoice> {
  return new Promise((resolve) => {
    const s = screen(ui, 'slots');
    h('div', 'screen-title', s.panel, 'Choose a save');
    const err = h('div', 'form-error', s.panel);
    const cards = h('div', 'slot-cards', s.panel);
    const done = (c: SlotChoice): void => {
      s.close();
      resolve(c);
    };
    const draw = async (): Promise<void> => {
      const slots = await listSlots(store);
      cards.innerHTML = '';
      slots.forEach((info, i) => {
        const slot = (i + 1) as SlotId;
        const card = h('div', `slot-card${info ? '' : ' empty'}`, cards);
        card.dataset.testid = `slot-${slot}`;
        h('div', 'slot-num', card, `Slot ${slot}`);
        if (info) {
          h('div', 'slot-day', card, `Day ${info.day}`);
          h('div', 'slot-line', card, `💳 $${Math.floor(info.card).toLocaleString()}`);
          h('div', 'slot-line', card, `👥 ${info.players.join(', ') || '—'}`);
          h('div', 'slot-time', card, `Saved ${ago(info.savedAt)}`);
        } else h('div', 'slot-day muted', card, 'Empty');
        const row = h('div', 'slot-actions', card);
        if (info) {
          button(row, 'Continue', 'btn primary', `slot-${slot}-continue`).onclick = async () => {
            const f = await readSlot(store, slot);
            if (f) done({ kind: 'continue', slot, file: f });
            else err.textContent = 'That save could not be read';
          };
        }
        button(row, 'New', info ? 'btn' : 'btn primary', `slot-${slot}-new`).onclick = () => {
          if (info && !confirm(`Start a new game in slot ${slot}? The old save will be replaced.`)) return;
          done({ kind: 'new', slot });
        };
        const imp = button(row, 'Import', 'btn', `slot-${slot}-import`);
        imp.onclick = () => {
          if (info && !confirm(`Import a save into slot ${slot}? The save that's there now will be replaced.`)) return;
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.json,application/json';
          input.onchange = async () => {
            const f = input.files?.[0];
            if (!f) return;
            try {
              await importInto(store, slot, await f.text());
              err.textContent = '';
              await draw();
            } catch (e) {
              err.textContent = e instanceof Error ? e.message : 'Import failed';
            }
          };
          input.click();
        };
        if (info) {
          button(row, 'Export', 'btn', `slot-${slot}-export`).onclick = async () => {
            const f = await readSlot(store, slot);
            if (f) exportSave(f);
          };
        }
      });
    };
    void draw();
    button(s.panel, 'Back', 'btn').onclick = () => done({ kind: 'back' });
  });
}

/**
 * Join → type the 5-letter room code. `attempt` connects and throws with a readable message on
 * failure; the screen shows it inline and lets the player retry or cancel.
 */
export function joinScreen(ui: HTMLElement, attempt: (code: string, signal: AbortSignal) => Promise<void>): Promise<boolean> {
  return new Promise((resolve) => {
    const s = screen(ui, 'join');
    h('div', 'screen-title', s.panel, 'Join a game');
    h('div', 'screen-hint', s.panel, 'Ask the host for their room code.');
    const input = h('input', 'code-input', s.panel);
    input.maxLength = 5;
    input.placeholder = 'ABCDE';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.dataset.testid = 'join-code';
    input.oninput = () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
      go.disabled = input.value.length !== 5;
    };
    const err = h('div', 'form-error', s.panel);
    err.dataset.testid = 'join-error';
    const status = h('div', 'join-status', s.panel);
    const row = h('div', 'row', s.panel);
    const go = button(row, 'Join', 'btn primary', 'join-go');
    go.disabled = true;
    const cancel = button(row, 'Cancel', 'btn', 'join-cancel');
    let busy = false;
    let cancelled = false;
    let ac: AbortController | null = null;
    const submit = async (): Promise<void> => {
      if (busy || input.value.length !== 5) return;
      busy = true;
      cancelled = false;
      err.textContent = '';
      status.innerHTML = '<span class="spinner"></span> Connecting…';
      go.disabled = true;
      input.disabled = true;
      ac = new AbortController();
      try {
        await attempt(input.value, ac.signal);
        if (cancelled) return;
        s.close();
        resolve(true);
      } catch (e) {
        if (cancelled) return;
        err.textContent = e instanceof Error ? e.message : 'Connection failed — check your internet';
      } finally {
        busy = false;
        status.textContent = '';
        input.disabled = false;
        go.disabled = input.value.length !== 5;
      }
    };
    go.onclick = () => void submit();
    input.onkeydown = (e) => {
      if (e.key === 'Enter') void submit();
    };
    cancel.onclick = () => {
      cancelled = true;
      ac?.abort(); // a join still in flight must not leave a ghost seat behind
      s.close();
      resolve(false);
    };
    setTimeout(() => input.focus(), 50);
  });
}
