import { loadLocalAppearance } from './character/appearance';
import { runDevGame } from './game/devGame';
import { runDevLineup } from './game/devLineup';
import { runDevWorld } from './game/devWorld';
import { createRenderer } from './render/renderer';
import { runCreator } from './ui/creator';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const renderer = createRenderer(canvas);
const view = new URLSearchParams(location.search).get('view');
if (view === 'world') runDevWorld(renderer, canvas, ui);
else if (view === 'game') runDevGame(renderer, canvas, ui);
else if (view === 'lineup') runDevLineup(renderer);
else void runCreator(renderer, ui, loadLocalAppearance());
