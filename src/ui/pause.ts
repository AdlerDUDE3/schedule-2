import { Sfx } from '../audio/sfx';
import type { SettingsPanel } from './settings';

export interface PauseOpts {
  host: boolean;
  code: string;
  settings: SettingsPanel;
  onResume(): void;
  onSave(): void;
  onExport(): void;
  onQuit(): void;
}

/** Esc menu: Resume, Settings, Save Now / Export Save (host), room code, Quit to Menu. */
export class PauseMenu {
  private root: HTMLDivElement;
  private box: HTMLDivElement;
  private openFlag = false;

  constructor(
    parent: HTMLElement,
    private o: PauseOpts,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'pause';
    this.root.dataset.testid = 'pause';
    this.box = document.createElement('div');
    this.box.className = 'pause-box';
    this.root.appendChild(this.box);
    parent.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.openFlag;
  }

  private btn(label: string, cls: string, onClick: () => void, testid?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    if (testid) b.dataset.testid = testid;
    b.onclick = () => {
      Sfx.play('click');
      onClick();
    };
    this.box.appendChild(b);
    return b;
  }

  open(): void {
    this.openFlag = true;
    this.root.classList.add('on');
    this.main();
  }

  private main(): void {
    this.box.innerHTML = '<div class="pause-title">Paused</div>';
    this.btn('Resume', 'btn primary big', () => this.o.onResume(), 'pause-resume');
    this.btn('Settings', 'btn big', () => this.settings());
    if (this.o.host) {
      this.btn('Save Now', 'btn big', () => this.o.onSave(), 'pause-save');
      this.btn('Export Save', 'btn big', () => this.o.onExport());
    }
    if (this.o.code) {
      const code = this.btn(`Room code: ${this.o.code}  ⧉`, 'btn big pause-code', () => {
        void navigator.clipboard?.writeText(this.o.code).then(() => (code.textContent = 'Copied!'));
        setTimeout(() => (code.textContent = `Room code: ${this.o.code}  ⧉`), 1400);
      });
    }
    this.btn('Quit to Menu', 'btn big danger', () => this.o.onQuit(), 'pause-quit');
  }

  private settings(): void {
    this.box.innerHTML = '<div class="pause-title">Settings</div>';
    const body = document.createElement('div');
    body.className = 'pause-settings';
    this.box.appendChild(body);
    this.o.settings.mount(body);
    this.btn('Back', 'btn primary', () => this.main());
  }

  close(): void {
    this.openFlag = false;
    this.root.classList.remove('on');
  }

  dispose(): void {
    this.root.remove();
  }
}
