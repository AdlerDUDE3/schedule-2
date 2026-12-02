import { App } from './app';
import { runDevGame } from './game/devGame';
import { runDevLineup } from './game/devLineup';
import { runDevWorld } from './game/devWorld';
import { createRenderer } from './render/renderer';
import { playIntro } from './ui/cinematic';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const renderer = createRenderer(canvas);
const view = new URLSearchParams(location.search).get('view');
if (view === 'world') runDevWorld(renderer, canvas, ui);
else if (view === 'game') runDevGame(renderer, canvas, ui);
else if (view === 'lineup') runDevLineup(renderer);
else if (view === 'intro') void playIntro(renderer, ui, 'medium', Number(new URLSearchParams(location.search).get('t') ?? 0));
else void new App(renderer, canvas, ui).run();
