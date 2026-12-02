# Supply X — Design Document

Date: 2026-12-02
Status: Approved by owner (2026-12-02)
Game title: **Supply X**. Setting: the fictional city of **Blackwater Bay**.
Source material: the owner's "Blackwater Bay" game design document (GDD), plus
reference screenshots used only for general mood.

---

## 1. Intent

The owner wants a 3D crime/business simulator they can play **in a web browser
with 1–4 friends**. It's in the same genre as Schedule I: start broke in an old
RV, grow and mix product, win customers over with free samples, unlock two more
product lines through suppliers, recruit dealers, buy warehouses, and take over
the city.

The core feeling, in the owner's words: *"Make the player feel like they are
genuinely building something from nothing."* Progress should be rewarding,
the world should feel alive, and it can be funny at times.

Multiplayer is co-op: **friends build one shared empire together**.

## 2. Goals

- A real 3D game in the browser (desktop, keyboard + mouse), with no install.
- Co-op for 1–4 players. One player hosts and friends join with a room code.
- A **character creator** before play starts. Every player is visible to the others.
- **First-person by default**, with **V** to toggle a third-person camera.
- Everything listed in GDD §28 works in the final game: 3 product lines in a
  fixed unlock order, suppliers, free samples, mixing discovery, XP and ranks,
  dealers who physically walk the city, warehouses gated by level and money,
  employees, vehicles, police, a story that ties it together, and saving.
  (Owner decision: **no rival gangs**. The GDD's Vultures are removed.)
- Built in **stages**. Every stage ends with a playable build at a public
  link (GitHub Pages).

## 3. Non-goals (v1)

- Gore. Combat is stylized: hit flashes and knockdowns, no blood or dismemberment.
- Voice chat (players can use Discord).
- Touch or mobile controls.
- A world that keeps running while nobody is hosting.
- Anti-cheat. It's a game for friends; clients are trusted.
- Real-world fidelity on a par with a commercial Unity game.

## 4. Anti-goals (a failure even if it "works")

- **Copying Schedule I**: its map layout, store or character names, character
  designs, art, UI or music. Mechanics from the genre are fine. The map, names,
  characters and look must be original. Screenshots are mood reference only
  (stylized low-poly, warm sunsets, grimy labs).
- **Real-world drug manufacturing information.** Items may carry plain labels
  the owner asked for (Pills, Acid, Red Phosphorus, Coca Seeds), but every
  production step is a made-up minigame with no real amounts, conditions,
  procedures or chemistry.
- Buttons or menus that do nothing.
- A game that only really works in single player.
- Losing progress (a cleared browser, a closed tab).

## 5. Constraints

- Static website, hosted free on GitHub Pages from `AdlerDUDE3/schedule-2`.
- No game server. Multiplayer is peer-to-peer WebRTC, with the host's browser as
  the authority. Signaling goes through the free public PeerJS cloud service.
  STUN only, so **some strict networks (corporate/school) may fail to connect**.
  A TURN relay can be added later if that happens.
- Has to run at 60 fps on a mid-range laptop with integrated graphics. Budget:
  under about 300 draw calls (instancing and merged static geometry), up to about
  40 pedestrians and 20 traffic cars simulated, and fog to hide far geometry.
- Every 3D model is generated in code (no downloaded art packs), in one
  consistent low-poly style. Sound effects are generated in the browser (Web Audio).

## 6. Approaches considered

| Option | Trade-off | Decision |
|---|---|---|
| **Three.js + TypeScript + Vite** | Full control, fast loading, easy to test here. Physics and UI are custom-built. | **Chosen by owner** |
| Babylon.js | Physics and GUI built in, faster first scenes. Heavier, and harder to bend to this game. | Rejected |
| Godot web export | A real engine, but editor-centric, 30 MB+ download, awkward WebRTC. | Rejected |

Multiplayer: host-in-browser P2P (owner's choice) vs. a dedicated Node server
(rejected because it needs paid or sleeping hosting).

## 7. Owner decisions (as given)

1. Three.js + TypeScript.
2. Host in browser; friends join with a room code.
3. Code in the GitHub repo `AdlerDUDE3/schedule-2`.
4. First-person with a third-person toggle.
5. **One shared empire.** Shared: the credit card / bank balance, level and XP,
   rank, customers and relationships, suppliers, unlocked products, the recipe
   book, properties, dealers, employees, vehicles, story and missions.
   Per player: **cash on hand**, backpack inventory, health, appearance,
   position.
6. Name: **Supply X**.
7. **Guns**, bought at the black-market warehouse.
8. Meth and cocaine **machines are bought at the black-market warehouse**.
9. **Meth** is made from **Pills** (from the meth supplier) plus **Acid** and
   **Red Phosphorus**.
10. **Cocaine** and **weed** are both **grown in planters** from **seeds bought
    from their supplier**.

---

## 8. Architecture

```
src/
  main.ts              boot: menu → character creator → lobby → game
  core/                game loop, time, events, RNG (seeded), save/load
  net/                 PeerJS wrapper, messages, host/client roles, snapshots
  world/               city generation, districts, buildings, interiors, props
  render/              renderer, lighting, sky/weather, materials, instancing
  entities/            player, NPC, vehicle, police, dealer, employee
  ai/                  navigation graph, schedules, state machines
  systems/             economy, inventory, production, mixing, customers,
                       suppliers, dealers, employees, police, missions,
                       progression (XP/ranks), properties
  ui/                  HUD, phone + apps, menus, creator, dialogs (DOM/CSS)
  audio/               procedural SFX, ambience, music loops
  data/                tables: products, ingredients, effects, NPCs, missions,
                       unlocks, prices (all configurable)
tests/                 Vitest unit tests + Playwright smoke tests
```

- **Simulation is separate from rendering.** Systems read and write plain
  serializable state (`WorldState`). Rendering reflects that state. This makes
  saving, networking and testing straightforward.
- **Data-driven.** Prices, level requirements, unlocks, NPC definitions and
  mission scripts live in `data/` tables (GDD: "should be configurable").

### 8.1 Networking

- Host: `new Peer("sx-" + 5-letter code)`. Clients connect by code.
  Max 4 players.
- **Host-authoritative world.** The host runs every system: NPCs, economy,
  police, time, production timers.
- **Players' own movement is client-authoritative** so it feels responsive.
  Clients send their pose at 20 Hz, and the host relays it to the others.
- Clients send **intents** ("interact with station 12", "buy item X ×3",
  "give sample to NPC 7"). The host validates each one, applies it, and
  broadcasts the resulting **state events** over a reliable channel.
- The host broadcasts **entity snapshots** (NPCs, cars, police, dealers) at
  10–15 Hz. Clients interpolate between them.
- Join in progress: the host sends a full state snapshot on join.
- If the host disconnects, clients get "Host left — session ended" and return
  to the menu.
- Players have a stable `playerId` (a UUID in localStorage). Rejoining a
  host's world restores that player's cash, inventory and appearance.

### 8.2 Saving

- The host's browser owns the world save in IndexedDB. There are 3 save slots,
  with an autosave every 60 s and on key events.
- **Export save / Import save** as a `.json` file from the pause menu.
- A save holds the whole `WorldState`: org state (§7.5), per-player records
  keyed by `playerId`, world entities (placed stations, plants in progress,
  stock in storage, vehicles and where they're parked), time of day, weather,
  and story flags.
- Each save has a version number with migration functions, so updates don't
  break old saves.

## 9. Game flow and controls

Main menu → **Character creator** → **Host / Join** (room code) → lobby (shows
connected players and their characters, and the host picks a save slot or new
game) → opening cinematic (new game only) → play.

Controls: WASD to move, mouse to look, Shift to sprint, Space to jump, Ctrl to
crouch, E to interact, Left-click to use/punch, 1–9 for the hotbar, I for the
backpack, TAB for the phone, V for the camera, F to enter/exit a vehicle, M for
the map (shortcut into the phone app), Esc to pause.

## 10. Character creator

Original stylized look: chunky low-poly bodies with slightly oversized heads
and expressive simple faces (designed fresh, not copied from the references).

Options: name, body build (3), skin tone (12), face shape (3), eyes (6),
brows (5), mouth (5), facial hair (5), hair style (10), hair color (12),
top style and color, pants style and color, shoes color, hat (cap/beanie/none),
glasses (3 + none). There's a rotating preview, a Randomize button, and
Save/Continue. Appearance is saved locally and sent to the host on join.
Clothing shops later sell more styles.

### 10b. Art direction (owner request: one consistent style for everything)

The owner wants the general feel of Schedule I's screenshots, applied to every
object so it all fits. **We keep the feel, not that game's character designs.**

- **Characters:** slim cartoon proportions, smooth rounded shapes (capsules and
  lathed forms, no boxes), plain solid-color clothing, modeled hair in any
  color including bright ones. **Original heads:** rounded with soft cheeks and
  visible ears (not tall bald domes). **Original faces:** drawn-on 2D features
  with big round eyes, colored irises, bold brows and simple expressive mouths
  (not heavy-lidded half-closed eyes).
- **World:** the same flat-color, lightly painted look everywhere: chunky
  houses with clapboard siding and white trim, layered stylized pines, simple
  rounded cars and props, warm sun, soft fog, gentle shadows.
- **One shared palette and material module** (`src/render/style.ts`) used by
  characters, buildings, props, vehicles and interiors. Smooth-shaded
  `MeshLambertMaterial`/`MeshStandardMaterial` with high roughness, subtle
  canvas-noise textures, no photoreal textures.

## 11. World: Blackwater Bay

An original map of roughly 700 m × 700 m, built from modular code-generated
buildings on a road grid that has a river and bridges. Fog and lighting give it
mood (warm sunsets, sodium streetlights, neon at night).

| District | Character | Key places |
|---|---|---|
| **Pinecrest RV Park** (outskirts) | Start area, woods, lake | RV, payphone, campsite office |
| **Southside** (poor) | Small houses, run-down apartments | **Starlite Motel**, corner customers, pawn shop, laundromat |
| **Corner Strip** | Gas station, convenience store, parking lots | **Pump N' Go** (the GDD's Gas-Mart role), car lot |
| **Downtown** | Taller buildings, heavy police | Bank, **Keystone Realty** (property office), restaurants, police HQ |
| **Ironworks** (industrial) | Warehouses, factories, docks | **Black-market warehouse** (guns, machines, Acid, Red Phosphorus), warehouses for sale, docks |
| **Maple Heights** (residential) | Houses, apartments, park | Hardware store, clothing shop, park customers |
| **Crestview** (wealthy, late unlock) | Large houses, luxury cars | Rich customers, HQ property, final story |

- **Enterable:** the RV, Pump N' Go, the motel room and office, the hardware
  store, the clothing shop, Keystone Realty, the car lot office, the
  black-market warehouse, all owned
  properties, supplier hideouts, and the police station
  lobby. Other buildings are façades.
- Day/night cycle: **1 in-game hour = 1 real minute**. Players sleep in a bed
  to skip the night. In multiplayer, every player must be in a bed.
- Weather: clear, cloudy, rain, fog, with rain sound and wet-look lighting.
- Traffic on lane splines, plus pedestrians with daily routines
  (home → work/shop → hangout → home).
- Districts unlock with progression (Crestview later). Locked districts have
  roadblocks with in-world explanations.

## 12. Story

**Premise (from the GDD):** 2026. Blackwater Bay's factories closed. The player
is a young adult whose **Uncle Dez** (original name) was arrested after teaching
them "the business." Dez sent them to Blackwater Bay with an old RV, a cheap
phone and a few supplies.

**Opening cinematic:** the RV drives the highway at sunset while a radio news
segment covers unemployment and corruption. It pulls into Pinecrest RV Park,
and the camera blends into first person. A phone buzz: a text from Uncle Dez.

**Main conflict (no rival gangs):** the antagonist is the law. After the
tutorial, the player comes back to find the RV searched and a business card
on the table: **Detective Harlan Voss**, Blackwater Bay PD. Voss is the cop
who helped put Uncle Dez away and he's watching the family name. A payphone
call to Dez explains who Voss is and tells the player to stay small and
careful until they're strong. Through the story Voss builds a case: stakeouts,
informants, raids on properties, a task force. The final operation is about
outsmarting him for good.

**Cast (all original):**
- **Uncle Dez:** in prison, calls from a payphone, dry humor, mentor.
- **Weed supplier: Mari "Greenhouse" Vega.** Runs a failing plant nursery in
  Maple Heights and sells **weed seeds** (several strains, more as the
  relationship grows). Upbeat and talks to her plants.
- **Meth-line supplier: Lyle Hatch.** A paranoid junkyard owner in Ironworks
  who sells **Pills**. Speaks in conspiracy theories.
- **Cocaine-line supplier: Celeste Ibarra.** A calm, dangerous shipping-company
  executive at the docks who sells **coca seeds**. Requires respect and a large
  introduction fee.
- **Black-market warehouse: "Sully" Okafor.** A deadpan quartermaster who
  runs the black-market warehouse in Ironworks. Sells guns, ammo, meth and
  cocaine machines, Acid and Red Phosphorus. Opens to the player at L10 after
  a referral (from Mari or a Trusted customer).
- **Detective Harlan Voss:** patient, smug, always one step behind. Leaves
  voicemails, shows up at deals, runs the anti-drug task force late game.
- Comic relief: **Gus**, the Pump N' Go cashier with endless bad business
  advice; **Officer Pruitt**, an overzealous rookie cop.

**Main missions** (from GDD §19, story beats are the builder's to flesh out):
1 Welcome to Blackwater Bay · 2 The Old RV · 3 A Message from Uncle ·
4 First Steps · 5 First Customer · 6 Making Connections · 7 Mixing Things Up ·
8 A Place to Stay (motel) · 9 Building a Reputation · 10 The First Dealer ·
11 Expanding the Business · 12 The Warehouse Opportunity (L15) ·
13 A New Supplier (Lyle) · 14 The Next Chapter (meth unlock) ·
15 Detective Voss · 16 A Dangerous Deal · 17 New Territory (Ironworks
customers) · 18 The Final Supplier (Celeste) · 19 Bigger Problems (the task
force raids) · 20 The Final Operation (shake Voss for good, Crestview HQ).

Side missions: special deliveries, helping NPCs, finding hidden stashes,
dealer recruitment jobs, supplier errands.

Story delivery: phone messages, payphone calls (Dez), dialog with portrait and
choices, and short scripted camera moments.

## 13. Products (exactly three lines)

All processes are **fictional and abstract**.

| Line | Unlock | Inputs | Where inputs come from | Process (made-up minigames) | Output |
|---|---|---|---|---|---|
| **Weed** | Start | Weed seeds (strains), soil, water, fertilizer (optional) | Seeds: Uncle Dez's starter stash, then **Mari**. Soil and fertilizer: hardware store / Pump N' Go | **Planter**: plant seed → water when dry → grows over in-game hours under a grow light → harvest buds → (optional) drying rack → package | Buds → baggies/jars |
| **Meth** | L12 + $2,500 lifetime weed sales + Lyle's mission | **Pills**, **Acid**, **Red Phosphorus** | Pills: **Lyle**. Acid and Red Phosphorus: **black-market warehouse** | **Chem Station** (black-market machine): load Pills + Acid + Red Phosphorus → hold a needle in the green zone while a bar fills → pour into a **Crystal Tray** (machine) → cool on a timer → break crystals → package | Crystal → baggies |
| **Cocaine** | L24 + meth line established + Celeste's mission + $25k intro fee | **Coca seeds**, soil, water | Seeds: **Celeste**. Soil: hardware store | **Planter** (same planters as weed): grow coca plants → harvest leaves → **Leaf Dryer** (machine) → **Extractor** (machine; rhythm prompts) → **Brick Press** (machine) → cutting table (choose quality vs. yield) → package | Brick → baggies |

- **Machines** for meth and cocaine (Chem Station, Crystal Tray, Leaf Dryer,
  Extractor, Brick Press) are **bought only at the black-market warehouse**,
  then carried or driven to a property and placed in build mode. Better
  tiers unlock with level.
- Weed gear (planters, grow lights, packaging station, mixing station) comes
  from the hardware store.
- Planters are shared by weed and cocaine. A coca plant grows slower and
  needs a better grow light.

- **Quality** (Trash/Poor/Standard/Premium/Heavenly) comes from the strain or
  input grade, minigame accuracy, and equipment tier.
- **Packaging:** baggie (1 unit) or jar (5 units). Packaging station or by hand
  (slower).
- **Equipment tiers** unlock with levels: basic planter → better planter →
  hydro tray; basic grow light → pro light; packaging station → auto-packager;
  mixer → auto-mixer; Chem Station tiers; Extractor and Brick Press tiers.

## 14. Mixing

- Station UI: product slot + ingredient slot → Mix → progress bar (a mixing
  animation in the 3D station) → output.
- **16 original ingredients** sold at Pump N' Go (some unlock by level):
  e.g. Hot Sauce, Mint Tin, Cola Syrup, Instant Coffee, Honey Packet,
  Glow Bracelet, Dryer Sheet, Seltzer, Cinnamon Stick, Lemon Zest, Sea Salt,
  Bubble Gum, Lavender Oil, Pickle Juice, Popping Candy, Chalk Stick.
  The final list and table are the builder's call, but must be original.
- **~18 original fictional effects**, each with a value multiplier, e.g.
  Chill, Hyped, Giggles, Snack Attack, Glowstick, Deep Thoughts, Smooth Talker,
  Night Owl, Couch Lock, Featherweight, Spicy Breath, Tunnel Vision,
  Big Brain, Bouncy, Shimmer, Jittery (negative), Paranoid (negative),
  Stinky (negative).
- Rules: every ingredient **adds** one effect and may **transform** existing
  effects according to a rule table (for example, Seltzer turns Couch Lock into
  Bouncy). Max 8 effects. Value = base price × (1 + sum of multipliers).
- Each result gets a generated name (for example "Spicy Midnight Kush") and a
  color tint that shows on the 3D buds and crystals.
- **Recipe book** (phone app) records every discovery: name, ingredient chain,
  effects, quality, value, and which known customers like it. The first time a
  new mix is discovered: +XP and a toast.

## 15. Customers and free samples

- ~45 named customers at launch, spread across districts, each with:
  name, original appearance, home and work, a daily schedule, personality
  dialog lines, 3 favorite effects, 1–2 disliked effects, preferred product
  lines, minimum quality, budget tier, and "friends" (referral links).
- **Discovery:** potential customers show a subtle marker when the player is
  near. Talking to one opens "Offer a free sample" → pick an item from the
  backpack.
- **Evaluation:** score = favorite matches − disliked matches + quality fit.
  Success chance comes from the score. Clear reaction animation and a line of
  dialog. If they reject it, they say why ("Too harsh. I like something
  chill."). There's a cooldown before trying again.
- **Accepted:** added to the phone contacts, +XP, relationship = Acquaintance.
- **Relationships:** Stranger → Acquaintance → Friendly → Trusted → Best
  Customer. Higher levels give bigger orders, better pay, more frequent orders,
  side missions, and **referrals** (unlocks their friends for sampling).
- **Orders:** customers text an order (product, quantity, offered price,
  meeting spot, time window). The player accepts or counters (haggle), meets
  in person, and uses the handoff UI. Late or wrong product lowers the
  relationship. Payment is **cash** to the player who delivered.

## 16. Phone (TAB)

A real smartphone UI with a lock screen clock, notifications, and an app grid:
**Messages, Contacts, Map, Products** (inventory and stock across properties),
**Recipes, Business** (income/expenses/charts), **Bank** (shared card balance
and transactions; deposit cash at an ATM or bank, a daily deposit cap keeps
laundering an issue), **Missions, Dealers, Employees, Properties, Settings.**
Every app works.

## 17. Progression

- **9 ranks × 5 tiers = 45 levels**: Street Rookie, Small-Time Dealer, Hustler,
  Street Operator, Block Boss, Business Owner, Crime Boss, Kingpin, Underworld
  Legend (I–V each).
- XP curve: `xpToNext(L) = round(120 × 1.11^(L−1))` (configurable).
- XP sources: everything listed in GDD §12.
- Level-up screen: animated banner, old → new level, XP bar, list of rewards
  unlocked.
- Unlock table (configurable), roughly:
  - L2–5: packaging station, mixing station, second pot, more customers and
    ingredients, starter car purchase.
  - L6–10: motel story (L5–6), grow light upgrade, first dealer slot (L8),
    Maple Heights customers, **black-market warehouse access (L10)** with the
    pistol and bat.
  - L11–15: meth line (L12+), better mixer, employees (motel: 2), revolver
    and shotgun, **first warehouse property (L15)**.
  - L16–24: Ironworks customers, more dealer slots, van/sedan, Lyle tier 2, SMG,
    body armor, **advanced warehouse (L25)**.
  - L24–35: cocaine line, Crestview, sports car, box truck, rifle.
  - L35–45: **Industrial HQ**, max slots, final missions.

## 18. Properties

| Property | Unlock | Price (card) | Station slots | Storage | Employees |
|---|---|---|---|---|---|
| RV | Start | — | 4 | 10 slots | 0 |
| Starlite Motel room | Mission 8 | $75/day rent | 8 | 20 | 2 |
| Riverside Warehouse | L15 | $40,000 | 24 | 60 | 6 |
| Ironworks Big Warehouse | L25 | $150,000 | 48 | 120 | 12 |
| Crestview Industrial HQ | L35 + story | $500,000 | 80 | 200 | 20 |

All values are configurable. Bought at Keystone Realty (card only). Players
place stations on a grid in **build mode** (move or rotate them). Storage racks
are shared containers. Items move between properties by carrying them or using
a vehicle trunk. Multiple properties can be owned.

## 19. Dealers

- About 10 recruitable dealers placed around the city, each with their own
  personality and stats: sales skill, reliability, max customers, commission
  (15–30 %), and recruitment requirements (level, fee, mission).
- Once recruited, they live in the world: a home spot, assigned district,
  walking routes. They physically walk to their customers and complete deals
  (animated handoff).
- The player **gives them stock** in person or through a drop locker
  (later), and **collects cash** in person. Optional auto-pay: commission
  comes out of what they collect.
- Dealer XP and ranks: Beginner → Amateur → Experienced → Professional →
  Expert. Higher ranks get more customers, higher prices, fewer screwups.
- Risks: police may arrest a dealer who carries a lot of stock in a hot area,
  and street muggers may rob a dealer who carries a lot of cash at night.
- Dealers app: list, location on the map, stock, cash held, sales stats,
  level, status, and buttons to reassign district or set the price.

## 20. Employees

Roles: **Producer** (runs assigned stations: waters and harvests, runs lab or
press), **Packager**, **Delivery Worker** (carries stock between properties or
to dealers' drop lockers), **Warehouse Worker** (moves items to storage racks),
**Manager** (refills inputs from a "supply shelf"; raises efficiency).
Each has a name, appearance, daily salary, productivity, and a job assignment.
They walk to stations and play work animations. Unpaid salaries make them quit.
Hired at a recruitment board or by phone (Employees app).

## 21. Vehicles

Arcade raycast car physics: acceleration, braking, steering, simple
collisions with buildings and cars, damage is cosmetic only. Enter/exit with F.
Up to 4 seats, so friends can ride together. A trunk inventory.
Vehicles: **Rustbucket** starter hatch, pickup, van, sedan, sports coupe, box
truck. Bought at the car lot. Owned vehicles are shared by the org and keep
their parking spot in the save.

## 21b. Weapons and combat

- **Where:** guns, ammo and body armor are sold only at the **black-market
  warehouse** (Sully), card or cash. They unlock by level (§17).
- **Weapons:** fists, baseball bat, knife (melee), pistol, revolver, pump
  shotgun, SMG, rifle. Each has damage, fire rate, magazine size, reload
  time, spread and range. Ammo is bought per weapon type and lives in the
  inventory.
- **Feel:** hip-fire plus right-click aim-down-sights in first person,
  over-the-shoulder aim in third person, recoil kick, muzzle flash, tracer,
  impact puffs, hit markers, procedural gun sounds. Stylized and gore-free:
  NPCs flinch, stagger, and get knocked down.
- **Health and armor:** players have 100 HP and up to 100 armor. HP regenerates
  slowly out of combat. Healing items come from Pump N' Go.
- **Downed (multiplayer):** a player at 0 HP is downed for 30 s and a teammate
  can revive them by holding E. Otherwise they respawn at the hospital
  (Downtown), losing the product they carried and 10 % of their cash.
  Friendly fire is **off** by default (host setting).
- **Consequences:** a gunshot heard by police sets wanted level 2 at once.
  Hitting a civilian or officer sets it to 3. Armed police respond with
  return fire at level 3. Killing pedestrians brings heavy police heat and a
  relationship hit with customers in that district.
- **Who fights back:** police (level 3), the task force in story raids, and
  random **street muggers** at night (they try to rob players and dealers;
  no organized gangs). Customers and
  pedestrians flee from gunfire.
- **Networking:** the shooter's client sends "fired" (origin, direction,
  weapon). The host does the hit test against its world state and broadcasts
  hits. With trusted friends this is simple and fair enough.

## 22. Police and heat

- Foot officers on patrol routes and patrol cars. More of them downtown and at
  night after the curfew event.
- **Suspicion** rises when: a deal is seen near an officer, someone is running
  around at curfew, someone is seen fighting or carrying a drawn gun, a car hits
  pedestrians. Gunfire raises the wanted level directly (§21b). Officers
  may start a **body search** if the player carries product: a timed search UI.
  Fleeing raises heat.
- **Wanted 0–3:** 1 = watched/questioned, 2 = aggressive pursuit by foot and
  car, 3 = roadblocks and many units. Breaking line of sight for a while
  lowers it.
- **Arrest:** carried product and guns are confiscated, a fine is taken from
  cash (then the card), the player respawns at the police station, plus a 1-hour "lying
  low" penalty (customers won't order from that player).
- Police AI: patrol → investigate → chase → search → give up, using the
  navigation graph and road splines.

## 23. Detective Voss and the task force

No rival gangs (owner decision). Pressure comes from the law instead:
**Voss heat** rises with total sales volume, arrests of dealers, and
wanted-level incidents. As it rises: Voss calls and leaves voicemails,
undercover officers pose as potential customers (failing a sample check reveals
them), stakeout cars park near busy properties, and at high heat the task force
**raids** a property (players can defend it, hide stock, or lose some of it).
Players lower Voss heat by laying low, moving operations, and story missions.

## 24. HUD and audio

HUD: cash, card balance, health and armor, ammo (when armed), clock and day, current objective, interaction
prompts, level and XP bar, hotbar, wanted stars, notifications, crosshair.
Menus: pause (settings: graphics quality, mouse sensitivity, volumes,
FOV, keybind list, save/export/import, quit).

Audio (procedural Web Audio): footsteps by surface, car engines with RPM
pitch, sirens, doors, cash register, phone buzz, station loops (bubbling,
whirring), rain, city ambience, crowd murmur. Music: short procedural loops per
area (lo-fi in the RV, tense loop when wanted). Volume sliders.

## 25. Staged delivery

Networking, saving and the shared/per-player state split are **built in from
Stage 1**, since adding them later would mean rewriting everything. Every
stage = playable build at the Pages link plus a short "what's new" note.

1. **Foundation:** project setup, Pages deploy, menu, character creator,
   host/join lobby, first/third-person movement and collisions, Pinecrest RV
   Park + a road into a small part of Southside and the Corner Strip,
   day/night, RV interior, interaction system, inventory/hotbar, phone shell
   (Messages, Map, Settings), opening cinematic, tutorial missions 1–3,
   save/load/export.
2. **Core gameplay:** Pump N' Go interior and Gus, hardware store, buying
   (cash/card), weed seeds from Uncle Dez's stash, planters and weed growing,
   packaging, mixing station and recipe book, money system, Bank app.
3. **Customers:** NPC pedestrians with schedules, free samples, preferences,
   contacts, orders, handoffs, haggling, relationships, referrals.
4. **Progression:** XP, levels, ranks, level-up screen, unlock table, mission
   system with missions 4–9, Mari (weed seed supplier, ordering by phone and
   pickup), motel.
5. **Business expansion:** dealers (physical, leveling, app), employees,
   Keystone Realty, Riverside Warehouse, build mode, Maple Heights.
6. **Advanced lines:** black-market warehouse and Sully (machines, Acid,
   Red Phosphorus), Lyle (Pills) and the meth line, Celeste (coca seeds) and
   the cocaine line, advanced warehouse, HQ, Crestview, equipment tiers.
7. **Open world and combat:** vehicles and car lot, traffic, weapons and
   combat (guns sold at the black-market warehouse), downed/revive, police and
   heat, Detective Voss story arc, street muggers, side missions, Ironworks
   and the docks.
8. **Polish:** cinematics, weather, more animation, audio pass, performance,
   balancing, bug fixing, story missions 15–20.

## 26. Testing

- **Vitest unit tests** for pure logic: mixing rules, pricing, sample scoring, weapon damage and wanted-level rules,
  XP curve and unlocks, economy transactions, save serialization and migration,
  network message validation.
- **Playwright smoke tests** (headless Chromium): load the game, complete the
  creator, host a room, open a second page that joins, check that both players
  see each other and a shared card balance change shows up on both.
- Each stage ends with a manual playthrough checklist.

## 27. Left to the builder

- Exact numbers (prices, timings, XP values, success curves) beyond the tables
  above. Balance them for an early-game hour that feels rewarding.
- Exact effect and ingredient transform table, product names, dialog writing,
  NPC roster and schedules. All must be original.
- Map layout details within the district table.
- Animation approach (procedural bone or limb animation on code-built rigs).
- Choice of small libraries (for example PeerJS, idb-keyval). No large engines.

## 28. My calls (owner, please check)

- Game title Supply X, city Blackwater Bay, store renamed **Pump N' Go**
  (instead of "Gas-Mart"), uncle named **Uncle Dez**, and all the original cast
  names in §12.
- Card vs. cash split: sales pay cash to whoever made the deal; cash goes onto
  the shared card at an ATM. Properties and vehicles are card-only.
- 1 in-game hour = 1 real minute. Everyone must sleep to skip the night.
- The gun shop and machine shop are one place: the **black-market warehouse**
  in Ironworks, run by **Sully**, open from **L10**. It's a separate shop,
  not the warehouses you buy as properties.
- **Acid and Red Phosphorus** are sold at the black-market warehouse.
  **Pills** come only from Lyle.
- Cocaine: coca plants grow in the **same planters** as weed, then go through
  black-market machines (Leaf Dryer → Extractor → Brick Press).
- **No rival gangs.** Detective Voss and the police are the antagonists;
  random street muggers give guns something to do between story missions.
- Combat: friendly fire off by default, downed teammates can be revived,
  no gore.
- Product unlock levels: meth ~L12, cocaine ~L24 (plus mission requirements).
- Host leaving ends the session for everyone (the save stays with the host).
