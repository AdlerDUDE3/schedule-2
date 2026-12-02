import type * as THREE from 'three';
import { canSleep } from '../core/clock';
import type { WorldState } from '../core/state';
import type { Layout } from '../world/layout';
import type { Interactable } from './interact';

const missionActive = (s: WorldState, id: string) => s.org.missions.active.includes(id);

/** Yaw that looks into the RV from its door (towards -X, angled at the dinette). */
export const YAW_INTO_RV = Math.PI / 2 - 0.5;
/** Yaw that looks away from the RV when stepping out (towards +Z). */
export const YAW_OUT_OF_RV = Math.PI;

/** Every Stage 1 interactable, built from the named anchors the city provides. */
export function stage1Interactables(anchors: Record<string, THREE.Object3D>, layout: Layout): Interactable[] {
  const list: Interactable[] = [];
  const add = (id: string, anchorName: string, radius: number, prompt: Interactable['prompt'], action: Interactable['action']): void => {
    const object = anchors[anchorName];
    if (object) list.push({ id, object, radius, prompt, action });
  };
  add('rv_door_out', 'rv_door_out', 0.8, () => 'Enter RV', (ctx) => {
    ctx.sound('door');
    ctx.teleport([...layout.spawns.rvInterior], YAW_INTO_RV);
  });
  add('rv_door_in', 'rv_door_in', 0.7, () => 'Leave RV', (ctx) => {
    ctx.sound('door');
    ctx.teleport([...layout.spawns.rvDoorOutside], YAW_OUT_OF_RV);
  });
  add('rv_bed', 'rv_bed', 0.9, (s) => (canSleep(s.time) ? 'Sleep' : 'Not tired (sleep after 8 PM)'), (ctx) => {
    void ctx.submit({ k: 'sleep', bed: 'rv_bed' }).then((r) => {
      if (!r.ok && r.error) ctx.toast(r.error);
    });
  });
  const container = (id: string, title: string, radius: number) => add(id, id, radius, () => `Open ${title.toLowerCase()}`, (ctx) => {
    ctx.sound('crate');
    ctx.openContainer(id, title);
  });
  container('rv_shelf', 'Shelf', 0.6);
  container('rv_fridge', 'Fridge', 0.5);
  container('rv_cupboard', 'Cupboard', 0.5);
  add('rv_phone', 'rv_phone', 0.3, (s) => (s.org.flags.has_phone ? null : 'Pick up phone'), (ctx) => {
    ctx.sound('pickup');
    void ctx.submit({ k: 'interact', target: 'rv_phone' }).then((r) => {
      if (r.ok) ctx.toast('Got your phone — press TAB to use it');
    });
  });
  add('crate_dez', 'crate_dez', 0.7, () => "Open Uncle Dez's crate", (ctx) => {
    ctx.sound('crate');
    void ctx.submit({ k: 'interact', target: 'crate_dez' });
    ctx.openContainer('crate_dez', "Dez's crate");
  });
  add('payphone', 'payphone', 0.6, (s) => (missionActive(s, 'm3') ? 'Call Uncle Dez' : 'Payphone — no one to call'), (ctx) => {
    if (!missionActive(ctx.state(), 'm3')) {
      ctx.toast('You lift the receiver. Dial tone. No one to call.');
      return;
    }
    ctx.sound('payphone_ring');
    void ctx.submit({ k: 'interact', target: 'payphone' });
    ctx.openDialog('dez_call_1');
  });
  add('pumpngo_door', 'pumpngo.door', 1.0, () => "Pump N' Go — Closed", (ctx) => ctx.toast("CLOSED — restocking. Back soon! — Gus"));
  return list;
}
