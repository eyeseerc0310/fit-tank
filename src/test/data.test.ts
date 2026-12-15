import { describe, expect, it } from 'vitest';
import { BUILTIN, EXERCISES, GROUP_LABEL } from '../data/exercises';
import { PLANS } from '../data/plans';
import { blocks, estimate, fromTemplate, quickBuild, tidyGroups, makeItem, type Focus } from '../library';
import { AREAS } from '../types';

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe('exercise library', () => {
  it('has unique ids', () => { expect(new Set(EXERCISES.map(e => e.id)).size).toBe(EXERCISES.length); });
  it('links easier/harder to real exercises', () => {
    for (const e of EXERCISES) for (const l of [e.easier, e.harder]) if (l) expect(BUILTIN[l], `${e.id} → ${l}`).toBeTruthy();
  });
  it('labels every group and gives tips', () => {
    for (const e of EXERCISES) { expect(GROUP_LABEL[e.group], e.id).toBeTruthy(); expect(e.tips.length, e.id).toBeGreaterThan(0); }
  });
});

describe('plans', () => {
  it('only use exercises from their area', () => {
    for (const p of PLANS) for (const t of p.workouts) for (const [id] of t.lines) {
      expect(BUILTIN[id], `${p.id}: ${id}`).toBeTruthy();
      expect(BUILTIN[id].areas, `${p.id}: ${id}`).toContain(p.area);
    }
  });
  it('the 4-week plan has 12 workouts', () => { expect(PLANS.find(p => p.id === 'home-ripped')!.workouts).toHaveLength(12); });
  it('circuits share one group', () => {
    const w = fromTemplate(PLANS.find(p => p.id === 'home-hiit')!.workouts[0], 'home');
    expect(new Set(w.items.map(i => i.group)).size).toBe(1);
    expect(blocks(w.items)[0].label).toBe('Circuit A');
  });
});

describe('quick build', () => {
  for (const area of AREAS) for (const focus of ['full', 'upper', 'lower', 'core', 'conditioning'] as Focus[]) for (const minutes of [10, 20, 30, 45]) {
    it(`${area} ${focus} ${minutes}`, () => {
      const w = quickBuild({ area, focus, minutes, rnd: seeded(minutes) });
      expect(w.items.length).toBeGreaterThanOrEqual(2);
      expect(new Set(w.items.map(i => i.exId)).size).toBe(w.items.length);
      const est = estimate(w) / 60;
      expect(est).toBeGreaterThan(minutes * 0.5);
      expect(est).toBeLessThan(minutes * 1.6);
    });
  }
});

describe('groups', () => {
  it('drops groups of one', () => {
    const a = makeItem('pushup', { group: 'g' }), b = makeItem('squat', { group: 'g' }), c = makeItem('plank', { group: 'h' });
    const items = [a, c, b];
    tidyGroups(items);
    expect(items.map(i => i.group)).toEqual([null, null, null]);
  });
});
