# Supply X

A co-op 3D crime and business simulator set in **Blackwater Bay**, playable in the browser with 1–4 players.
You roll into town in a beat-up RV with nothing but a phone number from your Uncle Dez. Everyone in the
crew shares one empire, with one credit card, one XP bar and one story, but each player has their own
cash, inventory, health and look.

**Play:** https://adlerdude3.github.io/schedule-2/

> Stage 1 (this build) covers the arrival: the character creator, hosting and joining, the RV, the intro
> drive, the first three story missions, the phone, saving and the town itself. Products, suppliers,
> dealers and the rest of the business come in later stages.

## How to play

1. **Make your character.** The first time you open the game you'll see the creator. Pick a build,
   face, hair, clothes and colours, or hit 🎲 Randomize. You can change it later with **Edit Character**.
2. **Host or join.**
   - **Host Game:** pick a save slot (New or Continue). You get a 5-letter **room code**; send it to your
     friends. Press **Start** when everyone's in.
   - **Join Game:** type the host's room code. If the host has already started, you drop straight in.
3. **Follow the phone.** Your objective is always at the top right, and the phone (**Tab**, or **M** for
   the map) has your messages, a map with the next marker and the mission list.

The host's browser runs the world. If the host leaves, the session ends for everyone. Only the host's
browser saves: it autosaves every minute and after each mission, and **Save Now** is in the pause menu.
Saves can be exported and imported as `.json` files from the slot screen.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look (click the game to capture the mouse) |
| Shift | Sprint |
| Space | Jump |
| C | Crouch |
| E | Interact / pick up / open |
| V | Toggle first / third person |
| I | Inventory |
| 1–9 | Select hotbar slot |
| Tab | Phone |
| M | Phone map |
| Esc | Close menu / pause |
| Space or Esc (in the intro) | Skip cinematic |

Mouse sensitivity, invert Y, volume and graphics quality (Low / Medium / High) are under **Settings** in
the main menu, the pause menu and the phone.

## Multiplayer notes

- Peer-to-peer over WebRTC (PeerJS). No account or server of our own is needed; the PeerJS public
  broker is only used to find each other.
- Up to 4 players per room. Opening the same game twice in one browser is blocked ("already in this
  game in another tab").
- Some strict corporate or school networks block WebRTC. If joining always fails, try another network.

## Local development

Requires Node 22+.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173/schedule-2/

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm test` | Unit tests (Vitest) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the built `dist/` on port 4173 |
| `npm run e2e` | Two-tab multiplayer smoke test against `vite preview` (run `npm run build` first; needs Playwright with Chromium) |

Handy URL parameters while developing:

- `?net=local&pid=a`: use an in-browser transport (BroadcastChannel) instead of WebRTC, and pretend to be
  player `a`. Open a second tab with `pid=b` to test multiplayer on one machine.
- `?debug=1`: FPS / draw-call overlay and `window.__supplyx` test hooks.
- `?view=game`: jump straight into a solo game, skipping the menus. Add `at=x,z`, `time=<minutes>`,
  or `tp=1` (third person).
- `?view=world`, `?view=lineup`, `?view=intro`: the free-fly world viewer, the character line-up and the
  intro cinematic on its own.

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes `dist/` to GitHub
Pages. The site is served under `/schedule-2/`, which is set as `base` in `vite.config.ts`.

## Credits

An original game in the open-world crime-business genre. Every model, texture, sound and line of
dialogue is made in code in this repository. There are no external art or audio assets.
