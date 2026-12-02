import type { Intent, InvRef } from '../core/intents';
import { HOTBAR_SIZE, type Inventory } from '../core/inventory';
import { itemDef } from '../core/items';
import type { WorldState } from '../core/state';

interface Ctx {
  state(): WorldState;
  me: string;
  submit(i: Intent): void;
  onClose(): void;
}

type Pick = { ref: InvRef; idx: number };

const sameRef = (a: InvRef, b: InvRef) => a.kind === b.kind && (a.kind === 'player' || (b.kind === 'container' && a.id === b.id));

/**
 * Backpack (I) and container screen. Move items by dragging, or click one slot then another.
 * Every move is a `moveSlot` intent; the host decides and the next state snapshot redraws.
 */
export class InventoryUi {
  private root: HTMLDivElement;
  private panel: HTMLDivElement;
  private tip: HTMLDivElement;
  private container: { id: string; title: string } | null = null;
  private pick: Pick | null = null;
  private openFlag = false;
  private lastKey = '';

  constructor(
    parent: HTMLElement,
    private ctx: Ctx,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'inv-overlay';
    this.root.style.display = 'none';
    this.root.addEventListener('mousedown', (e) => {
      if (e.target === this.root) this.close();
    });
    this.panel = document.createElement('div');
    this.panel.className = 'inv-panel';
    this.tip = document.createElement('div');
    this.tip.className = 'inv-tip';
    this.root.append(this.panel, this.tip);
    parent.appendChild(this.root);
  }

  open(container?: { id: string; title: string }): void {
    this.container = container ?? null;
    this.pick = null;
    this.openFlag = true;
    this.root.style.display = '';
    this.lastKey = '';
    this.refresh();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.style.display = 'none';
    this.tip.style.display = 'none';
    this.ctx.onClose();
  }

  isOpen(): boolean {
    return this.openFlag;
  }

  /** Redraws when the inventories changed (called every frame while open; cheap when unchanged). */
  refresh(): void {
    if (!this.openFlag) return;
    const s = this.ctx.state();
    const mine = s.players[this.ctx.me]?.inventory;
    const other = this.container ? s.containers[this.container.id] : undefined;
    const key = JSON.stringify([mine, other, this.pick, this.container?.id]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.panel.innerHTML = '';
    const cols = document.createElement('div');
    cols.className = 'inv-cols';
    if (mine) cols.appendChild(this.grid('Backpack', mine, { kind: 'player' }, true));
    if (this.container) {
      if (other) {
        const g = this.grid(this.container.title, other, { kind: 'container', id: this.container.id }, false);
        const take = document.createElement('button');
        take.className = 'btn primary inv-take';
        take.textContent = 'Take all';
        take.dataset.testid = 'take-all';
        take.disabled = other.slots.every((x) => !x);
        take.onclick = () => this.ctx.submit({ k: 'takeAll', container: this.container!.id });
        g.appendChild(take);
        cols.appendChild(g);
      }
    }
    this.panel.appendChild(cols);
    const hint = document.createElement('div');
    hint.className = 'inv-hint';
    hint.textContent = 'Drag items, or click one slot then another · I / Esc to close';
    this.panel.appendChild(hint);
  }

  private grid(title: string, inv: Inventory, ref: InvRef, hotbar: boolean): HTMLDivElement {
    const box = document.createElement('div');
    box.className = 'inv-box';
    const h = document.createElement('div');
    h.className = 'inv-title';
    h.textContent = title;
    box.appendChild(h);
    const g = document.createElement('div');
    g.className = 'inv-grid';
    inv.slots.forEach((st, idx) => {
      const cell = document.createElement('div');
      cell.className = 'inv-slot';
      cell.dataset.testid = `slot-${ref.kind === 'player' ? 'p' : ref.id}-${idx}`;
      if (hotbar && idx < HOTBAR_SIZE) cell.classList.add('hot');
      if (this.pick && sameRef(this.pick.ref, ref) && this.pick.idx === idx) cell.classList.add('picked');
      if (st) {
        const def = itemDef(st.itemId);
        cell.innerHTML = `<span class="inv-icon">${def.icon}</span>${st.qty > 1 ? `<span class="inv-qty">${st.qty}</span>` : ''}`;
        cell.draggable = true;
        cell.addEventListener('dragstart', (e) => {
          this.pick = { ref, idx };
          e.dataTransfer?.setData('text/plain', 'x');
        });
        cell.addEventListener('mouseenter', () => {
          this.tip.innerHTML = `<b>${def.name}</b><br>${def.description}`;
          this.tip.style.display = 'block';
        });
        cell.addEventListener('mousemove', (e) => {
          this.tip.style.left = `${e.clientX + 14}px`;
          this.tip.style.top = `${e.clientY + 14}px`;
        });
        cell.addEventListener('mouseleave', () => (this.tip.style.display = 'none'));
      }
      if (hotbar && idx < HOTBAR_SIZE) {
        const k = document.createElement('span');
        k.className = 'inv-key';
        k.textContent = String(idx + 1);
        cell.appendChild(k);
      }
      cell.addEventListener('dragover', (e) => e.preventDefault());
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        this.place(ref, idx);
      });
      cell.addEventListener('click', () => {
        if (!this.pick) {
          if (st) {
            this.pick = { ref, idx };
            this.lastKey = '';
            this.refresh();
          }
          return;
        }
        this.place(ref, idx);
      });
      g.appendChild(cell);
    });
    box.appendChild(g);
    return box;
  }

  private place(ref: InvRef, idx: number): void {
    const p = this.pick;
    this.pick = null;
    this.lastKey = '';
    if (p && !(sameRef(p.ref, ref) && p.idx === idx)) {
      this.ctx.submit({ k: 'moveSlot', from: p.ref, fromIdx: p.idx, to: ref, toIdx: idx });
    }
    this.refresh();
  }

  dispose(): void {
    this.root.remove();
  }
}
