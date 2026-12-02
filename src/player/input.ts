const BLOCK_DEFAULT = new Set(['Tab', 'Space', 'KeyC', 'ArrowUp', 'ArrowDown']);

/** Keyboard + mouse state with pointer lock. */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private dx = 0;
  private dy = 0;
  locked = false;
  /** When false, clicking the canvas does not grab the mouse (menus open). */
  allowLock = true;
  mouseDown = false;
  private cleanup: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, target: Window | Document | HTMLElement = window): void => {
      target.addEventListener(t, f as EventListener);
      this.cleanup.push(() => target.removeEventListener(t, f as EventListener));
    };
    on('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    on('keyup', (e) => this.down.delete(e.code));
    on('blur', () => this.down.clear());
    on('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    on('mousedown', (e) => {
      if (e.button === 0) this.mouseDown = true;
    });
    on('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    const onLock = (): void => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.down.clear();
    };
    document.addEventListener('pointerlockchange', onLock);
    this.cleanup.push(() => document.removeEventListener('pointerlockchange', onLock));
    const onClick = (): void => {
      if (this.allowLock && !this.locked) this.lock();
    };
    canvas.addEventListener('click', onClick);
    this.cleanup.push(() => canvas.removeEventListener('click', onClick));
  }

  lock(): void {
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r instanceof Promise) r.catch(() => undefined);
    } catch {
      /* pointer lock unavailable (e.g. headless) */
    }
  }

  unlock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  consumePressed(code: string): boolean {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  consumeMouse(): [number, number] {
    const r: [number, number] = [this.dx, this.dy];
    this.dx = 0;
    this.dy = 0;
    return r;
  }

  /** Clears one-shot presses at the end of a frame. */
  endFrame(): void {
    this.pressed.clear();
  }

  dispose(): void {
    for (const c of this.cleanup) c();
  }
}
