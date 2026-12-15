import { describe, expect, it } from 'vitest';
import { makeItem } from '../library';
import { buildSteps, findPRs, intervalPhase, nextTodo, suggestWeight, totals } from '../session';
import type { Session, Step } from '../types';

describe('buildSteps', () => {
  it('straight sets rest after each set, none at the very end', () => {
    const s = buildSteps({ rest: 60, items: [makeItem('pushup', { sets: 2 }), makeItem('squat', { sets: 1, rest: 30 })] });
    expect(s.map(x => [x.exId, x.set, x.rest])).toEqual([['pushup', 1, 60], ['pushup', 2, 60], ['squat', 1, 0]]);
  });
  it('supersets go round-robin and rest after each round', () => {
    const a = makeItem('pushup', { sets: 2, group: 'g' }), b = makeItem('door-row', { sets: 2, group: 'g' });
    const s = buildSteps({ rest: 90, items: [a, b, makeItem('plank', { sets: 1 })] });
    expect(s.map(x => [x.exId, x.round, x.rest, x.block])).toEqual([
      ['pushup', 1, 0, 'Superset A'], ['door-row', 1, 90, 'Superset A'], ['pushup', 2, 0, 'Superset A'], ['door-row', 2, 90, 'Superset A'], ['plank', 1, 0, null]]);
  });
  it('circuits use each exercise’s own short rest inside a round', () => {
    const items = ['burpee', 'jump-squat', 'high-knees'].map(id => makeItem(id, { sets: 2, group: 'c', timed: true, secs: 40, rest: 20 }));
    const s = buildSteps({ rest: 60, items });
    expect(s.map(x => x.rest)).toEqual([20, 20, 60, 20, 20, 0]);
    expect(s[0].kind).toBe('time');
  });
});

const sess = (steps: Partial<Step>[]): Session => ({ steps: steps.map(s => ({ status: 'done', kind: 'reps', target: { reps: 10, secs: 0, weight: 0, work: 0, off: 0 }, actual: { reps: 10, secs: 0, weight: 0 }, ...s })) } as Session);

describe('records and suggestions', () => {
  it('finds PRs only against earlier history', () => {
    const before = [sess([{ exId: 'pushup', actual: { reps: 12, secs: 0, weight: 0 } }, { exId: 'bench', kind: 'weight', actual: { reps: 5, secs: 0, weight: 60 } }])];
    const now = sess([{ exId: 'pushup', actual: { reps: 15, secs: 0, weight: 0 } }, { exId: 'bench', kind: 'weight', actual: { reps: 5, secs: 0, weight: 62.5 } }, { exId: 'squat', actual: { reps: 30, secs: 0, weight: 0 } }]).steps;
    expect(findPRs(now, before).map(p => [p.exId, p.kind, p.value, p.prev])).toEqual([['pushup', 'reps', 15, 12], ['bench', 'weight', 62.5, 60]]);
  });
  it('suggests more weight only after hitting every target', () => {
    const hit = [sess([{ exId: 'bench', kind: 'weight', actual: { reps: 8, secs: 0, weight: 60 }, target: { reps: 8, secs: 0, weight: 60, work: 0, off: 0 } }])];
    const miss = [sess([{ exId: 'bench', kind: 'weight', actual: { reps: 6, secs: 0, weight: 60 }, target: { reps: 8, secs: 0, weight: 60, work: 0, off: 0 } }])];
    expect(suggestWeight('bench', hit, 'kg')).toBe(62.5);
    expect(suggestWeight('bench', hit, 'lb')).toBe(65);
    expect(suggestWeight('bench', miss, 'kg')).toBeNull();
  });
  it('totals volume and reps', () => {
    const t = totals(sess([{ kind: 'weight', actual: { reps: 5, secs: 0, weight: 100 } }, { kind: 'reps', actual: { reps: 10, secs: 0, weight: 0 } }, { kind: 'reps', status: 'skipped' }]).steps);
    expect(t).toEqual({ sets: 2, reps: 15, volume: 500, holds: 0 });
  });
});

describe('timers', () => {
  it('hangboard phases', () => {
    expect(intervalPhase(0, 6, 7, 3)).toMatchObject({ rep: 1, hang: true, left: 7 });
    expect(intervalPhase(8, 6, 7, 3)).toMatchObject({ rep: 1, hang: false, left: 2 });
    expect(intervalPhase(10, 6, 7, 3)).toMatchObject({ rep: 2, hang: true });
    expect(intervalPhase(57, 6, 7, 3).done).toBe(true);
  });
  it('next set wraps to skipped-over ones', () => {
    const st = (status: Step['status']) => ({ status }) as Step;
    expect(nextTodo([st('done'), st('todo'), st('done')], 2)).toBe(1);
    expect(nextTodo([st('done'), st('done')], 1)).toBe(-1);
  });
});
