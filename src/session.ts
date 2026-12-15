/* Workout session logic: turning a workout into steps, last-time numbers,
   weight suggestions, PRs, volume and calories. No DOM here. */
import { getEx, itemKind, restFor } from './library';
import { dayKey, uid } from './lib/util';
import type { Active, Item, PR, Session, Step, Workout } from './types';

/** Expand a workout into the sets you'll do, in order. Supersets and circuits
 *  go round-robin; rest comes after each round, not between linked exercises. */
export function buildSteps(w: { items: Item[]; rest: number }): Step[] {
  const steps: Step[] = [];
  const items = w.items;
  let letter = 0;
  for (let i = 0; i < items.length; ) {
    const g = items[i].group;
    let j = i + 1;
    if (g) while (j < items.length && items[j].group === g) j++;
    const block = items.slice(i, j);
    const label = block.length > 1 ? `${block.length === 2 ? 'Superset' : 'Circuit'} ${String.fromCharCode(65 + letter++)}` : null;
    const rounds = Math.max(...block.map(it => (itemKind(it) === 'climb' ? 1 : it.sets)));
    for (let r = 0; r < rounds; r++) {
      const inRound = block.filter(it => (itemKind(it) === 'climb' ? 1 : it.sets) > r);
      inRound.forEach((it, k) => {
        const last = k === inRound.length - 1;
        const kind = itemKind(it);
        const rest = label ? (last ? w.rest : it.rest ?? 0) : restFor(w, it);
        steps.push({
          itemId: it.id, exId: it.exId, kind, set: r + 1, sets: kind === 'climb' ? 1 : it.sets, block: label, round: r + 1, rounds,
          target: { reps: it.reps, secs: it.secs, weight: it.weight, work: it.work, off: it.off },
          actual: { reps: it.reps, secs: it.secs, weight: it.weight },
          rest, status: 'todo',
        });
      });
    }
    i = j;
  }
  if (steps.length) steps[steps.length - 1].rest = 0;
  return steps;
}

export function newActive(w: Workout, workoutId: string | null, history: Session[] = []): Active {
  const items = structuredClone(w.items);
  const steps = buildSteps({ items, rest: w.rest });
  // Gym: start from last time's weight when the workout has none set.
  for (const s of steps) {
    if (s.kind !== 'weight' || s.target.weight) continue;
    const last = lastTime(s.exId, history);
    const prev = last?.[Math.min(s.set, last.length) - 1];
    if (prev?.weight) s.actual.weight = prev.weight;
  }
  return { id: uid(), workoutId, name: w.name, area: w.area, startedAt: Date.now(), items, steps, pos: 0, restEnd: null, restTotal: 0, timer: null, climbs: [], location: 'gym' };
}

/** The sets done for an exercise in the most recent session that had it */
export function lastTime(exId: string, history: Session[]): Step['actual'][] | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const done = history[i].steps.filter(s => s.exId === exId && s.status === 'done');
    if (done.length) return done.map(s => s.actual);
  }
  return null;
}

/** Suggest more weight when every set last time hit its target reps. */
export function suggestWeight(exId: string, history: Session[], units: 'kg' | 'lb'): number | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const done = history[i].steps.filter(s => s.exId === exId && s.status === 'done' && s.kind === 'weight');
    if (!done.length) continue;
    const top = Math.max(...done.map(s => s.actual.weight));
    if (!top) return null;
    const hit = done.every(s => s.actual.reps >= s.target.reps);
    if (!hit) return null;
    const inc = units === 'lb' ? 5 : getEx(exId).group === 'legs' || exId === 'deadlift' ? 5 : 2.5;
    return top + inc;
  }
  return null;
}

/** Best numbers so far for an exercise: reps (bodyweight), weight, hold (seconds) */
export function bests(history: Session[]): Map<string, { reps: number; weight: number; hold: number }> {
  const m = new Map<string, { reps: number; weight: number; hold: number }>();
  for (const s of history) for (const st of s.steps) {
    if (st.status !== 'done') continue;
    const b = m.get(st.exId) ?? { reps: 0, weight: 0, hold: 0 };
    if (st.kind === 'reps') b.reps = Math.max(b.reps, st.actual.reps);
    if (st.kind === 'weight') b.weight = Math.max(b.weight, st.actual.weight);
    if (st.kind === 'time') b.hold = Math.max(b.hold, st.actual.secs);
    m.set(st.exId, b);
  }
  return m;
}

/** New records in this session, compared with everything before it.
 *  The first time you do an exercise isn't a record: there's nothing to beat. */
export function findPRs(steps: Step[], history: Session[]): PR[] {
  const before = bests(history);
  const now = bests([{ steps } as Session]);
  const out: PR[] = [];
  for (const [exId, b] of now) {
    const p = before.get(exId);
    if (!p) continue;
    if (b.weight > p.weight && p.weight > 0) out.push({ exId, kind: 'weight', value: b.weight, prev: p.weight });
    if (b.reps > p.reps && p.reps > 0) out.push({ exId, kind: 'reps', value: b.reps, prev: p.reps });
    if (b.hold > p.hold && p.hold > 0) out.push({ exId, kind: 'hold', value: b.hold, prev: p.hold });
  }
  return out;
}

export function totals(steps: Step[]): { sets: number; reps: number; volume: number; holds: number } {
  let sets = 0, reps = 0, volume = 0, holds = 0;
  for (const s of steps) {
    if (s.status !== 'done' || s.kind === 'climb') continue;
    sets++;
    if (s.kind === 'reps' || s.kind === 'weight') reps += s.actual.reps;
    if (s.kind === 'weight') volume += s.actual.reps * s.actual.weight;
    if (s.kind === 'time') holds += s.actual.secs;
  }
  return { sets, reps, volume, holds };
}

/** Rough calories: MET × body weight (kg) × hours */
export function estimateKcal(a: Pick<Active, 'area' | 'steps'>, seconds: number, kg: number): number {
  const done = a.steps.filter(s => s.status === 'done');
  const cardio = done.filter(s => ['conditioning'].includes(getEx(s.exId).group)).length / Math.max(1, done.length);
  const base = a.area === 'boulder' ? 5.8 : a.area === 'gym' ? 5 : 4.5;
  const met = base + cardio * 3.5;
  return Math.round(met * kg * (seconds / 3600));
}

export function toSession(a: Active, history: Session[], kgBody: number, end = Date.now()): Session {
  const secs = (end - a.startedAt) / 1000;
  return {
    id: a.id, workoutId: a.workoutId, name: a.name, area: a.area, date: dayKey(a.startedAt), startedAt: a.startedAt, endedAt: end,
    items: a.items, steps: a.steps.filter(s => s.status !== 'todo'), climbs: a.climbs, location: a.location,
    prs: findPRs(a.steps, history), kcal: estimateKcal(a, secs, kgBody),
  };
}

/** Index of the next set still to do, after `from` (wrapping to any earlier skipped-over ones) */
export function nextTodo(steps: Step[], from: number): number {
  for (let i = from + 1; i < steps.length; i++) if (steps[i].status === 'todo') return i;
  for (let i = 0; i <= from && i < steps.length; i++) if (steps[i].status === 'todo') return i;
  return -1;
}

/** Hangboard interval: which rep and phase we're in after `e` seconds */
export function intervalPhase(e: number, reps: number, work: number, off: number): { rep: number; hang: boolean; left: number; done: boolean } {
  const cycle = work + off, total = reps * cycle - off;
  if (e >= total) return { rep: reps, hang: false, left: 0, done: true };
  const rep = Math.floor(e / cycle), t = e - rep * cycle;
  return t < work ? { rep: rep + 1, hang: true, left: work - t, done: false } : { rep: rep + 1, hang: false, left: cycle - t, done: false };
}

export const V_GRADES = ['V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10+'];
export const STYLES = ['Slab', 'Vertical', 'Overhang', 'Roof', 'Crimpy', 'Slopers', 'Pinches', 'Dyno', 'Compression'];
