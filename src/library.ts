/* Exercise lookup, filtering, workout creation, time estimates and Quick build. */
import { BUILTIN, BOULDER_GROUPS, EXERCISES, GYM_GROUPS, HOME_GROUPS } from './data/exercises';
import { PLANS, type Template } from './data/plans';
import { fmtSecs, shuffle, uid } from './lib/util';
import { state } from './store';
import type { Area, Equip, Exercise, Item, Workout } from './types';

export const groupsFor = (a: Area): string[] => (a === 'home' ? HOME_GROUPS : a === 'gym' ? GYM_GROUPS : BOULDER_GROUPS);

const UNKNOWN: Exercise = { id: '?', name: 'Exercise', areas: [], group: 'core', muscles: [], level: 1, type: 'reps', equip: [], sets: 3, reps: 10, secs: 30, work: 7, off: 3, tips: [] };
export const getEx = (id: string): Exercise => BUILTIN[id] ?? state.custom.find(e => e.id === id) ?? { ...UNKNOWN, id };
export const allExercises = (): Exercise[] => [...EXERCISES, ...state.custom];

/** At Home: needs only what you have. Elsewhere: always available. */
export const canDo = (e: Exercise, equipment: Equip[] = state.settings.equipment): boolean => e.equip.every(q => equipment.includes(q));

export interface Filter { area: Area; q?: string; group?: string; equipOnly?: boolean }
export function findExercises(f: Filter): Exercise[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return allExercises().filter(e =>
    e.areas.includes(f.area) &&
    (!f.group || f.group === 'all' || e.group === f.group) &&
    (!q || e.name.toLowerCase().includes(q) || e.muscles.some(m => m.includes(q))) &&
    (f.area !== 'home' || !f.equipOnly || canDo(e)));
}

export function makeItem(exId: string, over: Partial<Item> = {}): Item {
  const e = getEx(exId);
  return { id: uid(), exId, sets: e.sets, reps: e.reps, secs: e.secs, work: e.work, off: e.off, weight: 0, timed: false, rest: e.rest ?? null, group: null, ...over };
}

export function newWorkout(area: Area, name = ''): Workout {
  return { id: uid(), name, area, items: [], rest: state.settings.rest[area], favourite: false, days: [], created: Date.now(), updated: Date.now() };
}

export function fromTemplate(t: Template, area: Area, planId?: string): Workout {
  const w = newWorkout(area, t.name);
  w.rest = t.rest;
  w.planId = planId;
  const g = t.circuit ? uid() : null;
  w.items = t.lines.map(([id, sets, amt, o]) => {
    const e = getEx(id);
    const it = makeItem(id, { sets: t.circuit ?? sets });
    if (amt) { if (e.type === 'time') it.secs = amt; else if (e.type !== 'interval') it.reps = amt; }
    if (o?.timed) { it.timed = e.type !== 'time'; it.secs = o.timed; }
    if (o?.rest !== undefined) it.rest = o.rest;
    if (o?.weight) it.weight = o.weight;
    it.group = g;
    return it;
  });
  return w;
}
export const planById = (id: string) => PLANS.find(p => p.id === id);

/** How this item is run in the player */
export function itemKind(it: Item): 'reps' | 'weight' | 'time' | 'interval' | 'climb' {
  const e = getEx(it.exId);
  if (e.type === 'climb' || e.type === 'interval') return e.type;
  if (e.type === 'time' || it.timed) return 'time';
  return e.type;
}

export function itemText(it: Item, units: string = state.settings.units): string {
  const e = getEx(it.exId), k = itemKind(it);
  if (k === 'climb') return 'Log your climbs';
  const per = e.unilateral ? '/side' : '';
  if (k === 'interval') return `${it.sets} × ${it.reps} · ${it.work}s on / ${it.off}s off`;
  if (k === 'time') return `${it.sets} × ${fmtSecs(it.secs)}${per}`;
  return `${it.sets} × ${it.reps}${per}${k === 'weight' && it.weight ? ` · ${it.weight} ${units}` : ''}`;
}

export const restFor = (w: { rest: number }, it: Item): number => it.rest ?? w.rest;

/** Rough length of a workout in seconds */
export function estimate(w: { items: Item[]; rest: number }): number {
  let t = 0;
  const items = w.items;
  for (let i = 0; i < items.length; i++) {
    const it = items[i], k = itemKind(it);
    if (k === 'climb') { t += 45 * 60; continue; }
    const work = k === 'interval' ? it.reps * (it.work + it.off) : k === 'time' ? it.secs : it.reps * 3.5 * (getEx(it.exId).unilateral ? 2 : 1);
    const inGroup = it.group && items[i + 1]?.group === it.group;
    t += it.sets * (work + (inGroup ? 10 : restFor(w, it)));
  }
  return t + 60;
}

/** Group label for each item index: "Superset" (2) or "Circuit" (3+), lettered A, B… */
export function blocks(items: Item[]): { label: string | null; start: boolean; end: boolean; size: number }[] {
  const out: { label: string | null; start: boolean; end: boolean; size: number }[] = [];
  let letter = 0;
  for (let i = 0; i < items.length; ) {
    const g = items[i].group;
    let j = i + 1;
    if (g) while (j < items.length && items[j].group === g) j++;
    const size = j - i;
    const label = g && size > 1 ? `${size === 2 ? 'Superset' : 'Circuit'} ${String.fromCharCode(65 + letter++)}` : null;
    for (let k = i; k < j; k++) out.push({ label, start: k === i, end: k === j - 1, size });
    i = j;
  }
  return out;
}
/** Drop group ids that no longer link two or more neighbours */
export function tidyGroups(items: Item[]): void {
  for (let i = 0; i < items.length; i++) {
    const g = items[i].group;
    if (g && items[i - 1]?.group !== g && items[i + 1]?.group !== g) items[i].group = null;
  }
}

/* ---------- Quick build ---------- */
export type Focus = 'full' | 'upper' | 'lower' | 'core' | 'conditioning';
export const FOCUS_LABEL: Record<Focus, string> = { full: 'Full body', upper: 'Upper', lower: 'Lower', core: 'Core', conditioning: 'Conditioning' };
const FOCUS_GROUPS: Record<Area, Record<Focus, string[]>> = {
  home: { full: ['legs', 'push', 'pull', 'core', 'legs', 'push', 'pull', 'conditioning'], upper: ['push', 'pull', 'push', 'pull', 'push', 'pull', 'core'], lower: ['legs', 'legs', 'legs', 'core', 'legs', 'core'], core: ['core'], conditioning: ['conditioning', 'legs', 'core', 'conditioning', 'push'] },
  gym: { full: ['legs', 'chest', 'back', 'shoulders', 'legs', 'arms', 'core'], upper: ['chest', 'back', 'shoulders', 'chest', 'back', 'arms', 'arms'], lower: ['legs', 'legs', 'legs', 'legs', 'core', 'legs'], core: ['core'], conditioning: ['conditioning', 'legs', 'core', 'conditioning'] },
  boulder: { full: ['fingers', 'pull', 'antagonist', 'core', 'antagonist', 'mobility'], upper: ['fingers', 'pull', 'antagonist', 'pull', 'antagonist'], lower: ['mobility', 'core', 'mobility', 'core'], core: ['core'], conditioning: ['pull', 'core', 'antagonist', 'pull'] },
};

export function quickBuild(opts: { minutes: number; area: Area; focus: Focus; rnd?: () => number }): Workout {
  const { minutes, area, focus } = opts;
  const rnd = opts.rnd ?? Math.random;
  const circuit = focus === 'core' || focus === 'conditioning';
  const pool = (g: string): Exercise[] => {
    const all = EXERCISES.filter(e => e.areas.includes(area) && e.group === g && e.type !== 'climb' && canDo(e) && e.secs <= 120);
    const easy = all.filter(e => e.level <= 2);
    return shuffle(easy.length ? easy : all, rnd);
  };
  const w = newWorkout(area, `${minutes}-min ${FOCUS_LABEL[focus].toLowerCase()}`);
  const target = minutes * 60;
  const used = new Set<string>();
  const order = FOCUS_GROUPS[area][focus];

  if (circuit) {
    // Timed 40/20 circuit; rounds fill the time.
    const n = Math.min(6, Math.max(4, Math.round(minutes / 4)));
    const picks: string[] = [];
    for (let i = 0; picks.length < n && i < n * 4; i++) {
      const e = pool(order[i % order.length]).find(x => !used.has(x.id) && x.type !== 'interval' && x.type !== 'weight');
      if (e) { used.add(e.id); picks.push(e.id); }
    }
    const rounds = Math.max(1, Math.round(target / (picks.length * 60 + 60)));
    const g = uid();
    w.rest = 60;
    w.items = picks.map(id => makeItem(id, { sets: rounds, timed: getEx(id).type !== 'time', secs: 40, rest: 20, group: g }));
    return w;
  }

  const sets = minutes <= 15 ? 2 : minutes >= 45 ? 4 : 3;
  for (let i = 0; i < 24 && w.items.length < 9; i++) {
    const e = pool(order[i % order.length]).find(x => !used.has(x.id));
    if (!e) continue;
    const it = makeItem(e.id, { sets: e.type === 'time' && e.secs > 120 ? 1 : sets });
    const next = { ...w, items: [...w.items, it] };
    if (w.items.length >= 2 && estimate(next) > target * 1.1) break;
    used.add(e.id);
    w.items.push(it);
    if (w.items.length >= 2 && estimate(w) >= target * 0.9) break;
  }
  return w;
}
