import type { MissionDef } from '../core/missions';
import type { PhoneMessage } from '../core/state';

const msg = (id: string, from: string, text: string): PhoneMessage => ({ id, from, text, day: 1, minutes: 0, read: false });

/** The first message, waiting on the RV table when a new game starts. */
export const DEZ_1 = msg(
  'dez_1',
  'Uncle Dez',
  "Welcome to Blackwater Bay, kid. The RV's yours now — don't ask how I got the title. I left you a crate behind the campsite office. Go take a look. And don't touch the blue jug.",
);

const RV: [number, number] = [-262, 14];
const CRATE: [number, number] = [-228, -31.6];
const PAYPHONE: [number, number] = [-226, -19.2];
const PUMPNGO: [number, number] = [-118, -24];

/** Story missions in order. Original writing. */
export const MISSIONS: MissionDef[] = [
  {
    id: 'm1',
    title: 'Welcome to Blackwater Bay',
    objectives: [
      { id: 'phone', text: 'Pick up your phone', trigger: { type: 'interact', target: 'rv_phone' }, marker: RV },
      { id: 'read', text: "Read Uncle Dez's message", trigger: { type: 'readMessage', id: 'dez_1' } },
      { id: 'out', text: 'Step outside the RV', trigger: { type: 'enterArea', area: 'pinecrest' }, marker: RV },
    ],
    reward: { xp: 50 },
    onComplete: { start: 'm2' },
  },
  {
    id: 'm2',
    title: 'The Old RV',
    objectives: [
      { id: 'crate', text: "Find Uncle Dez's supply crate behind the campsite office", trigger: { type: 'interact', target: 'crate_dez' }, marker: CRATE },
      { id: 'seeds', text: 'Grab the seeds', trigger: { type: 'playerHas', itemId: 'seed_swamp_skunk' }, marker: CRATE },
      { id: 'back', text: 'Head back to the RV', trigger: { type: 'enterArea', area: 'rv_interior' }, marker: RV },
      { id: 'soil', text: 'Put the soil on the RV shelf', trigger: { type: 'containerHas', container: 'rv_shelf', itemId: 'soil_bag' }, marker: RV },
    ],
    reward: { xp: 75, cash: 50 },
    onComplete: {
      messages: [msg('dez_2', 'Uncle Dez', 'Call me from the payphone by the office. Phones in here are… monitored.')],
      start: 'm3',
    },
  },
  {
    id: 'm3',
    title: 'A Message from Uncle',
    objectives: [
      // the call can be started from a little outside the area, so picking up the phone counts too
      {
        id: 'walk',
        text: 'Walk to the payphone',
        trigger: { type: 'any', of: [{ type: 'enterArea', area: 'payphone' }, { type: 'interact', target: 'payphone' }] },
        marker: PAYPHONE,
      },
      { id: 'call', text: 'Call Uncle Dez', trigger: { type: 'dialogDone', dialog: 'dez_call_1' }, marker: PAYPHONE },
      { id: 'store', text: "Check out Pump N' Go down the road", trigger: { type: 'enterArea', area: 'pumpngo_lot' }, marker: PUMPNGO },
    ],
    reward: { xp: 100 },
    onComplete: {
      messages: [msg('gus_1', 'Gus', "Store's closed for restocking — come back soon!")],
      toast: 'Stage 1 complete — more coming soon',
    },
  },
];

export function missionDef(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
