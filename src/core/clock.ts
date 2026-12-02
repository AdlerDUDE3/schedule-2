export interface GameTime {
  day: number;
  /** Minutes since midnight, 0 to <1440. */
  minutes: number;
}

export const REAL_SECONDS_PER_GAME_MINUTE = 1;
const DAY = 1440;
export const SUNRISE = 360;
export const SUNSET = 1170;
export const WAKE = 420;

export function advanceTime(t: GameTime, realSeconds: number): GameTime {
  const total = t.minutes + realSeconds / REAL_SECONDS_PER_GAME_MINUTE;
  const extraDays = Math.floor(total / DAY);
  return { day: t.day + extraDays, minutes: total - extraDays * DAY };
}

export function formatClock(t: GameTime): string {
  const m = Math.floor(t.minutes);
  const h24 = Math.floor(m / 60) % 24;
  const mm = String(m % 60).padStart(2, '0');
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${h24 < 12 ? 'AM' : 'PM'}`;
}

export function canSleep(t: GameTime): boolean {
  return t.minutes >= 1200 || t.minutes < 240;
}

export function wakeTime(t: GameTime): GameTime {
  return t.minutes < WAKE ? { day: t.day, minutes: WAKE } : { day: t.day + 1, minutes: WAKE };
}

function smooth(e0: number, e1: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
}

/** 0 at night, 1 in full day; 60-minute smooth ramps centred on sunrise/sunset. */
export function sunFactor(minutes: number): number {
  return smooth(SUNRISE - 30, SUNRISE + 30, minutes) * (1 - smooth(SUNSET - 30, SUNSET + 30, minutes));
}
