/** Tiny DOM helper: creates an element with an optional class and text. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function button(label: string, cls: string, onClick: () => void, testid?: string): HTMLButtonElement {
  const b = el('button', cls, label);
  b.addEventListener('click', onClick);
  if (testid) b.dataset.testid = testid;
  return b;
}
