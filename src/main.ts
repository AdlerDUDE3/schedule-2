import { loadLocalAppearance } from './character/appearance';
import { runDevWorld } from './game/devWorld';
import { createRenderer } from './render/renderer';
import { runCreator } from './ui/creator';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const renderer = createRenderer(canvas);
if (new URLSearchParams(location.search).get('view') === 'world') runDevWorld(renderer, canvas, ui);
else void runCreator(renderer, ui, loadLocalAppearance());
