import { loadLocalAppearance } from './character/appearance';
import { createRenderer } from './render/renderer';
import { runCreator } from './ui/creator';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const renderer = createRenderer(canvas);
void runCreator(renderer, ui, loadLocalAppearance());
