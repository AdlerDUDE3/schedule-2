/** Short messages stacked at the top of the screen; `corner` ones are small (e.g. "Saved"). */
export class Toasts {
  private box: HTMLDivElement;
  private corner: HTMLDivElement;

  constructor(root: HTMLElement) {
    this.box = document.createElement('div');
    this.box.className = 'toasts';
    this.corner = document.createElement('div');
    this.corner.className = 'toast-corner';
    root.append(this.box, this.corner);
  }

  show(text: string, ms = 3200): void {
    // collapse an identical toast that is still on screen
    for (const el of Array.from(this.box.children) as HTMLElement[]) {
      if (el.dataset.text === text && !el.classList.contains('out')) {
        el.remove();
      }
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    el.dataset.text = text;
    el.dataset.testid = 'toast';
    this.box.appendChild(el);
    while (this.box.children.length > 4) this.box.firstElementChild?.remove();
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 400);
  }

  small(text: string, ms = 1600): void {
    this.corner.textContent = text;
    this.corner.classList.add('on');
    clearTimeout((this.corner as unknown as { _t?: number })._t);
    (this.corner as unknown as { _t?: number })._t = window.setTimeout(() => this.corner.classList.remove('on'), ms);
  }

  dispose(): void {
    this.box.remove();
    this.corner.remove();
  }
}
