import type { Intent } from '../core/intents';
import { DIALOGS, type DialogDef } from '../data/dialogs';

const CHARS_PER_SEC = 55;

/** Draws Uncle Dez: weathered face, grey stubble, faded trucker cap, aviators. Original design. */
export function drawDezPortrait(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  const S = W / 120;
  g.save();
  g.scale(S, S);
  // background: payphone-booth glow
  const bg = g.createLinearGradient(0, 0, 0, 120);
  bg.addColorStop(0, '#3a5f8f');
  bg.addColorStop(1, '#1b2a40');
  g.fillStyle = bg;
  g.fillRect(0, 0, 120, 120);
  g.fillStyle = 'rgba(255,255,255,.06)';
  for (let i = 0; i < 6; i++) g.fillRect(i * 22 - 4, 0, 8, 120);
  // shoulders: denim jacket with a sherpa collar over a flannel
  g.fillStyle = '#3f5f86';
  g.beginPath();
  g.ellipse(60, 128, 52, 30, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#b8342e';
  g.beginPath();
  g.moveTo(46, 100);
  g.lineTo(60, 120);
  g.lineTo(74, 100);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 1.5;
  for (const x of [52, 60, 68]) {
    g.beginPath();
    g.moveTo(x, 100);
    g.lineTo(x, 120);
    g.stroke();
  }
  g.fillStyle = '#efe4cf';
  g.beginPath();
  g.ellipse(40, 102, 11, 6, 0.5, 0, Math.PI * 2);
  g.ellipse(80, 102, 11, 6, -0.5, 0, Math.PI * 2);
  g.fill();
  // neck
  g.fillStyle = '#b97c55';
  g.fillRect(51, 82, 18, 18);
  // ears
  g.fillStyle = '#c4865d';
  g.beginPath();
  g.ellipse(33, 62, 5, 8, 0, 0, Math.PI * 2);
  g.ellipse(87, 62, 5, 8, 0, 0, Math.PI * 2);
  g.fill();
  // head
  const skin = g.createRadialGradient(54, 52, 6, 60, 60, 34);
  skin.addColorStop(0, '#d9a07a');
  skin.addColorStop(1, '#b57650');
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(60, 62, 27, 31, 0, 0, Math.PI * 2);
  g.fill();
  // grey stubble and mustache
  g.fillStyle = 'rgba(150,146,140,.55)';
  g.beginPath();
  g.ellipse(60, 79, 21, 13, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = 'rgba(120,116,110,.6)';
  for (let i = 0; i < 70; i++) {
    const a = Math.PI * (i / 70);
    const r = 15 + ((i * 7) % 6);
    g.fillRect(60 + Math.cos(a) * r - 0.5, 76 + Math.sin(a) * r * 0.65, 1, 1);
  }
  g.fillStyle = '#8c857c';
  g.beginPath();
  g.moveTo(44, 75);
  g.quadraticCurveTo(60, 66, 76, 75);
  g.quadraticCurveTo(68, 79, 60, 76);
  g.quadraticCurveTo(52, 79, 44, 75);
  g.fill();
  // mouth: a dry half-smirk
  g.strokeStyle = '#6b3a2a';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(53, 82);
  g.quadraticCurveTo(61, 84, 68, 80);
  g.stroke();
  // nose
  g.fillStyle = 'rgba(140,80,50,.5)';
  g.beginPath();
  g.ellipse(60, 66, 5, 7, 0, 0, Math.PI * 2);
  g.fill();
  // aviator sunglasses
  g.fillStyle = '#2a2420';
  g.strokeStyle = '#c9a85a';
  g.lineWidth = 1.6;
  for (const x of [48, 72]) {
    g.beginPath();
    g.moveTo(x - 10, 52);
    g.lineTo(x + 10, 52);
    g.quadraticCurveTo(x + 10, 64, x, 64);
    g.quadraticCurveTo(x - 10, 64, x - 10, 52);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.moveTo(58, 53);
  g.lineTo(62, 53);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.fillRect(41, 54, 5, 2);
  g.fillRect(65, 54, 5, 2);
  // brows peeking over
  g.strokeStyle = '#7d766c';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(40, 47);
  g.lineTo(55, 46);
  g.moveTo(65, 46);
  g.lineTo(80, 48);
  g.stroke();
  // trucker cap: faded orange front, mesh back, frayed brim
  g.fillStyle = '#4a4f55';
  g.beginPath();
  g.ellipse(60, 40, 30, 17, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#d9772f';
  g.beginPath();
  g.ellipse(60, 40, 22, 17, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#e9e1cf';
  g.fillRect(52, 29, 16, 8);
  g.fillStyle = '#2f6fb8';
  g.font = 'bold 6px sans-serif';
  g.textAlign = 'center';
  g.fillText('BAIT', 60, 35.5);
  g.fillStyle = '#b8632a';
  g.beginPath();
  g.ellipse(60, 41, 31, 5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * Bottom-of-screen conversation box: portrait, typed-out text, numbered choices (keys 1–4 or
 * click). Finishing the conversation submits `dialogDone`.
 */
export class DialogUi {
  onClose: () => void = () => undefined;
  private root: HTMLDivElement;
  private name: HTMLDivElement;
  private text: HTMLDivElement;
  private choices: HTMLDivElement;
  private def: DialogDef | null = null;
  private node = '';
  private shown = 0;
  private full = '';
  private onKey = (e: KeyboardEvent): void => this.key(e);

  constructor(
    parent: HTMLElement,
    private submit: (i: Intent) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'dialog';
    this.root.dataset.testid = 'dialog';
    const portrait = document.createElement('canvas');
    portrait.className = 'dialog-portrait';
    portrait.width = 240;
    portrait.height = 240;
    drawDezPortrait(portrait);
    const main = document.createElement('div');
    main.className = 'dialog-main';
    this.name = document.createElement('div');
    this.name.className = 'dialog-name';
    this.text = document.createElement('div');
    this.text.className = 'dialog-text';
    this.text.onclick = () => this.skipTyping();
    this.choices = document.createElement('div');
    this.choices.className = 'dialog-choices';
    main.append(this.name, this.text, this.choices);
    this.root.append(portrait, main);
    parent.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.def !== null;
  }

  open(id: string): void {
    const def = DIALOGS[id];
    if (!def) return;
    this.def = def;
    this.name.textContent = def.speaker;
    this.root.classList.add('on');
    window.addEventListener('keydown', this.onKey);
    this.goto(def.start);
  }

  private goto(node: string): void {
    const n = this.def?.nodes[node];
    if (!n) return;
    this.node = node;
    this.full = n.text;
    this.shown = 0;
    this.text.textContent = '';
    this.choices.innerHTML = '';
    this.choices.style.visibility = 'hidden';
    n.choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'dialog-choice';
      b.dataset.testid = `choice-${i + 1}`;
      b.innerHTML = `<span class="dialog-key">${i + 1}</span>`;
      b.append(document.createTextNode(c.label));
      b.onclick = () => this.choose(i);
      this.choices.appendChild(b);
    });
  }

  private skipTyping(): void {
    this.shown = this.full.length;
    this.text.textContent = this.full;
    this.choices.style.visibility = '';
  }

  private choose(i: number): void {
    if (!this.def) return;
    if (this.shown < this.full.length) {
      this.skipTyping();
      return;
    }
    const c = this.def.nodes[this.node]?.choices[i];
    if (!c) return;
    if (c.next) this.goto(c.next);
    else this.finish();
  }

  private finish(): void {
    const def = this.def;
    this.close();
    if (def) this.submit({ k: 'dialogDone', dialog: def.id });
  }

  /** Closes without finishing (the call can be made again). */
  close(): void {
    if (!this.def) return;
    this.def = null;
    this.root.classList.remove('on');
    window.removeEventListener('keydown', this.onKey);
    this.onClose();
  }

  private key(e: KeyboardEvent): void {
    if (/^Digit[1-4]$/.test(e.code)) {
      e.preventDefault();
      this.choose(Number(e.code.slice(5)) - 1);
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (this.shown < this.full.length) this.skipTyping();
      else if (this.def?.nodes[this.node]?.choices.length === 1) this.choose(0);
    }
  }

  update(dt: number): void {
    if (!this.def || this.shown >= this.full.length) return;
    this.shown = Math.min(this.full.length, this.shown + dt * CHARS_PER_SEC);
    this.text.textContent = this.full.slice(0, Math.floor(this.shown));
    if (this.shown >= this.full.length) this.choices.style.visibility = '';
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }
}
