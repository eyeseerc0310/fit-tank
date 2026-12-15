/* Ready-made plans. A plan is one or more workout templates. */
import type { Area } from '../types';

/** [exerciseId, sets, reps-or-seconds, options] */
export type Line = [string, number, number?, { timed?: number; rest?: number; weight?: number }?];
export interface Template { name: string; rest: number; circuit?: number; lines: Line[] }
export interface Plan { id: string; area: Area; name: string; blurb: string; level: string; weeks?: number; workouts: Template[] }

const homeRipped = (): Template[] => {
  // 4 weeks × 3 days. Each week adds reps, then a set, then harder variations with shorter rest.
  const A: Line[] = [['pushup', 3, 10], ['door-row', 3, 10], ['pike-pushup', 3, 6], ['towel-row', 3, 8], ['chair-dip', 3, 10], ['plank', 3, 30]];
  const B: Line[] = [['squat', 3, 15], ['split-squat', 3, 8], ['sl-bridge', 3, 10], ['wall-sit', 3, 40], ['calf-raise', 3, 15], ['dead-bug', 3, 10]];
  const C: Line[] = [['burpee', 3, 8], ['lunge', 3, 10], ['wide-pushup', 3, 10], ['snow-angel', 3, 10], ['jump-squat', 3, 10], ['hollow', 3, 25]];
  const harder: Record<string, string> = { pushup: 'decline-pushup', 'pike-pushup': 'elevated-pike', 'door-row': 'towel-row', squat: 'jump-squat', 'split-squat': 'box-pistol', 'dead-bug': 'leg-raise', 'wide-pushup': 'archer-pushup', plank: 'shoulder-tap' };
  const out: Template[] = [];
  for (let w = 1; w <= 4; w++) {
    const tweak = (lines: Line[]): Line[] => lines.map(([id, sets, amt = 10]) => {
      const timed = id === 'plank' || id === 'wall-sit' || id === 'hollow';
      let a = amt + (w >= 2 ? (timed ? 10 : 2) : 0);
      let s = sets + (w >= 3 ? 1 : 0);
      let ex = id;
      if (w === 4 && harder[id]) { ex = harder[id]; a = Math.max(6, amt - 2); s = sets + 1; }
      if (ex === 'shoulder-tap') a = 20;
      return [ex, s, a];
    });
    const rest = w === 4 ? 45 : 60;
    out.push({ name: `Ripped W${w} · A Upper`, rest, lines: tweak(A) }, { name: `Ripped W${w} · B Lower`, rest, lines: tweak(B) }, { name: `Ripped W${w} · C Full body`, rest, lines: tweak(C) });
  }
  return out;
};

export const PLANS: Plan[] = [
  /* ---------- At Home ---------- */
  { id: 'home-beginner', area: 'home', name: 'Beginner Full Body', level: 'Beginner', blurb: 'Every main move, nothing fancy. 3 times a week.',
    workouts: [{ name: 'Beginner Full Body', rest: 60, lines: [['squat', 3, 12], ['incline-pushup', 3, 10], ['door-row', 3, 10], ['glute-bridge', 3, 15], ['plank', 3, 30], ['dead-bug', 2, 10]] }] },
  { id: 'home-ppl', area: 'home', name: 'Push / Pull / Legs (At Home)', level: 'Intermediate', blurb: 'Three days that hit everything. Run it twice a week for 6 days.',
    workouts: [
      { name: 'Push · At Home', rest: 60, lines: [['pushup', 4, 12], ['pike-pushup', 3, 8], ['decline-pushup', 3, 10], ['chair-dip', 3, 12], ['diamond-pushup', 2, 10], ['plank', 2, 45]] },
      { name: 'Pull · At Home', rest: 60, lines: [['door-row', 4, 12], ['towel-row', 3, 10], ['snow-angel', 3, 12], ['superman', 3, 30], ['hollow', 3, 30]] },
      { name: 'Legs · At Home', rest: 60, lines: [['split-squat', 3, 10], ['lunge', 3, 12], ['sl-bridge', 3, 12], ['wall-sit', 3, 45], ['sl-calf-raise', 3, 15]] },
    ] },
  { id: 'home-ul', area: 'home', name: 'Upper / Lower', level: 'Intermediate', blurb: 'Two days, alternate them 4 times a week.',
    workouts: [
      { name: 'Upper · At Home', rest: 60, lines: [['pushup', 4, 12], ['door-row', 4, 12], ['pike-pushup', 3, 8], ['towel-row', 3, 10], ['diamond-pushup', 3, 10], ['superman', 2, 30]] },
      { name: 'Lower · At Home', rest: 60, lines: [['squat', 4, 20], ['split-squat', 3, 10], ['sl-bridge', 3, 12], ['wall-sit', 3, 45], ['sl-calf-raise', 3, 15], ['leg-raise', 3, 12]] },
    ] },
  { id: 'home-core', area: 'home', name: '15-min Core', level: 'All levels', blurb: '40 seconds on, 20 off, twice through.',
    workouts: [{ name: '15-min Core', rest: 60, circuit: 2, lines: [['plank', 2, 40, { timed: 40, rest: 20 }], ['bicycle', 2, 0, { timed: 40, rest: 20 }], ['hollow', 2, 40, { timed: 40, rest: 20 }], ['mountain-climber', 2, 40, { timed: 40, rest: 20 }], ['dead-bug', 2, 0, { timed: 40, rest: 20 }], ['side-plank', 2, 40, { timed: 40, rest: 20 }], ['leg-raise', 2, 0, { timed: 40, rest: 20 }]] }] },
  { id: 'home-hiit', area: 'home', name: 'HIIT Burner', level: 'All levels', blurb: '20 minutes, no equipment. Leaves you on the floor.',
    workouts: [{ name: 'HIIT Burner', rest: 60, circuit: 4, lines: [['burpee', 4, 0, { timed: 40, rest: 20 }], ['jump-squat', 4, 0, { timed: 40, rest: 20 }], ['mountain-climber', 4, 40, { timed: 40, rest: 20 }], ['skater', 4, 40, { timed: 40, rest: 20 }], ['high-knees', 4, 40, { timed: 40, rest: 20 }]] }] },
  { id: 'home-ripped', area: 'home', name: 'Get Ripped 4-Week Plan', level: 'Progressive', weeks: 4, blurb: '3 days a week. Each week adds reps, then sets, then harder moves.',
    workouts: homeRipped() },

  /* ---------- Gym ---------- */
  { id: 'gym-ppl', area: 'gym', name: 'Push / Pull / Legs', level: 'Intermediate', blurb: 'The classic split. 3 or 6 days a week.',
    workouts: [
      { name: 'Push', rest: 90, lines: [['bench', 4, 8], ['incline-db', 3, 10], ['ohp', 3, 8], ['lateral', 3, 15], ['pushdown', 3, 12]] },
      { name: 'Pull', rest: 90, lines: [['deadlift', 3, 5], ['pullup', 3, 8], ['cable-row', 3, 10], ['face-pull', 3, 15], ['hammer-curl', 3, 12]] },
      { name: 'Legs', rest: 120, lines: [['back-squat', 4, 6], ['rdl', 3, 8], ['leg-press', 3, 12], ['leg-curl', 3, 12], ['calf-machine', 4, 15]] },
    ] },
  { id: 'gym-ul', area: 'gym', name: 'Upper / Lower', level: 'Intermediate', blurb: '4 days a week, each muscle twice.',
    workouts: [
      { name: 'Upper', rest: 90, lines: [['bench', 4, 6], ['bb-row', 4, 8], ['db-ohp', 3, 10], ['lat-pulldown', 3, 10], ['bb-curl', 2, 12], ['pushdown', 2, 12]] },
      { name: 'Lower', rest: 120, lines: [['back-squat', 4, 6], ['rdl', 3, 8], ['walking-lunge', 3, 10], ['leg-curl', 3, 12], ['calf-machine', 3, 15], ['hanging-leg-raise', 3, 10]] },
    ] },
  { id: 'gym-full', area: 'gym', name: 'Full Body', level: 'Beginner', blurb: 'Three times a week. Big lifts, done well.',
    workouts: [{ name: 'Full Body', rest: 90, lines: [['back-squat', 3, 8], ['bench', 3, 8], ['cable-row', 3, 10], ['db-ohp', 3, 10], ['rdl', 3, 10], ['plank', 3, 40]] }] },
  { id: 'gym-5x5', area: 'gym', name: 'Strength 5×5', level: 'Strength', blurb: 'Alternate A and B, 3 times a week. Add weight every session you finish.',
    workouts: [
      { name: '5×5 · A', rest: 180, lines: [['back-squat', 5, 5], ['bench', 5, 5], ['bb-row', 5, 5]] },
      { name: '5×5 · B', rest: 180, lines: [['back-squat', 5, 5], ['ohp', 5, 5], ['deadlift', 1, 5]] },
    ] },

  /* ---------- Bouldering ---------- */
  { id: 'boulder-session', area: 'boulder', name: 'Bouldering Session', level: 'Any', blurb: 'Warm up, climb and log every attempt, then a little antagonist work.',
    workouts: [{ name: 'Bouldering Session', rest: 90, lines: [['traverse', 1, 480], ['climb', 1], ['antagonist-pushup', 2, 15], ['external-rotation', 2, 15]] }] },
  { id: 'boulder-hang', area: 'boulder', name: 'Hangboard Routine', level: 'Intermediate', blurb: 'Built-in hang/rest timer. Twice a week, not on climbing days.',
    workouts: [{ name: 'Hangboard Routine', rest: 180, lines: [['dead-hang', 2, 20, { rest: 60 }], ['assisted-hang', 2], ['repeaters', 4], ['scap-pull', 2, 10, { rest: 60 }]] }] },
  { id: 'boulder-fingers', area: 'boulder', name: 'Finger Strength', level: 'Advanced', blurb: 'Max hangs for stronger fingers. Fully rested only.',
    workouts: [{ name: 'Finger Strength', rest: 180, lines: [['dead-hang', 2, 20, { rest: 60 }], ['max-hang', 5, 10], ['finger-roll', 3, 15, { rest: 60 }], ['reverse-wrist', 2, 15, { rest: 60 }]] }] },
  { id: 'boulder-antagonist', area: 'boulder', name: 'Antagonist & Shoulders', level: 'All levels', blurb: 'Keeps shoulders and elbows healthy. After climbing or on rest days.',
    workouts: [{ name: 'Antagonist & Shoulders', rest: 60, lines: [['antagonist-pushup', 3, 15], ['external-rotation', 3, 15], ['ytw', 3, 8], ['reverse-wrist', 3, 15], ['shoulder-cars', 2, 8]] }] },
  { id: 'boulder-core', area: 'boulder', name: 'Climbing Core', level: 'Intermediate', blurb: 'Keep your feet on in steep terrain.',
    workouts: [{ name: 'Climbing Core', rest: 60, lines: [['hanging-leg-raise', 3, 10], ['tuck-lever', 4, 10], ['hollow', 3, 30], ['windshield', 3, 8], ['lock-off', 3, 10]] }] },
];
