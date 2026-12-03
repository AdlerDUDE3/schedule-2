import { describe, expect, test } from 'vitest';
import { defaultAppearance } from '../../src/character/appearance';
import { applyIntent } from '../../src/core/intents';
import { addItem } from '../../src/core/inventory';
import { advanceMissions, currentObjective } from '../../src/core/missions';
import { createNewWorld, ensurePlayer } from '../../src/core/state';

function setup() {
  const s = createNewWorld(1);
  ensurePlayer(s, 'a', 'Ana', defaultAppearance());
  ensurePlayer(s, 'b', 'Bo', defaultAppearance());
  return s;
}

const finishM1 = (s: ReturnType<typeof setup>) => {
  applyIntent(s, 'a', { k: 'interact', target: 'rv_phone' });
  applyIntent(s, 'a', { k: 'readMessage', id: 'dez_1' });
  applyIntent(s, 'a', { k: 'enterArea', area: 'pinecrest' });
};

describe('missions', () => {
  test('a fresh world starts on "Pick up your phone" with Dez\'s first message waiting', () => {
    const s = setup();
    expect(s.org.missions.active).toEqual(['m1']);
    expect(currentObjective(s)?.text).toBe('Pick up your phone');
    expect(currentObjective(s)?.mission.title).toBe('Welcome to Blackwater Bay');
    expect(s.org.messages.map((m) => m.id)).toContain('dez_1');
  });

  test('the matching signal advances to the next objective', () => {
    const s = setup();
    advanceMissions(s, { type: 'interact', target: 'rv_phone' });
    expect(currentObjective(s)?.text).toBe("Read Uncle Dez's message");
  });

  test('a wrong signal leaves the objective unchanged', () => {
    const s = setup();
    const fx = advanceMissions(s, { type: 'interact', target: 'crate_dez' });
    expect(fx).toEqual([]);
    expect(currentObjective(s)?.text).toBe('Pick up your phone');
  });

  test('finishing mission 1 gives 50 XP, a toast, and starts mission 2', () => {
    const s = setup();
    applyIntent(s, 'a', { k: 'interact', target: 'rv_phone' });
    applyIntent(s, 'a', { k: 'readMessage', id: 'dez_1' });
    const r = applyIntent(s, 'a', { k: 'enterArea', area: 'pinecrest' });
    expect(s.org.missions.completed).toEqual(['m1']);
    expect(s.org.xp).toBe(50);
    expect(s.org.missions.active).toEqual(['m2']);
    expect(r.effects).toContainEqual({ to: 'all', fx: { kind: 'toast', text: 'Mission complete: Welcome to Blackwater Bay' } });
    expect(currentObjective(s)?.marker).toBeDefined();
  });

  test('a player already holding seeds skips straight to "Head back to the RV"', () => {
    const s = setup();
    finishM1(s);
    addItem(s.players.b!.inventory, 'seed_swamp_skunk', 1);
    applyIntent(s, 'a', { k: 'interact', target: 'crate_dez' });
    expect(currentObjective(s)?.text).toBe('Head back to the RV');
  });

  test('taking the seeds from the crate advances "Grab the seeds"', () => {
    const s = setup();
    finishM1(s);
    applyIntent(s, 'a', { k: 'interact', target: 'crate_dez' });
    expect(currentObjective(s)?.text).toBe('Grab the seeds');
    applyIntent(s, 'a', { k: 'takeAll', container: 'crate_dez' });
    expect(currentObjective(s)?.text).toBe('Head back to the RV');
  });

  test('completing mission 2 gives every existing player $50 and sends Dez\'s payphone message', () => {
    const s = setup();
    finishM1(s);
    applyIntent(s, 'a', { k: 'interact', target: 'crate_dez' });
    applyIntent(s, 'a', { k: 'takeAll', container: 'crate_dez' });
    applyIntent(s, 'a', { k: 'enterArea', area: 'rv_interior' });
    expect(currentObjective(s)?.text).toBe('Put the soil on the RV shelf');
    const idx = s.players.a!.inventory.slots.findIndex((x) => x?.itemId === 'soil_bag');
    applyIntent(s, 'a', { k: 'moveSlot', from: { kind: 'player' }, fromIdx: idx, to: { kind: 'container', id: 'rv_shelf' }, toIdx: 0 });
    expect(s.org.missions.completed).toEqual(['m1', 'm2']);
    expect(s.players.a!.cash).toBe(150);
    expect(s.players.b!.cash).toBe(150);
    expect(s.org.xp).toBe(125);
    expect(s.org.messages.map((m) => m.id)).toContain('dez_2');
    expect(s.org.missions.active).toEqual(['m3']);
  });

  test('the first RV visit during mission 2 leaves Voss\'s card, once', () => {
    const s = setup();
    finishM1(s);
    const r = applyIntent(s, 'a', { k: 'enterArea', area: 'rv_interior' });
    expect(s.org.flags.voss_card).toBe(true);
    expect(r.effects).toContainEqual({ to: 'all', fx: { kind: 'toast', text: "Someone's been in here…" } });
    applyIntent(s, 'a', { k: 'enterArea', area: 'pinecrest' });
    const again = applyIntent(s, 'a', { k: 'enterArea', area: 'rv_interior' });
    expect(again.effects).not.toContainEqual({ to: 'all', fx: { kind: 'toast', text: "Someone's been in here…" } });
  });

  test('mission 3 ends Stage 1 with Gus\'s message', () => {
    const s = setup();
    s.org.missions = { active: ['m3'], completed: ['m1', 'm2'], objectiveIndex: {} };
    applyIntent(s, 'a', { k: 'enterArea', area: 'payphone' });
    applyIntent(s, 'a', { k: 'dialogDone', dialog: 'dez_call_1' });
    const r = applyIntent(s, 'a', { k: 'enterArea', area: 'pumpngo_lot' });
    expect(s.org.missions.completed).toContain('m3');
    expect(s.org.messages.some((m) => m.from === 'Gus' && m.text === 'Store\'s closed for restocking — come back soon!')).toBe(true);
    expect(r.effects).toContainEqual({ to: 'all', fx: { kind: 'toast', text: 'Stage 1 complete — more coming soon' } });
    expect(currentObjective(s)).toBeNull();
  });

  test('calling Dez tells the other players who is on the phone', () => {
    const s = setup();
    s.org.missions = { active: ['m3'], completed: ['m1', 'm2'], objectiveIndex: { m3: 1 } };
    const r = applyIntent(s, 'a', { k: 'interact', target: 'payphone' });
    expect(r.effects).toContainEqual({ to: 'b', fx: { kind: 'toast', text: 'Ana is on the phone with Uncle Dez' } });
    expect(r.effects.some((e) => e.to === 'a' || e.to === 'all')).toBe(false);
  });

  test('calling Dez from just outside the payphone area still counts as reaching it', () => {
    const s = setup();
    s.org.missions = { active: ['m3'], completed: ['m1', 'm2'], objectiveIndex: { m3: 0 } };
    applyIntent(s, 'a', { k: 'interact', target: 'payphone' }); // never entered the 4×4 m area
    expect(currentObjective(s)?.text).toBe('Call Uncle Dez');
    applyIntent(s, 'a', { k: 'dialogDone', dialog: 'dez_call_1' });
    expect(currentObjective(s)?.text).toBe("Check out Pump N' Go down the road");
  });
});
