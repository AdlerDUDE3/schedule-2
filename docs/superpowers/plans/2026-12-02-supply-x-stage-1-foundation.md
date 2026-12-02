# Supply X — Stage 1 (Playable Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser build where 1–4 friends make characters, one hosts and the
rest join with a room code, then together walk around Pinecrest RV Park and the
first bit of Blackwater Bay in first or third person. It includes the RV
interior, inventory, phone, opening cinematic, tutorial missions 1–3, and
saving.

**Architecture:** Vite + TypeScript + Three.js static site deployed to GitHub
Pages. All game rules live in pure, serializable `WorldState` functions
(`src/core`), which the host runs. Clients send intents and receive throttled
full-state snapshots plus 20 Hz pose relays over a pluggable `Transport`
(PeerJS for real play, BroadcastChannel for same-browser testing, in-memory for
unit tests). Rendering (`src/render`, `src/world`, `src/character`) and DOM UI
(`src/ui`) only read the state.

**Tech Stack:** three@0.187.0, @types/three@0.187.0, peerjs@1.5.5,
idb-keyval@6.2.1, vite@7.3.8, vitest@4.1.12, typescript@5.9.3. Playwright
1.63.0 is preinstalled (use `require('playwright')`, don't install it).

**Spec:** `docs/superpowers/specs/2026-12-02-supply-x-design.md` (Stage 1 =
§25 item 1; also §5, §7, §8, §9, §10, §11, §12, §16, §24).

## Global Constraints

- Title "Supply X"; city "Blackwater Bay"; store "Pump N' Go"; uncle "Uncle Dez". No Schedule I names, map, characters or UI copied.
- Static site only. `vite.config.ts` `base: '/schedule-2/'` (repo `AdlerDUDE3/schedule-2`).
- Max 4 players including the host.
- Shared (org) state: card balance, XP/level, missions, story flags, phone messages, containers in properties. Per player: cash, inventory, health, appearance, position.
- 1 in-game hour = 60 real seconds. New game starts Day 1 at 18:30.
- First person by default; **V** toggles third person.
- Controls: WASD, mouse, Shift sprint, Space jump, Ctrl crouch, E interact, 1–9 hotbar, I backpack, TAB phone, V camera, M map, Esc pause.
- All 3D models are built in code; all SFX are generated with Web Audio. No downloaded assets.
- Performance: ≤ 300 draw calls in the outdoor scene (merge static geometry per material, instance trees and lamps); 60 fps target.
- No interactable object or menu button that does nothing. Stage-2 objects are decoration (no prompt) until they work.
- Settings are stored in localStorage per viewer (wrapped in try/catch). World saves go in IndexedDB on the host.

## Review Focus

1. Host closes the tab mid-game → within 5 s every client shows "Host left — session ended" and returns to the main menu, with no console errors (Task 6, Task 13 e2e).
2. A 5th player joins → they see "Room is full (4/4)", and the 4 players already in are unaffected (Task 6).
3. A wrong room code or unreachable PeerJS service → "Couldn't find that room" or "Connection failed" within 10 s, never an endless spinner (Task 6).
4. Importing a corrupt, foreign or newer-version save file → a clear error, and the target slot is left untouched (Task 3).
5. The same `playerId` joins twice (two tabs) → the second is rejected with "You're already in this game in another tab". A player who rejoins later gets back their cash, inventory and position (Task 6).

---

## File Structure

```
index.html                     canvas + #ui root
vite.config.ts  tsconfig.json  package.json
.github/workflows/deploy.yml   build + deploy to GitHub Pages
src/main.ts                    boot flow (menu → creator → lobby → game)
src/game.ts                    Game class: owns renderer, world, player, session, loop
src/core/state.ts              WorldState types, createNewWorld(), ensurePlayer()
src/core/items.ts              ITEMS table
src/core/inventory.ts          slot inventory ops
src/core/clock.ts              time advance, formatting, sky keyframes, sleep rule
src/core/save.ts               serialize/deserialize/migrate, slots, export/import
src/core/intents.ts            Intent union + applyIntent() (host rules)
src/core/missions.ts           mission engine
src/data/missions.ts           missions 1–3
src/data/dialogs.ts            Dez call dialog + phone messages
src/net/messages.ts            NetMessage union + parseMessage()
src/net/transport.ts           Transport/Connection interfaces + MemoryTransport
src/net/peerTransport.ts       PeerJS implementation
src/net/localTransport.ts      BroadcastChannel implementation (?net=local)
src/net/session.ts             HostSession / ClientSession
src/character/appearance.ts    Appearance type, option counts, palettes, validate, randomize
src/character/model.ts         buildCharacter(appearance) → CharacterRig; animateRig()
src/physics/collision.ts       CollisionWorld (AABB), moveAndCollide()
src/player/input.ts            keyboard/mouse/pointer-lock state
src/player/controller.ts       movement + FP/TP camera
src/render/renderer.ts         WebGLRenderer, scene, resize, quality settings
src/render/sky.ts              sun/ambient/fog/sky colors from clock
src/render/textures.ts         canvas textures (windows, signs, asphalt, wood)
src/world/layout.ts            map data: roads, lots, buildings, POIs, areas, bounds
src/world/builders.ts          makeBuilding/makeRoad/makeTree/makeLamp/... (merge-friendly)
src/world/city.ts              buildCity(layout) → { group, collision, interactables }
src/world/rv.ts                RV exterior + interior
src/world/remotePlayers.ts     remote avatars, interpolation, name tags
src/interaction/interact.ts    Interactable registry, look-at raycast, prompt
src/ui/styles.css              all UI styles
src/ui/menu.ts  creator.ts  lobby.ts  hud.ts  inventoryUi.ts  phone.ts
src/ui/dialog.ts  pause.ts  settings.ts  toast.ts  cinematic.ts
src/audio/sfx.ts               Web Audio SFX + ambience + radio loop
tests/unit/*.test.ts           Vitest
tests/e2e/smoke.mjs            Playwright two-page smoke test
```

---

### Task 1: Project scaffold and Pages deploy

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/ui/styles.css`, `.github/workflows/deploy.yml`, `.gitignore`, `tests/unit/sanity.test.ts`, `README.md`

**Interfaces:** Produces npm scripts `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `test` (`vitest run`), `e2e` (`node tests/e2e/smoke.mjs`).

- [ ] **Step 1:** Write `package.json` with the pinned versions from Tech Stack, plus `vite.config.ts` (`base: '/schedule-2/'`, `test.environment: 'node'`), strict `tsconfig.json` (`"strict": true`, `"noUncheckedIndexedAccess": true`, `"moduleResolution": "bundler"`, `"types": ["vite/client"]`).
- [ ] **Step 2:** `index.html` has `<canvas id="game">` and `<div id="ui">`. `main.ts` renders a spinning low-poly cube with Three.js and a "Supply X" title in `#ui`.
- [ ] **Step 3:** Write `tests/unit/sanity.test.ts` with `expect(1 + 1).toBe(2)`. Run `npm install && npm test`. Expected: 1 passed.
- [ ] **Step 4:** Run `npm run build`. Expected: `dist/index.html` exists and its asset URLs start with `/schedule-2/`.
- [ ] **Step 5:** Write `deploy.yml`: on push to `main`, run `npm ci`, `npm test`, `npm run build`, then `actions/upload-pages-artifact@v3` (path `dist`) and `actions/deploy-pages@v4`, with `permissions: pages: write, id-token: write`.
- [ ] **Step 6:** Commit and push. Tell the owner to set GitHub → Settings → Pages → Source = "GitHub Actions" if the deploy job reports Pages isn't enabled.

### Task 2: Core state, items, inventory, clock

**Files:** Create `src/core/state.ts`, `src/core/items.ts`, `src/core/inventory.ts`, `src/core/clock.ts`; Test `tests/unit/inventory.test.ts`, `tests/unit/clock.test.ts`, `tests/unit/state.test.ts`

**Interfaces (Produces):**
```ts
// items.ts
export interface ItemDef { id: string; name: string; icon: string /* emoji or short glyph for Stage 1 */; maxStack: number; description: string }
export const ITEMS: Record<string, ItemDef>  // stage-1 ids: seed_swamp_skunk (max 20), soil_bag (10), planter_basic (1), watering_can (1), baggie (50), dez_note (1), snack_bar (10)
// inventory.ts
export interface ItemStack { itemId: string; qty: number }
export interface Inventory { slots: (ItemStack | null)[] }
export function createInventory(size: number): Inventory
export function addItem(inv: Inventory, itemId: string, qty: number): number      // returns qty that did NOT fit; fills existing stacks first, then empty slots
export function removeItem(inv: Inventory, itemId: string, qty: number): boolean  // all-or-nothing
export function countItem(inv: Inventory, itemId: string): number
export function moveSlot(from: Inventory, fromIdx: number, to: Inventory, toIdx: number): void // merge if same item (respect maxStack), else swap
export const PLAYER_INV_SIZE = 21 // slots 0–8 hotbar, 9–20 backpack
// clock.ts
export interface GameTime { day: number; minutes: number } // minutes 0..1439.999
export const REAL_SECONDS_PER_GAME_MINUTE = 1
export function advanceTime(t: GameTime, realSeconds: number): GameTime
export function formatClock(t: GameTime): string            // "6:30 PM"
export function canSleep(t: GameTime): boolean              // true for 20:00 ≤ m or m < 4:00
export function wakeTime(t: GameTime): GameTime             // next 07:00 (same day if before 07:00, else day+1)
export function sunFactor(minutes: number): number          // 0 at night, 1 at noon; sunrise 06:00, sunset 19:30, smooth ramps of 60 min
// state.ts
export interface Pose { p: [number, number, number]; yaw: number; pitch: number; anim: 'idle'|'walk'|'run'|'crouch'|'jump'; tp: boolean }
export interface PlayerRecord { id: string; name: string; appearance: Appearance; cash: number; health: number; inventory: Inventory; pose: Pose; area: string }
export interface PhoneMessage { id: string; from: string; text: string; day: number; minutes: number; read: boolean }
export interface MissionProgress { active: string[]; completed: string[]; objectiveIndex: Record<string, number> }
export interface OrgState { cardBalance: number; xp: number; flags: Record<string, boolean>; missions: MissionProgress; messages: PhoneMessage[] }
export interface WorldState { version: 1; seed: number; time: GameTime; org: OrgState; players: Record<string, PlayerRecord>; containers: Record<string, Inventory>; sleeping: string[] /* playerIds in a bed */ }
export const START_CARD = 500, START_CASH = 100
export function createNewWorld(seed: number): WorldState  // time {day:1, minutes:1110}; containers rv_shelf(10), rv_fridge(4), rv_cupboard(4), crate_dez(8) pre-filled: seed_swamp_skunk×5, soil_bag×2, planter_basic×1, watering_can×1, baggie×20, dez_note×1
export function ensurePlayer(s: WorldState, id: string, name: string, appearance: Appearance): PlayerRecord // creates with START_CASH, empty PLAYER_INV_SIZE inventory, spawn pose inside RV; existing → update name/appearance only
export function xpToNext(level: number): number // Math.round(120 * 1.11 ** (level - 1))
export function levelFromXp(xp: number): { level: number; into: number; need: number }
```
(`Appearance` comes from Task 4. Create `src/character/appearance.ts` with just the type now if needed, and Task 4 fills it in.)

- [ ] **Step 1: Write failing tests**
  - `addItem` into an empty 3-slot inventory with `baggie` qty 120 (maxStack 50) → returns 0 and slots = 50, 50, 20. With qty 160 → returns 10.
  - `removeItem(inv,'baggie',200)` with only 120 present → false and the inventory is unchanged.
  - `moveSlot` merging 45 + 10 baggies → target 50, source 5. Different items → swapped.
  - `advanceTime({day:1,minutes:1430}, 20)` → `{day:2, minutes:10}`. `formatClock({day:1,minutes:1110})` → `"6:30 PM"`. `formatClock({day:1,minutes:0})` → `"12:00 AM"`.
  - `canSleep` is true at 1200 and 120, false at 1100 and 300. `wakeTime({day:1,minutes:1300})` → `{day:2,minutes:420}`. `wakeTime({day:2,minutes:100})` → `{day:2,minutes:420}`.
  - `sunFactor(720)` = 1, `sunFactor(0)` = 0, `sunFactor(1170)` is between 0 and 1.
  - `createNewWorld(1)`: card 500, time 18:30, `crate_dez` has 5 seeds. `ensurePlayer` twice with the same id keeps cash after it's been changed to 777.
  - `xpToNext(1)` = 120, `xpToNext(2)` = 133. `levelFromXp(130)` → `{level:2, into:10, need:133}`.
- [ ] **Step 2:** Run `npx vitest run tests/unit` → FAIL (modules missing).
- [ ] **Step 3:** Implement the four modules.
- [ ] **Step 4:** Run `npm test` → all pass.
- [ ] **Step 5:** Commit `feat(core): world state, items, inventory, clock`.

### Task 3: Save system

**Files:** Create `src/core/save.ts`; Test `tests/unit/save.test.ts`

**Interfaces (Produces):**
```ts
export const SAVE_FORMAT = 'supply-x-save', SAVE_VERSION = 1
export interface SaveFile { format: typeof SAVE_FORMAT; version: number; savedAt: string; slot: 1|2|3; summary: { day: number; card: number; players: string[] }; state: WorldState }
export class SaveError extends Error {}
export function serializeSave(state: WorldState, slot: 1|2|3, now?: Date): SaveFile
export function deserializeSave(raw: unknown): SaveFile   // throws SaveError("Not a Supply X save file" | "Save is from a newer version of Supply X" | "Save file is damaged")
export function migrate(file: SaveFile): SaveFile          // version 1 → identity (migration table pattern)
export interface SaveStore { get(key: string): Promise<unknown>; set(key: string, v: unknown): Promise<void> }
export function idbStore(): SaveStore                      // idb-keyval
export async function writeSlot(store: SaveStore, file: SaveFile): Promise<void>  // key `supplyx/save/${slot}`
export async function readSlot(store: SaveStore, slot: 1|2|3): Promise<SaveFile | null>
export async function listSlots(store: SaveStore): Promise<(SaveFile['summary'] & { slot: number; savedAt: string } | null)[]>
export function exportFileName(file: SaveFile): string     // `supply-x-slot${slot}-day${day}.json`
```

- [ ] **Step 1: Write failing tests** with an in-memory `SaveStore`:
  - Round trip: `deserializeSave(JSON.parse(JSON.stringify(serializeSave(s,1))))` deep-equals the original state.
  - `deserializeSave({foo:1})` throws "Not a Supply X save file". A `version: 99` file throws "newer version". `state.players` = `"x"` throws "damaged".
  - Importing a bad file through `importInto(store, slot, text)` (add `export async function importInto(store, slot, text: string): Promise<SaveFile>`) leaves the existing slot value unchanged.
  - `listSlots` returns `[summary, null, null]` after writing slot 1.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (structural validation of the required keys and types only, not a schema library). **Step 4:** Run → PASS. **Step 5:** Commit `feat(core): save slots, export/import, migration`.

### Task 4: Character appearance, model, and creator screen

**Files:** Create `src/character/appearance.ts`, `src/character/model.ts`, `src/ui/creator.ts`; Test `tests/unit/appearance.test.ts`

**Interfaces (Produces):**
```ts
export interface Appearance { name: string; build: number; skin: number; face: number; eyes: number; brows: number; mouth: number; facialHair: number; hair: number; hairColor: number; topStyle: number; topColor: number; pantsStyle: number; pantsColor: number; shoesColor: number; hat: number; hatColor: number; glasses: number }
export const OPTION_COUNTS: Omit<Record<keyof Appearance, number>, 'name'> // build 3, skin 12, face 3, eyes 6, brows 5, mouth 5, facialHair 5, hair 10, hairColor 12, topStyle 4 (tee, hoodie, jacket, tank), topColor 12, pantsStyle 3 (jeans, cargo, shorts), pantsColor 12, shoesColor 12, hat 3 (none, cap, beanie), hatColor 12, glasses 4 (none + 3)
export const SKIN_TONES: string[]; export const COLORS: string[]  // 12 each; original palette
export function validateAppearance(x: unknown): Appearance  // clamp each field into [0,count), trim name to 1–16 chars, default "Player"
export function randomAppearance(rng: () => number): Appearance
export function loadLocalAppearance(): Appearance | null; export function saveLocalAppearance(a: Appearance): void
// model.ts
export interface CharacterRig { root: THREE.Group; head: THREE.Object3D; torso: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D }
export function buildCharacter(a: Appearance): CharacterRig   // ~1.8 m tall, head ≈ 1.3× realistic scale, rounded low-poly; face features are canvas-texture decals on the head front
export function animateRig(rig: CharacterRig, anim: Pose['anim'], t: number, speed: number): void // limb swing sin(t*k), crouch lowers root, jump tucks legs
```

- [ ] **Step 1: Failing tests:** `validateAppearance({skin: 99, name: '   '})` → skin 11, name "Player". `validateAppearance('nope')` returns a valid default. `randomAppearance` with a seeded rng returns values inside every `OPTION_COUNTS` range across 200 runs.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement `appearance.ts`. **Step 4:** Run → PASS.
- [ ] **Step 5:** Implement `model.ts` and `creator.ts`. The creator has a left panel of categories with ◀ ▶ pickers and colour swatches, a name field, Randomize, and Continue. A right-side Three.js preview turntable can be dragged to rotate and plays the idle animation. On Continue it calls `saveLocalAppearance` and resolves a `Promise<Appearance>`.
- [ ] **Step 6:** Manual check with `npm run dev`. Every picker visibly changes the model, and a page reload keeps the appearance. Commit `feat(character): appearance, procedural model, creator`.

### Task 5: Network messages and transports

**Files:** Create `src/net/messages.ts`, `src/net/transport.ts`, `src/net/peerTransport.ts`, `src/net/localTransport.ts`; Test `tests/unit/messages.test.ts`

**Interfaces (Produces):**
```ts
export const PROTOCOL = 1
export type ClientMsg =
  | { t: 'hello'; protocol: number; playerId: string; name: string; appearance: Appearance }
  | { t: 'pose'; pose: Pose }
  | { t: 'intent'; seq: number; intent: Intent }
export type HostMsg =
  | { t: 'welcome'; playerId: string; state: WorldState; inGame: boolean }
  | { t: 'reject'; reason: string }
  | { t: 'state'; state: WorldState }
  | { t: 'poses'; poses: Record<string, Pose> }
  | { t: 'result'; seq: number; ok: boolean; error?: string }
  | { t: 'start' }                                   // lobby → game
  | { t: 'fx'; fx: ClientEffect }                    // one-off: toast, sound, dialog open, cinematic
export type NetMessage = ClientMsg | HostMsg
export function parseClientMsg(raw: unknown): ClientMsg | null  // null on bad shape
export function parseHostMsg(raw: unknown): HostMsg | null
// transport.ts
export interface Connection { send(m: NetMessage): void; onMessage(cb: (m: unknown) => void): void; onClose(cb: () => void): void; close(): void }
export interface Transport { host(code: string): Promise<{ onConnection(cb: (c: Connection) => void): void; close(): void }>; join(code: string, timeoutMs?: number): Promise<Connection> }
export class TransportError extends Error { constructor(public kind: 'not-found' | 'unreachable' | 'taken', msg: string) }
export class MemoryTransport implements Transport {}  // for unit tests, shared registry object
export function makeRoomCode(rng: () => number): string // 5 chars from "ABCDEFGHJKMNPQRSTUVWXYZ"
export function peerIdFor(code: string): string        // `supplyx-${code.toLowerCase()}`
export function pickTransport(search: string): Transport // '?net=local' → LocalTransport, else PeerTransport
```
(`Intent` and `ClientEffect` are defined in Task 6. Declare them in `src/core/intents.ts` as type-only stubs first.)

- [ ] **Step 1: Failing tests:** `parseClientMsg({t:'pose', pose:{p:[0,0,0],yaw:0,pitch:0,anim:'walk',tp:false}})` → object. A `pose` with `p` of length 2 → null. `{t:'hack'}` → null. `makeRoomCode` returns `/^[A-HJ-NP-Z]{5}$/`. A MemoryTransport `join('ZZZZZ')` with no host rejects with kind `not-found`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. PeerJS `join` maps the `peer-unavailable` error to `not-found`, the `network` / `server-error` / `socket-error` errors to `unreachable`, and `unavailable-id` (on host) to `taken` (the host retries with a new code up to 3×). It enforces `timeoutMs` (default 10000) and maps a timeout to `not-found`. The LocalTransport uses a BroadcastChannel `supplyx-${code}` with per-connection ids. **Step 4:** Run → PASS. **Step 5:** Commit `feat(net): messages, transports`.

### Task 6: Intents (host rules) and sessions

**Files:** Create `src/core/intents.ts`, `src/net/session.ts`; Test `tests/unit/intents.test.ts`, `tests/unit/session.test.ts`

**Interfaces (Produces):**
```ts
export type Intent =
  | { k: 'moveSlot'; from: InvRef; fromIdx: number; to: InvRef; toIdx: number }   // InvRef = { kind: 'player' } | { kind: 'container'; id: string }
  | { k: 'takeAll'; container: string }
  | { k: 'interact'; target: string }                 // mission signal only
  | { k: 'enterArea'; area: string }
  | { k: 'readMessage'; id: string }
  | { k: 'dialogDone'; dialog: string }
  | { k: 'sleep'; bed: string } | { k: 'wake' }
  | { k: 'debugAddCard'; amount: number }               // only accepted when the host was started with ?debug=1
export type ClientEffect = { kind: 'toast'; text: string } | { kind: 'sound'; id: string } | { kind: 'dialog'; id: string } | { kind: 'cinematic'; id: string }
export interface IntentResult { ok: boolean; error?: string; effects: { to: 'all' | string; fx: ClientEffect }[] }
export function applyIntent(s: WorldState, playerId: string, intent: Intent, opts?: { debug?: boolean }): IntentResult  // mutates s; also calls advanceMissions (Task 11) on signals
export function tickWorld(s: WorldState, realDt: number, connected: string[]): ClientEffect[]  // advances time; if every connected player is in s.sleeping and canSleep → time = wakeTime, clear sleeping, effect toast "Good morning — Day N"

export class HostSession {
  constructor(transport: Transport, state: WorldState, me: { playerId: string; name: string; appearance: Appearance }, opts?: { debug?: boolean })
  start(): Promise<string>                 // returns room code
  readonly code: string; state: WorldState; connected(): string[]
  beginGame(): void                        // broadcast 'start', inGame = true
  submit(intent: Intent): IntentResult     // host's own intents
  setMyPose(p: Pose): void
  update(realDt: number): void             // tickWorld; broadcast 'state' when dirty (max 5 Hz) and 'poses' at 20 Hz
  on(ev: 'players' | 'fx' | 'state', cb: (...a: any[]) => void): void
  close(): void
}
export class ClientSession {
  static join(transport: Transport, code: string, me: {...}): Promise<ClientSession>  // resolves on 'welcome', rejects with the reason text on 'reject' / TransportError
  state: WorldState; poses: Record<string, Pose>; inGame: boolean
  submit(intent: Intent): Promise<IntentResult>; setMyPose(p: Pose): void  // pose sent at 20 Hz max
  on(ev: 'start' | 'state' | 'fx' | 'hostLeft', cb: (...a: any[]) => void): void
  close(): void
}
```
Host rules: the 5th connection gets `reject 'Room is full (4/4)'`. A `hello` whose `playerId` is already connected gets `reject "You're already in this game in another tab"`. A protocol mismatch gets `reject 'Version mismatch — refresh the page'`. Malformed messages are dropped silently. A client gone for more than 10 s is removed from `connected`, but its `PlayerRecord` stays in the state.

- [ ] **Step 1: Failing intent tests:** `takeAll` on `crate_dez` moves all items into the player inventory and leaves the crate empty. When the player's inventory is full, the leftovers stay in the crate and the result includes the toast "Your pockets are full". `moveSlot` to a container id that doesn't exist → `{ok:false}`. Two connected players with only one sleeping → time unchanged. Both sleeping at 22:00 → day+1, 07:00. `debugAddCard` without `debug` → `{ok:false}`.
- [ ] **Step 2: Failing session tests (MemoryTransport):** a host plus 3 clients join fine and the 4th client's join rejects with "Room is full (4/4)". A duplicate playerId is rejected. A client intent `debugAddCard 100` (host debug) arrives in that client's `state` with card 600 after `host.update(0.3)`. The host calling `close()` fires `hostLeft` on the clients. A client that rejoins with the same id keeps cash 777.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run → PASS. **Step 6:** Commit `feat(net): host-authoritative sessions and intents`.

### Task 7: Collision world and player controller

**Files:** Create `src/physics/collision.ts`, `src/player/input.ts`, `src/player/controller.ts`; Test `tests/unit/collision.test.ts`

**Interfaces (Produces):**
```ts
export interface Box { min: [number,number,number]; max: [number,number,number] }
export class CollisionWorld {
  addBox(b: Box): void
  moveAndCollide(pos: [number,number,number], delta: [number,number,number], radius: number, height: number): { pos: [number,number,number]; grounded: boolean }
  // circle-vs-AABB in XZ, axis-separated sliding, substeps so no single step is > radius/2, auto step-up ≤ 0.4 m, ground = max(0, highest box top under the player)
  raycast(from: [number,number,number], dir: [number,number,number], maxDist: number): number // distance or maxDist (used for the TP camera boom)
}
export const MOVE = { walk: 4, sprint: 6.5, crouch: 2, jumpV: 5, gravity: 15, radius: 0.35, height: 1.8, crouchHeight: 1.2, eye: 1.62, crouchEye: 1.05 }
export class PlayerController { constructor(camera: THREE.PerspectiveCamera, world: CollisionWorld, input: Input); update(dt: number): void; pose(): Pose; teleport(p: [number,number,number], yaw: number): void; thirdPerson: boolean; enabled: boolean }
```
- [ ] **Step 1: Failing tests:** walking +X into a wall box at x = 2 stops at x ≤ 2 − 0.35. A diagonal move against a wall slides along it (z still changes). A delta of 50 m in one call never passes through a 0.1 m wall. A box 0.3 m high is stepped onto (y = 0.3) and a 0.6 m box blocks. Falling from y = 3 lands with `grounded: true`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement collision. **Step 4:** Run → PASS.
- [ ] **Step 5:** Implement the input layer (pointer lock on canvas click, key state, mouse delta, `consumePressed(code)`) and the controller. FP: camera at eye height. TP (V): a boom 3 m behind and 0.5 m right, shortened by `raycast`. The local avatar is visible only in TP. FP shows two arms (sleeve colour and skin from the appearance) parented to the camera, with a bob. Mouse sensitivity and invert-Y come from settings.
- [ ] **Step 6:** Commit `feat(player): collision world, FP/TP controller`.

### Task 8: World — layout, builders, city, sky, remote players

**Files:** Create `src/world/layout.ts`, `src/world/builders.ts`, `src/world/city.ts`, `src/world/rv.ts`, `src/world/remotePlayers.ts`, `src/render/renderer.ts`, `src/render/sky.ts`, `src/render/textures.ts`; Test `tests/unit/layout.test.ts`

**Interfaces (Produces):**
```ts
export interface AreaDef { id: string; min: [number, number]; max: [number, number] } // XZ rects, used for 'enterArea'
export interface BuildingDef { id: string; x: number; z: number; w: number; d: number; floors: number; style: 'house'|'apartment'|'shop'|'motel'|'office'|'gas'; color: string; sign?: string; rotY?: 0|90|180|270 }
export interface Layout { bounds: { min: [number,number]; max: [number,number] }; roads: { from: [number,number]; to: [number,number]; width: number }[]; buildings: BuildingDef[]; trees: [number,number][]; lamps: [number,number][]; areas: AreaDef[]; pois: { id: string; name: string; x: number; z: number; icon: string }[]; spawns: { rvInterior: [number,number,number]; rvDoorOutside: [number,number,number] }; roadblocks: { x: number; z: number; rotY: number; text: string }[] }
export const LAYOUT: Layout
export function areaAt(layout: Layout, x: number, z: number): string | null
export function buildCity(layout: Layout, quality: 'low'|'medium'|'high'): { group: THREE.Group; collision: CollisionWorld; interactables: Interactable[] }
export class Sky { constructor(scene: THREE.Scene); update(t: GameTime): void } // sun dir/colour, hemisphere, fog, background gradient, lamp emissive on when sunFactor < 0.3, star dome at night
export class RemotePlayers { constructor(scene: THREE.Scene); sync(records: Record<string, PlayerRecord>, poses: Record<string, Pose>, myId: string, now: number): void; update(dt: number): void; count(): number } // 100 ms interpolation buffer, canvas-sprite name tags
```
Map (original, Stage 1 slice): bounds x −340…80, z −120…120. **Pinecrest RV Park** at x −300…−200: a lake to the west, pines, gravel loop, 4 empty RV pads plus the player's RV at (−260, 0, 10), a campsite office with a **payphone** at (−225, 0, −18), picnic tables, a fire pit. A two-lane road runs east to the **Corner Strip** at x −150…−90: **Pump N' Go** (canopy, 4 pumps, store façade with the door sign "CLOSED — restocking. Back soon! — Gus"), a parking lot, a car-wash shell. Then **Southside** at x −80…60: the **Starlite Motel** façade (2 floors, neon sign), 6 small houses, one apartment block, a laundromat, a pawn shop, street corners. Roadblocks at both map exits read "ROAD CLOSED — Bridge work" and "ROAD CLOSED — Sewer repair". Areas: `rv_interior`, `pinecrest`, `payphone` (4×4 m around the phone), `corner_strip`, `pumpngo_lot`, `southside`. POIs for the phone map: RV, Payphone, Pump N' Go, Starlite Motel.

- [ ] **Step 1: Failing tests:** `areaAt(LAYOUT, -225, -18)` = `'payphone'`. `areaAt(LAYOUT, -120, 0)` is `'corner_strip'` or `'pumpngo_lot'`. Every building is inside the bounds and no two building footprints overlap.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement `layout.ts`. **Step 4:** Run → PASS.
- [ ] **Step 5:** Implement the builders and city. Merge static meshes per material (`BufferGeometryUtils.mergeGeometries`) and use `InstancedMesh` for trees and lamps. Window, brick, siding and asphalt textures are canvas-generated. Signs are canvas text. Every building, prop and roadblock gets an AABB in the `CollisionWorld`, and invisible walls go on the bounds. Low-poly stylized look: flat-shaded `MeshStandardMaterial`, warm palette, soft shadows from a single directional light (shadows off on `low`).
- [ ] **Step 6:** Implement `rv.ts`. The exterior is a boxy, weathered 1980s-style camper with rust decals and a door. The interior sits off-map at (1000, 0, 0), 2.4 × 7 m, with its own lights. It contains a bed, storage shelf, small fridge, cupboards, a table with the phone on it, a dinette, a decorative "production corner" and packaging bench (no prompts until Stage 2), and the door. Its colliders are added to the same world.
- [ ] **Step 7:** Implement sky (day/night and fog) and remote players. Check with `npm run dev` that the draw call count shown in the `?debug=1` overlay (`renderer.info.render.calls`) is ≤ 300 outdoors.
- [ ] **Step 8:** Commit `feat(world): Pinecrest, Corner Strip, Southside slice, RV, sky, remote players`.

### Task 9: Interaction, inventory UI, HUD, toasts

**Files:** Create `src/interaction/interact.ts`, `src/ui/hud.ts`, `src/ui/inventoryUi.ts`, `src/ui/toast.ts`

**Interfaces (Produces):**
```ts
export interface Interactable { id: string; object: THREE.Object3D; prompt(s: WorldState, me: string): string | null; action(ctx: InteractCtx): void }  // null prompt = not interactable right now
export interface InteractCtx { submit(i: Intent): Promise<IntentResult>; openContainer(id: string, title: string): void; openDialog(id: string): void; teleport(p: [number,number,number], yaw: number): void; openPhone(app?: string): void }
export class Interactor { constructor(camera, list: Interactable[]); update(): Interactable | null /* ray ≤ 2.5 m, center screen */; }
export class Hud { update(s: WorldState, me: string, look: string | null, area: string | null): void }  // top-left: cash, card, Lv + XP bar; top-right: clock + day; left: current objective; center: crosshair + "E — prompt"; bottom: hotbar 1–9 with icons/qty and the selected slot; health bar
export class InventoryUi { open(container?: { id: string; title: string }): void; close(): void; isOpen(): boolean } // I: backpack grid (21 slots); with a container: two grids side by side; drag-and-drop or click-to-select-then-click-to-place → 'moveSlot' intent; "Take all" button → 'takeAll'
```
Stage-1 interactables: RV door (out → `rvDoorOutside`, in → `rvInterior`, with a fade and door sound, and submits `enterArea`), RV bed ("Sleep" only when `canSleep`; otherwise the prompt reads "Not tired (sleep after 8 PM)" and pressing E shows that as a toast; when someone sleeps, a "Waiting for others to sleep (1/2)" overlay with a Get up button), shelf, fridge and cupboard (containers), the phone on the table ("Pick up phone" → `interact rv_phone`, which sets flag `has_phone`; TAB works only after that flag), the Dez crate (container with Take all; submits `interact crate_dez` on open), the payphone ("Call Uncle Dez" while mission 3 is active, else "Payphone — no one to call"), and the Pump N' Go door (toast with the closed sign text).

- [ ] **Step 1:** Implement, wire into `game.ts` (Task 12 puts it all together, but stub `game.ts` now with the loop: input → controller → interactor → session.update → sky → render).
- [ ] **Step 2:** Manual check: picking items up, moving them to the shelf, a reload of the host restoring them (after Task 12's autosave). Commit `feat(ui): interaction, HUD, inventory`.

### Task 10: Phone

**Files:** Create `src/ui/phone.ts`; Test `tests/unit/phoneMap.test.ts`

**Interfaces (Produces):**
```ts
export class Phone { constructor(root: HTMLElement, ctx: { state: () => WorldState; me: string; submit(i: Intent): void; settings: SettingsPanel }); toggle(app?: 'home'|'messages'|'map'|'missions'|'settings'): void; isOpen(): boolean; notify(text: string): void }
export function worldToMap(x: number, z: number, bounds: Layout['bounds'], w: number, h: number): [number, number]
```
It's a phone-shaped DOM element sliding up from the bottom right. It has a status bar (in-game clock, battery), a wallpaper, and an app grid with unread badges. Apps: **Messages** (threads by sender, opening a thread submits `readMessage` for unread ones), **Map** (canvas top-down render of roads, buildings and POIs from `LAYOUT`, player arrows in each player's top colour, a pulsing objective marker; M opens it directly), **Missions** (active objective list, completed missions greyed), **Settings** (reuses the `SettingsPanel` from Task 12). TAB toggles it and frees the pointer; Esc closes it. A notification banner and the buzz sound play when a new message arrives.

- [ ] **Step 1: Failing test:** `worldToMap(-340, -120, LAYOUT.bounds, 420, 240)` = `[0, 0]` and `worldToMap(80, 120, …)` = `[420, 240]`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(ui): phone with messages, map, missions, settings`.

### Task 11: Missions, dialog, Dez content

**Files:** Create `src/core/missions.ts`, `src/data/missions.ts`, `src/data/dialogs.ts`, `src/ui/dialog.ts`; Modify `src/core/intents.ts` (call `advanceMissions`); Test `tests/unit/missions.test.ts`

**Interfaces (Produces):**
```ts
export type Trigger = { type: 'interact'; target: string } | { type: 'enterArea'; area: string } | { type: 'readMessage'; id: string } | { type: 'dialogDone'; dialog: string } | { type: 'containerHas'; container: string; itemId: string } | { type: 'playerHas'; itemId: string }
export interface MissionDef { id: string; title: string; objectives: { id: string; text: string; trigger: Trigger; marker?: [number, number] }[]; reward: { xp: number; cash?: number; card?: number }; onComplete: { messages?: PhoneMessage[]; start?: string } }
export type Signal = { type: 'interact'; target: string } | { type: 'enterArea'; area: string } | { type: 'readMessage'; id: string } | { type: 'dialogDone'; dialog: string } | { type: 'inventoryChanged' }
export function advanceMissions(s: WorldState, sig: Signal, defs?: MissionDef[]): ClientEffect[] // advances the current objective of each active mission when its trigger matches (or, for *Has triggers, re-checks on inventoryChanged across ALL players' inventories). It may advance several objectives in one call if later ones are already satisfied. On completion: move to completed, add xp/cash/card, push messages, start the next mission, toast "Mission complete: <title>"
export function currentObjective(s: WorldState): { mission: MissionDef; text: string; marker?: [number, number] } | null
export interface DialogDef { id: string; speaker: string; portrait: 'dez'; nodes: Record<string, { text: string; choices: { label: string; next: string | null }[] }> ; start: string }
export const DIALOGS: Record<string, DialogDef>
```
Missions (original writing, funny-dry tone):
- **m1 "Welcome to Blackwater Bay":** Pick up your phone (`interact rv_phone`) → Read Uncle Dez's message (`readMessage dez_1`) → Step outside the RV (`enterArea pinecrest`). Reward 50 XP. `createNewWorld` puts `dez_1` in the messages and `m1` active.
- **m2 "The Old RV":** Find Uncle Dez's supply crate behind the campsite office (`interact crate_dez`, marker at the crate) → Grab the seeds (`playerHas seed_swamp_skunk`) → Head back to the RV (`enterArea rv_interior`) → Put the soil on the RV shelf (`containerHas rv_shelf soil_bag`). Reward 75 XP + $50 cash to each player who has a record. On complete: message `dez_2` ("Call me from the payphone by the office. Phones in here are… monitored.").
- **m3 "A Message from Uncle":** Walk to the payphone (`enterArea payphone`) → Call Uncle Dez (`dialogDone dez_call_1`) → Check out Pump N' Go down the road (`enterArea pumpngo_lot`). Reward 100 XP. The `dez_call_1` dialog covers who Dez is, why he sent them here, the warning about Detective Harlan Voss, and "start small: seeds, soil, a store for supplies". On complete: message from Gus "Store's closed for restocking — come back soon!" and the toast "Stage 1 complete — more coming soon".
- When the RV is first entered after m2 starts, a business card (`voss_card` world decal on the table, no item) plus a toast "Someone's been in here…" sets up Voss. It's flag-driven; there's no mission step for it.

- [ ] **Step 1: Failing tests:** a fresh world → objective "Pick up your phone". Signal `interact rv_phone` → objective 2. A wrong signal → unchanged. `dez_1` read and enterArea pinecrest → m1 complete, xp 50, m2 active. For m2, a player already holding seeds when objective 2 starts → it skips straight to "Head back to the RV" on that same signal. Completing m2 gives every existing player +$50.
- [ ] **Step 2–4:** FAIL → implement → PASS. Then implement `dialog.ts` (bottom-screen box, canvas-drawn original Dez portrait, typed-out text, numbered choices also clickable; the final node submits `dialogDone`). In multiplayer, the dialog opens for the player who called, and the others get a toast "<name> is on the phone with Uncle Dez".
- [ ] **Step 5:** Commit `feat(story): mission engine, missions 1–3, Dez dialog`.

### Task 12: Game assembly — menu, lobby, cinematic, pause, settings, audio, autosave

**Files:** Create `src/game.ts` (complete it), `src/ui/menu.ts`, `src/ui/lobby.ts`, `src/ui/cinematic.ts`, `src/ui/pause.ts`, `src/ui/settings.ts`, `src/audio/sfx.ts`; Modify `src/main.ts`

**Interfaces (Produces):**
```ts
export interface Settings { sensitivity: number /*0.2–3, default 1*/; invertY: boolean; fov: number /*60–100, default 75*/; master: number; music: number; sfx: number /*0–1*/; quality: 'low'|'medium'|'high' }
export function loadSettings(): Settings; export function saveSettings(s: Settings): void
export class SettingsPanel { mount(el: HTMLElement): void; onChange(cb: (s: Settings) => void): void }
export const Sfx: { init(): void; play(id: 'step_grass'|'step_wood'|'step_asphalt'|'door'|'buzz'|'click'|'crate'|'pickup'|'payphone_ring'|'mission'): void; ambience(kind: 'day'|'night'|'interior'): void; radio(on: boolean): void; setVolumes(s: Settings): void }
export class Game { constructor(canvas: HTMLCanvasElement, ui: HTMLElement, session: HostSession | ClientSession, me: string, opts: { slot?: 1|2|3; debug: boolean }); start(playIntro: boolean): void; dispose(): void }
```
Flow in `main.ts`:
1. Load the appearance. If there isn't one → the creator first.
2. Main menu: **Host Game**, **Join Game**, **Edit Character**, **Settings**, and a footer link to the GitHub repo.
3. Host → the slot screen: 3 cards (empty / Day N · $card · players · saved time), each with New / Continue / Import, plus Export on filled slots. Then the lobby: big room code with a Copy button, the player list with mini avatars rendered to a canvas, and a Start button.
4. Join → a code input (5 letters, auto-uppercase). Errors appear inline ("Couldn't find that room", "Connection failed — check your internet", the reject reason), with a spinner and a Cancel button. Then the lobby shows "Waiting for host…". If the host is already in the game, the player drops straight in.
5. New game: the host broadcasts `fx cinematic intro`. Every client plays `cinematic.ts`: a 35 s RV highway drive at sunset (a long road strip with pines and a far-off city silhouette built for the scene; 3 camera cuts), letterbox bars, and radio news subtitles (original copy about factory closures, unemployment and a city council scandal) over the procedural radio loop. Space or Esc skips. The camera blends into the player's first-person view inside the RV. The first phone buzz comes 2 s later.
6. Pause (Esc): Resume, Settings, Save Now (host), Export Save (host), Room code (copy), Quit to Menu (host: autosave first, then close the session).
7. Autosave every 60 real seconds, on mission complete and on `beforeunload` (host only), via `writeSlot`. The toast "Saved" is small and in a corner.
8. Clients: on `hostLeft` → dispose the game, show "Host left — session ended", and return to the menu.
9. With `?debug=1`, expose `window.__supplyx = { debug(): { players: number; remoteRendered: number; card: number; area: string|null; inGame: boolean }, addCard(n: number): void }` and an FPS/draw-call overlay.

- [ ] **Step 1:** Implement `settings.ts` and `sfx.ts` (footsteps are a filtered noise burst per surface, chosen by the area/floor; buzz is a 2-pulse 180 Hz square; ambience is wind noise plus synthesized bird chirps by day and crickets by night; the radio is a simple chord-progression loop with a lo-fi filter).
- [ ] **Step 2:** Implement menu, lobby, cinematic and pause, and complete `game.ts` and `main.ts`.
- [ ] **Step 3:** Run `npm run build` → no type errors. Do a manual playthrough with `npm run dev` in two tabs using `?net=local&pid=a` and `?net=local&pid=b` (`pid` overrides the stored playerId only together with `net=local`): create both characters, host, join, see each other walk, and complete m1–m3 together. Check that a reload plus Continue restores everything.
- [ ] **Step 4:** Commit `feat: menu, lobby, cinematic, pause, settings, audio, autosave`.

### Task 13: End-to-end smoke test and deploy check

**Files:** Create `tests/e2e/smoke.mjs`; Modify `README.md` (how to play, host/join, controls, local dev)

- [ ] **Step 1:** Write `smoke.mjs`. It starts `vite preview --port 4173` as a child process and launches Chromium via `require('playwright')` with `--use-gl=swiftshader`. Page A opens `http://localhost:4173/schedule-2/?net=local&pid=a&debug=1`, completes the creator (click Continue), clicks Host → New (slot 1) and reads the room code. Page B (same context) opens `…?net=local&pid=b&debug=1`, clicks Continue, Join, types the code and joins. A clicks Start and skips the cinematic on both pages.
  It asserts:
  - Within 10 s, `__supplyx.debug()` reports `players === 2` and `remoteRendered === 1` on both pages.
  - After A calls `__supplyx.addCard(100)`, B sees `card === 600` within 2 s.
  - A third page joining with `pid=b` gets the duplicate-tab error text.
  - After A's page closes, B shows "Host left" within 5 s.
  - There are no `pageerror` events.

  It prints `SMOKE PASS` and exits 0, or exits 1 with details.
- [ ] **Step 2:** Run `npm run build && npm run e2e`. Expected: `SMOKE PASS`.
- [ ] **Step 3:** Push to `main`, watch the Actions run with `gh run watch`, and open the Pages URL with Playwright to confirm the menu renders (screenshot at deviceScaleFactor 1).
- [ ] **Step 4:** Commit `test: e2e smoke; docs: README`. Report the play link and the "what's new" notes to the owner.
